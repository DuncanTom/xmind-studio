export interface LocalPreferences {
  uiTheme: 'light' | 'dark';
}

export const PREFS_STORAGE_KEY = 'xmind-studio-prefs-v1';

export function loadLocalPreferences(): LocalPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { uiTheme: 'light' };
    const parsed = JSON.parse(raw) as Partial<LocalPreferences>;
    return {
      uiTheme: parsed?.uiTheme === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return { uiTheme: 'light' };
  }
}

export function saveLocalPreferences(prefs: LocalPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}
