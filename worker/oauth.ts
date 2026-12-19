import { createSessionCookieHeader } from './auth.ts';
import { pkceChallenge, randomHex, randomId } from './crypto.ts';
import { getAppOrigin } from './http.ts';
import type { Env } from './types.ts';

export type OAuthProvider = 'github' | 'google';

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function redirectResponse(location: string, cookie?: string): Response {
  const headers = new Headers({ Location: location });
  if (cookie) headers.set('Set-Cookie', cookie);
  return new Response(null, { status: 302, headers });
}

function getProviderConfig(env: Env, provider: OAuthProvider) {
  if (provider === 'github') {
    return env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      ? { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET }
      : null;
  }
  return env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
    : null;
}

export async function handleOAuthStart(request: Request, env: Env, provider: OAuthProvider): Promise<Response> {
  const origin = getAppOrigin(request, env);
  const cfg = getProviderConfig(env, provider);
  if (!cfg) {
    return redirectResponse(`${origin}/?auth_error=${provider}_not_configured`);
  }

  const state = randomHex(24);
  const codeVerifier = randomHex(32);
  const expiresAt = new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString();

  await env.DB.prepare(
    'INSERT INTO oauth_states (state, provider, code_verifier, return_to, expires_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(state, provider, codeVerifier, '/', expiresAt)
    .run();

  const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;

  if (provider === 'github') {
    const authUrl = new URL('https://github.com/login/oauth/authorize');
    authUrl.searchParams.set('client_id', cfg.clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'read:user user:email');
    authUrl.searchParams.set('state', state);
    return redirectResponse(authUrl.toString());
  }

  const challenge = await pkceChallenge(codeVerifier);
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', cfg.clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  return redirectResponse(authUrl.toString());
}

interface OAuthIdentity {
  providerUserId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

async function fetchGitHubIdentity(
  code: string,
  redirectUri: string,
  clientId: string,
  clientSecret: string,
): Promise<OAuthIdentity> {
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  if (!tokenRes.ok) throw new Error('GitHub token exchange failed');
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) throw new Error('Missing GitHub access token');

  const authHeaders = {
    Authorization: `Bearer ${tokenData.access_token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'xmind-studio-worker',
  };

  const userRes = await fetch('https://api.github.com/user', { headers: authHeaders });
  if (!userRes.ok) throw new Error('GitHub profile request failed');
  const ghUser = (await userRes.json()) as {
    id: number;
    login: string;
    name?: string | null;
    email?: string | null;
    avatar_url?: string | null;
  };

  let email = ghUser.email?.trim().toLowerCase() ?? '';
  if (!email) {
    const emailsRes = await fetch('https://api.github.com/user/emails', { headers: authHeaders });
    if (emailsRes.ok) {
      const emails = (await emailsRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primaryVerified = emails.find((e) => e.primary && e.verified);
      const anyVerified = emails.find((e) => e.verified);
      email = (primaryVerified?.email ?? anyVerified?.email ?? '').trim().toLowerCase();
    }
  }
  if (!email) throw new Error('No verified email available from GitHub');

  return {
    providerUserId: String(ghUser.id),
    email,
    name: (ghUser.name || ghUser.login || email.split('@')[0]).slice(0, 80),
    avatarUrl: ghUser.avatar_url ?? null,
  };
}

async function fetchGoogleIdentity(
  code: string,
  codeVerifier: string,
  redirectUri: string,
  clientId: string,
  clientSecret: string,
): Promise<OAuthIdentity> {
  const tokenBody = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenBody.toString(),
  });
  if (!tokenRes.ok) throw new Error('Google token exchange failed');
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) throw new Error('Missing Google access token');

  const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!userRes.ok) throw new Error('Google userinfo request failed');
  const gUser = (await userRes.json()) as {
    sub: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  if (!gUser.sub || !gUser.email || gUser.email_verified === false) {
    throw new Error('Google account missing verified email');
  }

  return {
    providerUserId: gUser.sub,
    email: gUser.email.trim().toLowerCase(),
    name: (gUser.name || gUser.email.split('@')[0]).slice(0, 80),
    avatarUrl: gUser.picture ?? null,
  };
}

export async function handleOAuthCallback(request: Request, env: Env, provider: OAuthProvider): Promise<Response> {
  const origin = getAppOrigin(request, env);
  const cfg = getProviderConfig(env, provider);
  if (!cfg) {
    return redirectResponse(`${origin}/?auth_error=${provider}_not_configured`);
  }

  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state) {
    return redirectResponse(`${origin}/?auth_error=oauth_failed`);
  }

  const stateRow = await env.DB.prepare(
    'SELECT state, provider, code_verifier, return_to, expires_at FROM oauth_states WHERE state = ? LIMIT 1',
  )
    .bind(state)
    .first<{
      state: string;
      provider: string;
      code_verifier: string;
      return_to: string;
      expires_at: string;
    }>();

  // Consume state immediately (one-time use)
  await env.DB.prepare('DELETE FROM oauth_states WHERE state = ?').bind(state).run();

  if (!stateRow || stateRow.provider !== provider || new Date(stateRow.expires_at).getTime() <= Date.now()) {
    return redirectResponse(`${origin}/?auth_error=oauth_failed`);
  }

  try {
    const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;
    const identity =
      provider === 'github'
        ? await fetchGitHubIdentity(code, redirectUri, cfg.clientId, cfg.clientSecret)
        : await fetchGoogleIdentity(code, stateRow.code_verifier, redirectUri, cfg.clientId, cfg.clientSecret);

    const now = new Date().toISOString();
    const linked = await env.DB.prepare(
      'SELECT user_id FROM oauth_accounts WHERE provider = ? AND provider_user_id = ? LIMIT 1',
    )
      .bind(provider, identity.providerUserId)
      .first<{ user_id: string }>();

    let userId = linked?.user_id;

    if (!userId) {
      const existingByEmail = await env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
        .bind(identity.email)
        .first<{ id: string }>();

      if (existingByEmail) {
        userId = existingByEmail.id;
      } else {
        userId = randomId('usr');
        await env.DB.prepare(
          `INSERT INTO users (id, email, name, avatar_url, password_hash, created_at, updated_at)
           VALUES (?, ?, ?, ?, NULL, ?, ?)`,
        )
          .bind(userId, identity.email, identity.name, identity.avatarUrl, now, now)
          .run();
        await env.DB.prepare(
          `INSERT INTO user_preferences (user_id, ui_theme, active_workbook_id, onboarding_json, updated_at)
           VALUES (?, 'light', NULL, NULL, ?)`,
        )
          .bind(userId, now)
          .run();
      }

      await env.DB.prepare(
        `INSERT OR IGNORE INTO oauth_accounts (provider, provider_user_id, user_id, email, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
        .bind(provider, identity.providerUserId, userId, identity.email, now)
        .run();
    } else if (identity.avatarUrl) {
      await env.DB.prepare('UPDATE users SET avatar_url = COALESCE(avatar_url, ?), updated_at = ? WHERE id = ?')
        .bind(identity.avatarUrl, now, userId)
        .run();
    }

    const cookie = await createSessionCookieHeader(request, env, userId);
    return redirectResponse(`${origin}/?auth=ok`, cookie);
  } catch {
    return redirectResponse(`${origin}/?auth_error=oauth_failed`);
  }
}
