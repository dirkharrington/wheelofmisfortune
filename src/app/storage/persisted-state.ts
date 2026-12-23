import {
  type WheelOption,
  isRecord,
  isValidLabel,
  readOptions,
  writeOption,
} from '../domain/options';

export const STORAGE_KEY = 'wheelofmisfortune:v2';
/** What earlier releases wrote. Read only while STORAGE_KEY is absent, and never written (ADR 0006). */
export const OLD_STORAGE_KEY = 'wheelofmisfortune:v1';
export const MAX_HISTORY = 10;

export interface HistoryEntry {
  label: string;
  atMs: number;
}

export interface PersistedState {
  options: WheelOption[];
  eliminate: boolean;
  history: HistoryEntry[];
}

const DEFAULT_LABELS: readonly string[] = [
  'Do the dishes',
  'Take out the trash',
  'Fold the laundry',
  'Walk the dog',
  'Clean the bathroom',
  'Buy the snacks',
];

export function defaultState(): PersistedState {
  return {
    options: DEFAULT_LABELS.map((label) => ({ label, weight: 1, paused: false })),
    eliminate: false,
    history: [],
  };
}

/** The last moment a Date can hold. A later one can't be shown (ADR 0006). */
const MAX_AT_MS = 8_640_000_000_000_000;

function isHistoryEntry(value: unknown): value is HistoryEntry {
  return (
    isRecord(value) &&
    typeof value['label'] === 'string' &&
    isValidLabel(value['label']) &&
    typeof value['atMs'] === 'number' &&
    Number.isInteger(value['atMs']) &&
    value['atMs'] >= 0 &&
    value['atMs'] <= MAX_AT_MS
  );
}

function readHistory(value: unknown): HistoryEntry[] | null {
  if (!Array.isArray(value) || value.length > MAX_HISTORY || !value.every(isHistoryEntry))
    return null;
  return value.map((entry) => ({ label: entry.label, atMs: entry.atMs }));
}

/** Field by field (ADR 0004); anything missing or invalid falls back to its default. */
function parse(
  raw: string | null,
  options: (value: unknown) => WheelOption[] | null,
): PersistedState {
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
  return {
    options: options(value['options']) ?? fallback.options,
    eliminate: typeof eliminate === 'boolean' ? eliminate : fallback.eliminate,
    history: readHistory(value['history']) ?? fallback.history,
  };
}

export function parseState(raw: string | null): PersistedState {
  return parse(raw, readOptions);
}

/** The old shape held labels. Each becomes an option of weight 1 that isn't paused. */
export function parseOldState(raw: string | null): PersistedState {
  return parse(raw, (value) =>
    Array.isArray(value) ? readOptions(value.map((label: unknown) => ({ label }))) : null,
  );
}

/**
 * Never throws. Null when a read did, which must never pass for the defaults: they would then be saved over a list that
 * is still there (ADR 0006).
 */
export function readState(storage: Storage | null): PersistedState | null {
  if (storage === null) return defaultState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    // Only an absent key falls back: a damaged one must not bring an old list back.
    return raw === null ? parseOldState(storage.getItem(OLD_STORAGE_KEY)) : parseState(raw);
  } catch {
    return null;
  }
}

/** The stored form of the state. */
export function serializeState({ options, eliminate, history }: PersistedState): string {
  return JSON.stringify({ options: options.map(writeOption), eliminate, history });
}

/** Never throws. Returns false when nothing could be stored (no storage, quota, blocked). */
export function writeState(storage: Storage | null, state: PersistedState): boolean {
  if (storage === null) return false;
  try {
    storage.setItem(STORAGE_KEY, serializeState(state));
    return true;
  } catch {
    return false;
  }
}
