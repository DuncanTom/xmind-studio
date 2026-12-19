// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../worker/crypto';
import { handleApiRequest } from '../../worker/index';
import type { Env } from '../../worker/types';

interface Row {
  [key: string]: unknown;
}

/**
 * Minimal in-memory D1 mock supporting the exact SQL statements executed by worker/*.ts.
 */
function createMockD1() {
  let seq = 0;
  const users = new Map<string, Row>();
  const oauthAccounts = new Map<string, Row>();
  const sessions = new Map<string, Row>();
  const oauthStates = new Map<string, Row>();
  const workbooks = new Map<string, Row>();
  const snapshots = new Map<string, Row>();
  const preferences = new Map<string, Row>();

  function makeStmt(sql: string, bound: unknown[] = []) {
    const norm = sql.replace(/\s+/g, ' ').trim();
    return {
      bind(...args: unknown[]) {
        return makeStmt(sql, args);
      },
      async first<T = Row>(): Promise<T | null> {
        if (norm.startsWith('SELECT id FROM users WHERE email = ?')) {
          const email = String(bound[0]).toLowerCase();
          for (const u of users.values()) {
            if (String(u.email).toLowerCase() === email) return { id: u.id } as T;
          }
          return null;
        }
        if (norm.includes('FROM users WHERE email = ?')) {
          const email = String(bound[0]).toLowerCase();
          for (const u of users.values()) {
            if (String(u.email).toLowerCase() === email) return { ...u } as T;
          }
          return null;
        }
        if (norm.includes('FROM sessions s INNER JOIN users u ON u.id = s.user_id')) {
          const s = sessions.get(String(bound[0]));
          if (!s) return null;
          const u = users.get(String(s.user_id));
          if (!u) return null;
          return { ...u, expires_at: s.expires_at } as T;
        }
        if (norm.includes('FROM user_preferences WHERE user_id = ?')) {
          const p = preferences.get(String(bound[0]));
          return p ? ({ ...p } as T) : null;
        }
        if (norm.startsWith('SELECT id, user_id, revision, data, created_at FROM workbooks WHERE id = ?')) {
          const w = workbooks.get(String(bound[0]));
          return w ? ({ ...w } as T) : null;
        }
        if (norm.includes('FROM workbooks WHERE id = ? AND user_id = ?')) {
          const w = workbooks.get(String(bound[0]));
          if (!w || w.user_id !== bound[1]) return null;
          return { ...w } as T;
        }
        if (norm.includes('FROM oauth_states WHERE state = ?')) {
          const st = oauthStates.get(String(bound[0]));
          return st ? ({ ...st } as T) : null;
        }
        return null;
      },
      async all<T = Row>(): Promise<{ results: T[] }> {
        if (norm.includes('FROM workbooks WHERE user_id = ? ORDER BY updated_at DESC')) {
          const list = Array.from(workbooks.values())
            .filter((w) => w.user_id === bound[0])
            .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
          return { results: list.map((r) => ({ ...r })) as T[] };
        }
        if (norm.includes('FROM snapshots WHERE workbook_id = ? AND user_id = ? ORDER BY created_at DESC')) {
          const list = Array.from(snapshots.values())
            .filter((s) => s.workbook_id === bound[0] && s.user_id === bound[1])
            .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || Number(b.rowid) - Number(a.rowid));
          return { results: list.map((r) => ({ ...r })) as T[] };
        }
        return { results: [] };
      },
      async run(): Promise<{ success: boolean; meta: { changes: number } }> {
        if (norm.startsWith('INSERT INTO users ')) {
          const [id, email, name, password_hash, created_at, updated_at] = bound;
          users.set(String(id), { id, email, name, avatar_url: null, password_hash, created_at, updated_at });
          return { success: true, meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO user_preferences')) {
          if (norm.includes('ON CONFLICT')) {
            const [user_id, ui_theme, active_workbook_id, onboarding_json, updated_at] = bound;
            preferences.set(String(user_id), { user_id, ui_theme, active_workbook_id, onboarding_json, updated_at });
          } else {
            const [user_id, updated_at] = bound;
            preferences.set(String(user_id), {
              user_id,
              ui_theme: 'light',
              active_workbook_id: null,
              onboarding_json: null,
              updated_at,
            });
          }
          return { success: true, meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO sessions ')) {
          const [id, user_id, expires_at, created_at] = bound;
          sessions.set(String(id), { id, user_id, expires_at, created_at });
          return { success: true, meta: { changes: 1 } };
        }
        if (norm.startsWith('DELETE FROM sessions WHERE id = ?')) {
          const deleted = sessions.delete(String(bound[0])) ? 1 : 0;
          return { success: true, meta: { changes: deleted } };
        }
        if (norm.startsWith('INSERT INTO oauth_states ')) {
          const [state, provider, code_verifier, return_to, expires_at] = bound;
          oauthStates.set(String(state), { state, provider, code_verifier, return_to, expires_at });
          return { success: true, meta: { changes: 1 } };
        }
        if (norm.startsWith('DELETE FROM oauth_states WHERE state = ?')) {
          return { success: true, meta: { changes: oauthStates.delete(String(bound[0])) ? 1 : 0 } };
        }
        if (norm.startsWith('INSERT INTO workbooks ')) {
          const [id, user_id, title, sheet_count, topic_count, data, created_at, updated_at] = bound;
          workbooks.set(String(id), {
            id,
            user_id,
            title,
            sheet_count,
            topic_count,
            data,
            revision: 1,
            created_at,
            updated_at,
          });
          return { success: true, meta: { changes: 1 } };
        }
        if (norm.startsWith('UPDATE workbooks SET')) {
          const [title, sheet_count, topic_count, data, revision, updated_at, id, user_id] = bound;
          const existing = workbooks.get(String(id));
          if (!existing || existing.user_id !== user_id) return { success: true, meta: { changes: 0 } };
          workbooks.set(String(id), { ...existing, title, sheet_count, topic_count, data, revision, updated_at });
          return { success: true, meta: { changes: 1 } };
        }
        if (norm.startsWith('DELETE FROM workbooks WHERE id = ? AND user_id = ?')) {
          const w = workbooks.get(String(bound[0]));
          if (!w || w.user_id !== bound[1]) return { success: true, meta: { changes: 0 } };
          workbooks.delete(String(bound[0]));
          return { success: true, meta: { changes: 1 } };
        }
        if (norm.startsWith('INSERT INTO snapshots ')) {
          const [id, workbook_id, user_id, label, sheet_count, topic_count, data, created_at] = bound;
          snapshots.set(String(id), {
            id,
            workbook_id,
            user_id,
            label,
            sheet_count,
            topic_count,
            data,
            created_at,
            rowid: ++seq,
          });
          return { success: true, meta: { changes: 1 } };
        }
        if (norm.startsWith('DELETE FROM snapshots WHERE workbook_id = ? AND user_id = ? AND id NOT IN')) {
          const wbId = bound[0];
          const userId = bound[1];
          const keepLimit = Number(bound[4]);
          const list = Array.from(snapshots.values())
            .filter((s) => s.workbook_id === wbId && s.user_id === userId)
            .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || Number(b.rowid) - Number(a.rowid));
          let changes = 0;
          for (const drop of list.slice(keepLimit)) {
            snapshots.delete(String(drop.id));
            changes++;
          }
          return { success: true, meta: { changes } };
        }
        if (norm.startsWith('DELETE FROM snapshots WHERE id = ? AND workbook_id = ? AND user_id = ?')) {
          const s = snapshots.get(String(bound[0]));
          if (!s || s.workbook_id !== bound[1] || s.user_id !== bound[2]) return { success: true, meta: { changes: 0 } };
          snapshots.delete(String(bound[0]));
          return { success: true, meta: { changes: 1 } };
        }
        void oauthAccounts;
        return { success: true, meta: { changes: 0 } };
      },
    };
  }

  return {
    prepare(sql: string) {
      return makeStmt(sql);
    },
    _oauthStates: oauthStates,
  } as unknown as D1Database & { _oauthStates: Map<string, Row> };
}

function makeCookieHeader(res: Response): string {
  const setCookie = res.headers.get('Set-Cookie');
  if (!setCookie) return '';
  return setCookie.split(';')[0];
}

function sampleWorkbook(id: string, title: string) {
  return {
    id,
    title,
    sheets: [
      {
        id: 'sheet-1',
        title: 'Main',
        rootTopic: {
          id: 'root',
          title: 'Root',
          children: [{ id: 'c1', title: 'Child 1', children: [] }],
        },
        floatingTopics: [],
      },
    ],
    activeSheetId: 'sheet-1',
    customThemes: [],
    updatedAt: new Date().toISOString(),
  };
}

describe('Cloudflare Worker crypto', () => {
  it('hashes and verifies PBKDF2-SHA256 passwords securely', async () => {
    const hash = await hashPassword('CorrectHorseBattery99');
    expect(hash.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    expect(await verifyPassword('CorrectHorseBattery99', hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
    expect(await verifyPassword('CorrectHorseBattery99', 'bad-format')).toBe(false);
  });
});

describe('Cloudflare Worker API', () => {
  it('handles register, session lookup, logout, duplicate email, and login', async () => {
    const db = createMockD1();
    const env: Env = { DB: db };

    const regRes = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'Alice@Example.com', password: 'password123', name: 'Alice' }),
      }),
      env,
    );
    expect(regRes.status).toBe(201);
    const cookie = makeCookieHeader(regRes);
    expect(cookie).toContain('xmind_session=');
    const regData = (await regRes.json()) as { authenticated: boolean; user: { email: string; name: string } };
    expect(regData.authenticated).toBe(true);
    expect(regData.user.email).toBe('alice@example.com');

    // Duplicate email -> 409
    const dupRes = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alice@example.com', password: 'password123', name: 'Alice 2' }),
      }),
      env,
    );
    expect(dupRes.status).toBe(409);

    // /api/auth/me with valid cookie
    const meRes = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/me', { headers: { Cookie: cookie } }),
      env,
    );
    expect(meRes.status).toBe(200);
    expect(((await meRes.json()) as { authenticated: boolean }).authenticated).toBe(true);

    // Logout clears session
    const logoutRes = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/logout', { method: 'POST', headers: { Cookie: cookie } }),
      env,
    );
    expect(logoutRes.status).toBe(200);

    const meAfter = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/me', { headers: { Cookie: cookie } }),
      env,
    );
    expect(((await meAfter.json()) as { authenticated: boolean }).authenticated).toBe(false);

    // Wrong password -> 401
    const badLogin = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alice@example.com', password: 'wrongpassword' }),
      }),
      env,
    );
    expect(badLogin.status).toBe(401);

    // Correct login -> 200
    const goodLogin = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alice@example.com', password: 'password123' }),
      }),
      env,
    );
    expect(goodLogin.status).toBe(200);
  });

  it('enforces auth, optimistic concurrency conflicts, and cross-user isolation for workbooks', async () => {
    const db = createMockD1();
    const env: Env = { DB: db };

    // Unauthenticated -> 401
    const unauth = await handleApiRequest(new Request('http://127.0.0.1:8787/api/workbooks'), env);
    expect(unauth.status).toBe(401);

    const aliceCookie = makeCookieHeader(
      await handleApiRequest(
        new Request('http://127.0.0.1:8787/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'a@example.com', password: 'password123', name: 'A' }),
        }),
        env,
      ),
    );
    const bobCookie = makeCookieHeader(
      await handleApiRequest(
        new Request('http://127.0.0.1:8787/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'b@example.com', password: 'password123', name: 'B' }),
        }),
        env,
      ),
    );

    // Create rev 1
    const put1 = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
        body: JSON.stringify({ workbook: sampleWorkbook('wb-1', 'Roadmap v1') }),
      }),
      env,
    );
    expect(put1.status).toBe(201);
    expect(((await put1.json()) as { revision: number; topicCount: number }).revision).toBe(1);

    // Update rev 1 -> rev 2
    const put2 = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
        body: JSON.stringify({ workbook: sampleWorkbook('wb-1', 'Roadmap v2'), expectedRevision: 1 }),
      }),
      env,
    );
    expect(put2.status).toBe(200);
    expect(((await put2.json()) as { revision: number }).revision).toBe(2);

    // Stale expectedRevision (1 vs 2) -> 409 conflict
    const conflict = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
        body: JSON.stringify({ workbook: sampleWorkbook('wb-1', 'Stale'), expectedRevision: 1 }),
      }),
      env,
    );
    expect(conflict.status).toBe(409);

    // Force overwrite succeeds -> rev 3
    const forced = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: aliceCookie },
        body: JSON.stringify({ workbook: sampleWorkbook('wb-1', 'Forced'), force: true }),
      }),
      env,
    );
    expect(forced.status).toBe(200);
    expect(((await forced.json()) as { revision: number }).revision).toBe(3);

    // Cross-user isolation: Bob cannot GET, PUT, or DELETE Alice's workbook
    const bobGet = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-1', { headers: { Cookie: bobCookie } }),
      env,
    );
    expect(bobGet.status).toBe(404);
    const bobPut = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
        body: JSON.stringify({ workbook: sampleWorkbook('wb-1', 'Hijack'), force: true }),
      }),
      env,
    );
    expect(bobPut.status).toBe(404);
    const bobDel = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-1', { method: 'DELETE', headers: { Cookie: bobCookie } }),
      env,
    );
    expect(bobDel.status).toBe(404);
  });

  it('prunes cloud snapshots beyond 30 and persists preferences', async () => {
    const db = createMockD1();
    const env: Env = { DB: db };
    const cookie = makeCookieHeader(
      await handleApiRequest(
        new Request('http://127.0.0.1:8787/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'snap@example.com', password: 'password123', name: 'Snap' }),
        }),
        env,
      ),
    );

    const wb = sampleWorkbook('wb-snap', 'Snap Map');
    await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-snap', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ workbook: wb }),
      }),
      env,
    );

    for (let i = 1; i <= 32; i++) {
      const r = await handleApiRequest(
        new Request('http://127.0.0.1:8787/api/workbooks/wb-snap/snapshots', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({ label: `Snap ${i}`, data: wb }),
        }),
        env,
      );
      expect(r.status).toBe(201);
    }

    const listRes = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/workbooks/wb-snap/snapshots', { headers: { Cookie: cookie } }),
      env,
    );
    const listData = (await listRes.json()) as { snapshots: Array<{ label: string }> };
    expect(listData.snapshots.length).toBe(30);

    // Preferences persistence
    const prefRes = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          uiTheme: 'dark',
          activeWorkbookId: 'wb-snap',
          onboarding: { welcomeDismissed: true, tourCompleted: true },
        }),
      }),
      env,
    );
    expect(prefRes.status).toBe(200);
    const meData = (await (
      await handleApiRequest(
        new Request('http://127.0.0.1:8787/api/auth/me', { headers: { Cookie: cookie } }),
        env,
      )
    ).json()) as { preferences: { uiTheme: string; activeWorkbookId: string } };
    expect(meData.preferences.uiTheme).toBe('dark');
    expect(meData.preferences.activeWorkbookId).toBe('wb-snap');
  });

  it('redirects unconfigured OAuth cleanly and initiates PKCE when configured', async () => {
    const db = createMockD1();

    const uncfg = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/oauth/github'),
      { DB: db },
    );
    expect(uncfg.status).toBe(302);
    expect(uncfg.headers.get('Location')).toContain('auth_error=github_not_configured');

    const gStart = await handleApiRequest(
      new Request('http://127.0.0.1:8787/api/auth/oauth/google'),
      {
        DB: db,
        GOOGLE_CLIENT_ID: 'gid',
        GOOGLE_CLIENT_SECRET: 'gsecret',
      },
    );
    expect(gStart.status).toBe(302);
    const loc = gStart.headers.get('Location') ?? '';
    expect(loc).toContain('accounts.google.com/o/oauth2/v2/auth');
    expect(loc).toContain('code_challenge_method=S256');
    expect(db._oauthStates.size).toBe(1);
  });
});
