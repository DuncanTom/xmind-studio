export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  APP_ORIGIN?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  password_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  hasPassword: boolean;
  createdAt: string;
}

export interface AuthProviders {
  email: true;
  github: boolean;
  google: boolean;
}

export interface CloudPreferences {
  uiTheme: 'light' | 'dark';
  activeWorkbookId: string | null;
  onboarding: Record<string, unknown> | null;
  updatedAt: string;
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

export interface CloudSnapshotSummary {
  id: string;
  workbookId: string;
  label: string;
  sheetCount: number;
  topicCount: number;
  timestamp: string;
}
