import { LANGUAGES, type LanguagePreference } from '../domain/language';
import { isRecord } from '../domain/options';
import {
  DEFAULT_SETTINGS,
  SPIN_LENGTHS_MS,
  type Palette,
  type Settings,
  type SpinLength,
  type ThemePreference,
} from '../domain/settings';
import { OLD_STORAGE_KEY } from './persisted-state';

export const SETTINGS_KEY = 'wheelofmisfortune:settings:v1';
/** A longer value isn't ours; it is replaced (ADR 0006). */
export const MAX_STORED_LENGTH = 4096;

export function isTheme(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function isPalette(value: unknown): value is Palette {
  return value === 'classic' || value === 'ocean' || value === 'forest';
}

/** One that this version doesn't have reads as the default, and stays stored for a later one. */
function isLanguage(value: unknown): value is LanguagePreference {
  return value === 'system' || LANGUAGES.some((language) => language === value);
}

function isSpinLength(value: unknown): value is SpinLength {
  return typeof value === 'string' && Object.hasOwn(SPIN_LENGTHS_MS, value);
}

export function isVolume(value: unknown): value is number {
  return typeof value === 'number' && value >= 10 && value <= 100 && value % 10 === 0;
}

/** The stored object with everything in it, or an empty one when the text isn't a usable object. */
function parseObject(raw: string | null, maxLength = Infinity): Record<string, unknown> {
  if (raw === null || raw.length > maxLength) return {};
  try {
    const value: unknown = JSON.parse(raw);
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
}

/** The theme an earlier release saved with the wheel. Throws when storage does. */
function oldTheme(storage: Storage): ThemePreference | undefined {
  const theme = parseObject(storage.getItem(OLD_STORAGE_KEY))['theme'];
  return isTheme(theme) ? theme : undefined;
}

export function readSettings(storage: Storage | null): Settings {
  if (storage === null) return DEFAULT_SETTINGS;
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    const stored = parseObject(raw, MAX_STORED_LENGTH);
    const theme = raw === null ? oldTheme(storage) : stored['theme'];
    const { spinLength, sound, volume, confetti, palette, language } = stored as Partial<
      Record<keyof Settings, unknown>
    >;
    // Each field on its own, so one bad value doesn't lose the others.
    return {
      theme: isTheme(theme) ? theme : DEFAULT_SETTINGS.theme,
      spinLength: isSpinLength(spinLength) ? spinLength : DEFAULT_SETTINGS.spinLength,
      sound: typeof sound === 'boolean' ? sound : DEFAULT_SETTINGS.sound,
      volume: isVolume(volume) ? volume : DEFAULT_SETTINGS.volume,
      confetti: typeof confetti === 'boolean' ? confetti : DEFAULT_SETTINGS.confetti,
      palette: isPalette(palette) ? palette : DEFAULT_SETTINGS.palette,
      language: isLanguage(language) ? language : DEFAULT_SETTINGS.language,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * Changes those settings and writes every other one back, known or not. Never throws; false when nothing was stored.
 * A failed read writes nothing.
 */
export function writeSetting(storage: Storage | null, change: Partial<Settings>): boolean {
  if (storage === null) return false;
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    // The first write carries the old theme over: it isn't read from there any more once this key exists.
    const theme = raw === null ? oldTheme(storage) : undefined;
    const stored = {
      ...parseObject(raw, MAX_STORED_LENGTH),
      ...(theme === undefined ? {} : { theme }),
      ...change,
    };
    storage.setItem(SETTINGS_KEY, JSON.stringify(stored));
    return true;
  } catch {
    return false;
  }
}
