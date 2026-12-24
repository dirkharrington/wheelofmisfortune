import { type WheelOption, isRecord, readOptions, writeOption } from '../domain/options';
import { MAX_RESULTS } from '../domain/results';
import {
  type HistoryEntry,
  MAX_HISTORY,
  RESULTS_KEY,
  isHistoryEntry,
  joinResults,
  parseResults,
} from './results-storage';

export { type HistoryEntry, MAX_HISTORY };

export const STORAGE_KEY = 'wheelofmisfortune:v2';
/** What earlier releases wrote. Read only while STORAGE_KEY is absent, and never written (ADR 0006). */
export const OLD_STORAGE_KEY = 'wheelofmisfortune:v1';

export interface PersistedState {
  options: WheelOption[];
  eliminate: boolean;
  history: HistoryEntry[];
}

/** The samples are the catalogue's, in the language the page started in. */
export function defaultState(samples: readonly string[]): PersistedState {
  return {
    options: samples.map((label) => ({ label, weight: 1, paused: false })),
    eliminate: false,
    history: [],
  };
}

function readHistory(value: unknown): HistoryEntry[] | null {
  if (!Array.isArray(value) || value.length > MAX_HISTORY || !value.every(isHistoryEntry))
    return null;
  return value.map((entry) => ({ label: entry.label, atMs: entry.atMs }));
}

type ReadOptions = (value: unknown) => WheelOption[] | null;

interface Parsed {
  state: PersistedState;
  /** The stored results, or null when they are missing or damaged, which isn't the same as none (ADR 0010). */
  recent: HistoryEntry[] | null;
}

/** Field by field (ADR 0004); anything missing or invalid falls back to its default. */
function parse(raw: string | null, options: ReadOptions, samples: readonly string[]): Parsed {
  const fallback = { state: defaultState(samples), recent: null };
  if (raw === null) return fallback;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (!isRecord(value)) return fallback;
  const eliminate = value['eliminate'];
  const recent = readHistory(value['history']);
  return {
    state: {
      options: options(value['options']) ?? fallback.state.options,
      eliminate: typeof eliminate === 'boolean' ? eliminate : fallback.state.eliminate,
      history: recent ?? fallback.state.history,
    },
    recent,
  };
}

/** The old shape held labels. Each becomes an option of weight 1 that isn't paused. */
const readOldOptions: ReadOptions = (value) =>
  Array.isArray(value) ? readOptions(value.map((label: unknown) => ({ label }))) : null;

export function parseState(raw: string | null, samples: readonly string[]): PersistedState {
  return parse(raw, readOptions, samples).state;
}

export function parseOldState(raw: string | null, samples: readonly string[]): PersistedState {
  return parse(raw, readOldOptions, samples).state;
}

/** The state key, or the old one while that is absent. Throws when a read does. */
function readStored(storage: Storage, samples: readonly string[]): Parsed {
  const raw = storage.getItem(STORAGE_KEY);
  // Only an absent key falls back: a damaged one must not bring an old list back.
  return raw === null
    ? parse(storage.getItem(OLD_STORAGE_KEY), readOldOptions, samples)
    : parse(raw, readOptions, samples);
}

/**
 * Never throws. Null when a read did, which must never pass for the defaults: they would then be saved over a list that
 * is still there (ADR 0006).
 */
export function readState(
  storage: Storage | null,
  samples: readonly string[],
): PersistedState | null {
  if (storage === null) return defaultState(samples);
  try {
    const { state, recent } = readStored(storage, samples);
    const history = joinResults(recent, parseResults(storage.getItem(RESULTS_KEY)));
    return { ...state, history };
  } catch {
    return null;
  }
}

/**
 * Removes a results key that adds nothing to a readable history: results cleared in an older version would otherwise
 * stay on the device unseen (ADR 0010 point 5). Never throws.
 */
export function dropStaleResults(storage: Storage | null): void {
  if (storage === null) return;
  try {
    const raw = storage.getItem(RESULTS_KEY);
    if (raw === null) return;
    // Only the results are used, so there are no samples to pass.
    const { recent } = readStored(storage, []);
    if (recent === null) return;
    if (joinResults(recent, parseResults(raw)).length === recent.length)
      storage.removeItem(RESULTS_KEY);
  } catch {
    // Left for the next start.
  }
}

/** The stored form of the state key, which holds the newest results only. */
export function serializeState({ options, eliminate, history }: PersistedState): string {
  return JSON.stringify({
    options: options.map(writeOption),
    eliminate,
    history: history.slice(0, MAX_HISTORY),
  });
}

/** False when the write threw. */
function attempt(write: () => void): boolean {
  try {
    write();
    return true;
  } catch {
    return false;
  }
}

/**
 * Writes the state key, then the results key, and tries both even when the first fails. Never throws. Returns false when
 * either could not be written (no storage, quota, blocked).
 */
export function writeState(storage: Storage | null, state: PersistedState): boolean {
  if (storage === null) return false;
  const recent = attempt(() => {
    storage.setItem(STORAGE_KEY, serializeState(state));
  });
  const all = attempt(() => {
    const results = state.history.slice(0, MAX_RESULTS);
    if (results.length > MAX_HISTORY) storage.setItem(RESULTS_KEY, JSON.stringify({ results }));
    else storage.removeItem(RESULTS_KEY);
  });
  return recent && all;
}
