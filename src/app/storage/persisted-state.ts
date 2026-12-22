import { MAX_OPTIONS, foldKey, isValidLabel } from '../domain/options';

export const STORAGE_KEY = 'wheelofmisfortune:v1';
export const MAX_HISTORY = 10;

export type ThemePreference = 'system' | 'light' | 'dark';

export interface HistoryEntry {
  label: string;
  atMs: number;
}

export interface PersistedState {
  options: string[];
  eliminate: boolean;
  history: HistoryEntry[];
  theme: ThemePreference;
}

const DEFAULT_OPTIONS: readonly string[] = [
  'Do the dishes',
  'Take out the trash',
  'Fold the laundry',
  'Walk the dog',
  'Clean the bathroom',
  'Buy the snacks',
];

export function defaultState(): PersistedState {
  return { options: [...DEFAULT_OPTIONS], eliminate: false, history: [], theme: 'system' };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isTheme(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** Valid options, or null when the list breaks any rule (it is then replaced as a whole). */
export function readOptions(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_OPTIONS) return null;
  const seen = new Set<string>();
  const options: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !isValidLabel(item) || seen.has(foldKey(item))) return null;
    seen.add(foldKey(item));
    options.push(item);
  }
  return options;
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  return (
    isRecord(value) &&
    typeof value['label'] === 'string' &&
    isValidLabel(value['label']) &&
    typeof value['atMs'] === 'number' &&
    Number.isSafeInteger(value['atMs']) &&
    value['atMs'] >= 0
  );
}

function readHistory(value: unknown): HistoryEntry[] | null {
  if (!Array.isArray(value) || value.length > MAX_HISTORY || !value.every(isHistoryEntry))
    return null;
  return value.map((entry) => ({ label: entry.label, atMs: entry.atMs }));
}

/** Parses a stored value field by field (ADR 0004); anything missing or invalid falls back to its default. */
export function parseState(raw: string | null): PersistedState {
  const fallback = defaultState();
  if (raw === null) return fallback;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (!isRecord(value)) return fallback;
  const eliminate = value['eliminate'];
  const theme = value['theme'];
  return {
    options: readOptions(value['options']) ?? fallback.options,
    eliminate: typeof eliminate === 'boolean' ? eliminate : fallback.eliminate,
    history: readHistory(value['history']) ?? fallback.history,
    theme: isTheme(theme) ? theme : fallback.theme,
  };
}

/** Never throws: blocked storage (SecurityError) reads as defaults. */
export function readState(storage: Storage | null): PersistedState {
  if (storage === null) return defaultState();
  try {
    return parseState(storage.getItem(STORAGE_KEY));
  } catch {
    return defaultState();
  }
}

/** Never throws. Returns false when nothing could be stored (no storage, quota, blocked). */
export function writeState(storage: Storage | null, state: PersistedState): boolean {
  if (storage === null) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
