export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  readonly theme: ThemePreference;
}

export const DEFAULT_SETTINGS: Settings = { theme: 'system' };
