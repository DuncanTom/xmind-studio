import type { VersionSnapshot, Workbook } from '../types/mindmap';
import type { OnboardingState } from '../store/onboarding';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  hasPassword: boolean;
  createdAt: string;
}

export interface AuthProviders {
  email: boolean;
  github: boolean;
  google: boolean;
}

export interface CloudPreferences {
  uiTheme: 'light' | 'dark';
  activeWorkbookId: string | null;
  onboarding: Partial<OnboardingState> | null;
  updatedAt?: string;
}

export interface CloudWorkbookSummary {
  id: string;
  title: string;
  sheetCount: number;
  topicCount: number;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface SessionResponse {
  authenticated: boolean;
  user: AuthUser | null;
  providers: AuthProviders;
  preferences: CloudPreferences | null;
}

export type SyncStatus = 'local' | 'syncing' | 'saved' | 'conflict' | 'error' | 'offline';

export class CloudApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function getApiBase(): string {
  const base = import.meta.env.VITE_API_BASE as string | undefined;
  return base ? base.replace(/\/+$/, '') : '';
}

export function isStaticOnlyBuild(): boolean {
  return import.meta.env.VITE_STATIC_ONLY === 'true' && !import.meta.env.VITE_API_BASE;
}

function apiUrl(path: string): string {
  return `${getApiBase()}${path}`;
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(apiUrl(path), {
    ...init,
    headers,
    credentials: 'include',
  });
  let payload: Record<string, unknown> = {};
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }
  if (!res.ok) {
    throw new CloudApiError(
      typeof payload.error === 'string' ? payload.error : `Request failed (${res.status})`,
      res.status,
      typeof payload.code === 'string' ? payload.code : undefined,
      payload,
    );
  }
  return payload as T;
}

export const cloudClient = {
  getSession(): Promise<SessionResponse> {
    return requestJson<SessionResponse>('/api/auth/me');
  },

  register(email: string, password: string, name: string): Promise<SessionResponse> {
    return requestJson<SessionResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
  },

  login(email: string, password: string): Promise<SessionResponse> {
    return requestJson<SessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  getOAuthUrl(provider: 'github' | 'google'): string {
    return apiUrl(`/api/auth/oauth/${provider}`);
  },

  listWorkbooks(): Promise<{ workbooks: CloudWorkbookSummary[] }> {
    return requestJson<{ workbooks: CloudWorkbookSummary[] }>('/api/workbooks');
  },

  getWorkbook(id: string): Promise<CloudWorkbookSummary & { workbook: Workbook }> {
    return requestJson<CloudWorkbookSummary & { workbook: Workbook }>(
      `/api/workbooks/${encodeURIComponent(id)}`,
    );
  },

  saveWorkbook(
    workbook: Workbook,
    expectedRevision?: number,
    force = false,
  ): Promise<CloudWorkbookSummary> {
    return requestJson<CloudWorkbookSummary>(
      `/api/workbooks/${encodeURIComponent(workbook.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ workbook, expectedRevision, force }),
      },
    );
  },

  deleteWorkbook(id: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(`/api/workbooks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  listSnapshots(workbookId: string): Promise<{ snapshots: VersionSnapshot[] }> {
    return requestJson<{ snapshots: VersionSnapshot[] }>(
      `/api/workbooks/${encodeURIComponent(workbookId)}/snapshots`,
    );
  },

  createSnapshot(
    workbookId: string,
    label: string,
    data: Workbook,
  ): Promise<{ snapshot: VersionSnapshot }> {
    return requestJson<{ snapshot: VersionSnapshot }>(
      `/api/workbooks/${encodeURIComponent(workbookId)}/snapshots`,
      {
        method: 'POST',
        body: JSON.stringify({ label, data }),
      },
    );
  },

  deleteSnapshot(workbookId: string, snapshotId: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/api/workbooks/${encodeURIComponent(workbookId)}/snapshots/${encodeURIComponent(snapshotId)}`,
      { method: 'DELETE' },
    );
  },

  savePreferences(prefs: Partial<CloudPreferences>): Promise<{ preferences: CloudPreferences }> {
    return requestJson<{ preferences: CloudPreferences }>('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
  },
};
