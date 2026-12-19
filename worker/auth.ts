import { hashPassword, randomHex, randomId, sha256Hex, verifyPassword } from './crypto.ts';
import {
  BodyTooLargeError,
  buildSessionCookie,
  errorResponse,
  InvalidJsonError,
  isHttpsRequest,
  jsonResponse,
  parseCookies,
  readJsonBody,
  SESSION_COOKIE_NAME,
} from './http.ts';
import type { AuthProviders, CloudPreferences, Env, UserProfile, UserRow } from './types.ts';

const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function toUserProfile(row: UserRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatar_url,
    hasPassword: Boolean(row.password_hash),
    createdAt: row.created_at,
  };
}

export function getAuthProviders(env: Env): AuthProviders {
  return {
    email: true,
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  };
}

export async function createSession(env: Env, userId: string): Promise<string> {
  const rawToken = randomHex(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  await env.DB.prepare(
    'INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  )
    .bind(tokenHash, userId, expiresAt, now.toISOString())
    .run();
  return rawToken;
}

export async function createSessionCookieHeader(request: Request, env: Env, userId: string): Promise<string> {
  const token = await createSession(env, userId);
  return buildSessionCookie(token, isHttpsRequest(request), SESSION_TTL_SECONDS);
}

export async function getAuthenticatedUser(request: Request, env: Env): Promise<UserRow | null> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 16) return null;

  const tokenHash = await sha256Hex(rawToken);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.avatar_url, u.password_hash, u.created_at, u.updated_at, s.expires_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.id = ?
     LIMIT 1`,
  )
    .bind(tokenHash)
    .first<UserRow & { expires_at: string }>();

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(tokenHash).run();
    return null;
  }
  return row;
}

export async function revokeSession(request: Request, env: Env): Promise<void> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return;
  const tokenHash = await sha256Hex(rawToken);
  await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(tokenHash).run();
}

export async function loadUserPreferences(env: Env, userId: string): Promise<CloudPreferences | null> {
  const row = await env.DB.prepare(
    'SELECT ui_theme, active_workbook_id, onboarding_json, updated_at FROM user_preferences WHERE user_id = ? LIMIT 1',
  )
    .bind(userId)
    .first<{
      ui_theme: string;
      active_workbook_id: string | null;
      onboarding_json: string | null;
      updated_at: string;
    }>();

  if (!row) return null;
  let onboarding: Record<string, unknown> | null = null;
  if (row.onboarding_json) {
    try {
      const parsed = JSON.parse(row.onboarding_json);
      if (parsed && typeof parsed === 'object') onboarding = parsed as Record<string, unknown>;
    } catch {
      onboarding = null;
    }
  }
  return {
    uiTheme: row.ui_theme === 'dark' ? 'dark' : 'light',
    activeWorkbookId: row.active_workbook_id,
    onboarding,
    updatedAt: row.updated_at,
  };
}

export async function handleGetMe(request: Request, env: Env): Promise<Response> {
  const providers = getAuthProviders(env);
  const user = await getAuthenticatedUser(request, env);
  if (!user) {
    return jsonResponse({ authenticated: false, user: null, providers, preferences: null });
  }
  const preferences = await loadUserPreferences(env, user.id);
  return jsonResponse({
    authenticated: true,
    user: toUserProfile(user),
    providers,
    preferences,
  });
}

export async function handleRegister(request: Request, env: Env): Promise<Response> {
  let body: { email?: unknown; password?: unknown; name?: unknown };
  try {
    body = await readJsonBody(request, 16 * 1024);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return errorResponse(err.message, 413, 'PAYLOAD_TOO_LARGE');
    if (err instanceof InvalidJsonError) return errorResponse(err.message, 400, 'INVALID_JSON');
    return errorResponse('Invalid request body.', 400);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const rawName = typeof body.name === 'string' ? body.name.trim() : '';

  if (!EMAIL_RE.test(email)) {
    return errorResponse('Please enter a valid email address.', 400, 'INVALID_EMAIL');
  }
  if (password.length < 8) {
    return errorResponse('Password must be at least 8 characters long.', 400, 'WEAK_PASSWORD');
  }
  if (password.length > 256) {
    return errorResponse('Password is too long.', 400, 'WEAK_PASSWORD');
  }

  const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
    .bind(email)
    .first<{ id: string }>();
  if (existing) {
    return errorResponse('An account with this email already exists.', 409, 'EMAIL_TAKEN');
  }

  const name = rawName || email.split('@')[0].slice(0, 60) || 'User';
  const now = new Date().toISOString();
  const userId = randomId('usr');
  const passwordHash = await hashPassword(password);

  await env.DB.prepare(
    `INSERT INTO users (id, email, name, avatar_url, password_hash, created_at, updated_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?)`,
  )
    .bind(userId, email, name.slice(0, 80), passwordHash, now, now)
    .run();

  await env.DB.prepare(
    `INSERT INTO user_preferences (user_id, ui_theme, active_workbook_id, onboarding_json, updated_at)
     VALUES (?, 'light', NULL, NULL, ?)`,
  )
    .bind(userId, now)
    .run();

  const cookie = await createSessionCookieHeader(request, env, userId);
  const userRow: UserRow = {
    id: userId,
    email,
    name: name.slice(0, 80),
    avatar_url: null,
    password_hash: passwordHash,
    created_at: now,
    updated_at: now,
  };
  return jsonResponse(
    {
      authenticated: true,
      user: toUserProfile(userRow),
      providers: getAuthProviders(env),
      preferences: { uiTheme: 'light', activeWorkbookId: null, onboarding: null, updatedAt: now },
    },
    201,
    { 'Set-Cookie': cookie },
  );
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await readJsonBody(request, 16 * 1024);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return errorResponse(err.message, 413, 'PAYLOAD_TOO_LARGE');
    if (err instanceof InvalidJsonError) return errorResponse(err.message, 400, 'INVALID_JSON');
    return errorResponse('Invalid request body.', 400);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) {
    return errorResponse('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const user = await env.DB.prepare(
    `SELECT id, email, name, avatar_url, password_hash, created_at, updated_at
     FROM users WHERE email = ? LIMIT 1`,
  )
    .bind(email)
    .first<UserRow>();

  if (!user || !user.password_hash) {
    return errorResponse('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return errorResponse('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const cookie = await createSessionCookieHeader(request, env, user.id);
  const preferences = await loadUserPreferences(env, user.id);
  return jsonResponse(
    {
      authenticated: true,
      user: toUserProfile(user),
      providers: getAuthProviders(env),
      preferences,
    },
    200,
    { 'Set-Cookie': cookie },
  );
}

export async function handleLogout(request: Request, env: Env): Promise<Response> {
  await revokeSession(request, env);
  const clearCookie = buildSessionCookie('', isHttpsRequest(request), 0);
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': clearCookie });
}
