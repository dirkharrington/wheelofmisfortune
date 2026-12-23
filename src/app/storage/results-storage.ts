import { isRecord, isValidLabel } from '../domain/options';
import { MAX_RESULTS } from '../domain/results';

/** The last 100 results, kept only while there are more than the state key holds (ADR 0010). */
export const RESULTS_KEY = 'wheelofmisfortune:results:v1';
/** What the state key holds. Here so that the two storage files don't import each other. */
export const MAX_HISTORY = 10;

export interface HistoryEntry {
  label: string;
  atMs: number;
}

/** The last moment a Date can hold. A later one can't be shown (ADR 0006). */
const MAX_AT_MS = 8_640_000_000_000_000;

export function isHistoryEntry(value: unknown): value is HistoryEntry {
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

/** Skips a damaged entry and keeps the rest. Text that isn't a list of results gives none. Never throws. */
export function parseResults(raw: string | null): HistoryEntry[] {
  if (raw === null) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isRecord(value) || !Array.isArray(value['results'])) return [];
  const results: HistoryEntry[] = [];
  for (const entry of value['results'] as unknown[]) {
    if (results.length === MAX_RESULTS) break;
    if (isHistoryEntry(entry)) results.push({ label: entry.label, atMs: entry.atMs });
  }
  return results;
}

/**
 * The results to show (ADR 0010 point 3). `recent` is the state key's list, which wins, and is null when that is missing
 * or damaged. `stored` only adds what comes after it. Nothing is sorted by time, so a changed clock does no harm.
 */
export function joinResults(
  recent: readonly HistoryEntry[] | null,
  stored: readonly HistoryEntry[],
): HistoryEntry[] {
  if (recent === null) return [...stored];
  // A list that isn't full is complete.
  if (recent.length < MAX_HISTORY) return [...recent];
  // The oldest that is found, so that one damaged entry can't cost those behind it.
  for (const entry of [...recent].reverse()) {
    // The last occurrence: joining at an earlier one of two equal entries would add a copy with every reload.
    const at = stored.findLastIndex(
      (other) => other.label === entry.label && other.atMs === entry.atMs,
    );
    if (at >= 0) return [...recent, ...stored.slice(at + 1)].slice(0, MAX_RESULTS);
  }
  return [...recent];
}
