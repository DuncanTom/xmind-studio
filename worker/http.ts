import type { Env } from './types.ts';

export const SESSION_COOKIE_NAME = 'xmind_session';
export const MAX_JSON_BODY_BYTES = Math.floor(1.8 * 1024 * 1024);

export function jsonResponse(data: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(message: string, status: number, code?: string, extra?: Record<string, unknown>): Response {
  return jsonResponse({ error: message, ...(code ? { code } : {}), ...(extra ?? {}) }, status);
}

export function parseCookies(request: Request): Record<string, string> {
  const raw = request.headers.get('Cookie');
  if (!raw) return {};
  const result: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function getAppOrigin(request: Request, env: Env): string {
  if (env.APP_ORIGIN) return env.APP_ORIGIN.replace(/\/+$/, '');
  const url = new URL(request.url);
  return url.origin;
}

export function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return new URL(request.url).protocol === 'https:';
}

export function buildSessionCookie(token: string, isHttps: boolean, maxAgeSeconds: number): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function isSameOriginMutation(request: Request, env: Env): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const origin = request.headers.get('Origin');
  if (!origin) return true; // Non-browser clients / same-origin curl without Origin
  const expectedOrigin = getAppOrigin(request, env);
  const reqUrl = new URL(request.url);
  if (origin === expectedOrigin || origin === reqUrl.origin) return true;
  try {
    const originUrl = new URL(origin);
    const isLoopback = (h: string) => h === 'localhost' || h === '127.0.0.1';
    if (isLoopback(originUrl.hostname) && isLoopback(reqUrl.hostname)) return true;
  } catch {
    return false;
  }
  return false;
}

export class BodyTooLargeError extends Error {
  constructor() {
    super('Request payload exceeds maximum allowed size (1.8 MB).');
  }
}

export class InvalidJsonError extends Error {
  constructor() {
    super('Invalid JSON payload.');
  }
}

export async function readJsonBody<T>(request: Request, maxBytes = MAX_JSON_BODY_BYTES): Promise<T> {
  const contentLength = request.headers.get('Content-Length');
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new BodyTooLargeError();
  }
  const text = await request.text();
  const byteLen = new TextEncoder().encode(text).byteLength;
  if (byteLen > maxBytes) {
    throw new BodyTooLargeError();
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new InvalidJsonError();
  }
}
