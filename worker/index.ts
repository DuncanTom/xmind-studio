import { handleGetMe, handleLogin, handleLogout, handleRegister } from './auth.ts';
import { errorResponse, isSameOriginMutation, jsonResponse } from './http.ts';
import { handleOAuthCallback, handleOAuthStart } from './oauth.ts';
import type { Env } from './types.ts';
import {
  handleCreateSnapshot,
  handleDeleteSnapshot,
  handleDeleteWorkbook,
  handleGetWorkbook,
  handleListSnapshots,
  handleListWorkbooks,
  handlePutPreferences,
  handlePutWorkbook,
} from './workbooks.ts';

export async function handleApiRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (!isSameOriginMutation(request, env)) {
    return errorResponse('Cross-origin mutation blocked.', 403, 'CSRF_BLOCKED');
  }

  // Health check
  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({ ok: true, service: 'xmind-studio-worker' });
  }

  // Authentication endpoints
  if (path === '/api/auth/me' && method === 'GET') {
    return handleGetMe(request, env);
  }
  if (path === '/api/auth/register' && method === 'POST') {
    return handleRegister(request, env);
  }
  if (path === '/api/auth/login' && method === 'POST') {
    return handleLogin(request, env);
  }
  if (path === '/api/auth/logout' && method === 'POST') {
    return handleLogout(request, env);
  }

  // OAuth 2.0 + PKCE endpoints
  if (path === '/api/auth/oauth/github' && method === 'GET') {
    return handleOAuthStart(request, env, 'github');
  }
  if (path === '/api/auth/oauth/github/callback' && method === 'GET') {
    return handleOAuthCallback(request, env, 'github');
  }
  if (path === '/api/auth/oauth/google' && method === 'GET') {
    return handleOAuthStart(request, env, 'google');
  }
  if (path === '/api/auth/oauth/google/callback' && method === 'GET') {
    return handleOAuthCallback(request, env, 'google');
  }

  // User preferences
  if (path === '/api/preferences' && method === 'PUT') {
    return handlePutPreferences(request, env);
  }

  // Workbooks collection
  if (path === '/api/workbooks' && method === 'GET') {
    return handleListWorkbooks(request, env);
  }

  // Workbook snapshots: /api/workbooks/:id/snapshots[/:snapId]
  const snapItemMatch = path.match(/^\/api\/workbooks\/([^/]+)\/snapshots\/([^/]+)$/);
  if (snapItemMatch && method === 'DELETE') {
    return handleDeleteSnapshot(
      request,
      env,
      decodeURIComponent(snapItemMatch[1]),
      decodeURIComponent(snapItemMatch[2]),
    );
  }

  const snapListMatch = path.match(/^\/api\/workbooks\/([^/]+)\/snapshots$/);
  if (snapListMatch) {
    const workbookId = decodeURIComponent(snapListMatch[1]);
    if (method === 'GET') return handleListSnapshots(request, env, workbookId);
    if (method === 'POST') return handleCreateSnapshot(request, env, workbookId);
  }

  // Single workbook: /api/workbooks/:id
  const wbMatch = path.match(/^\/api\/workbooks\/([^/]+)$/);
  if (wbMatch) {
    const workbookId = decodeURIComponent(wbMatch[1]);
    if (method === 'GET') return handleGetWorkbook(request, env, workbookId);
    if (method === 'PUT') return handlePutWorkbook(request, env, workbookId);
    if (method === 'DELETE') return handleDeleteWorkbook(request, env, workbookId);
  }

  return errorResponse('API endpoint not found.', 404, 'NOT_FOUND');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env);
      } catch (err) {
        console.error('Worker API error:', err);
        return errorResponse('Internal server error.', 500, 'INTERNAL_ERROR');
      }
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
