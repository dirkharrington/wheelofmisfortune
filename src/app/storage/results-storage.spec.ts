import { describe, expect, it } from 'vitest';
import { type HistoryEntry, RESULTS_KEY, joinResults, parseResults } from './results-storage';

/** Results newest first, numbered from the newest, which is at `from`. */
const list = (length: number, from = 0): HistoryEntry[] =>
  Array.from({ length }, (_, i) => ({ label: `r${String(from + i)}`, atMs: 10_000 - from - i }));
const stored = (results: unknown) => JSON.stringify({ results });

describe('parseResults', () => {
  it('reads the list under its key', () => {
    expect(RESULTS_KEY).toBe('wheelofmisfortune:results:v1');
    expect(parseResults(stored(list(11)))).toEqual(list(11));
  });

  it('skips a damaged entry and ignores what it does not know', () => {
    const [a, b] = list(2);
    const damaged = [null, 'x', { label: '', atMs: 1 }, { label: 'a', atMs: -1 }, { label: 'a' }];
    expect(parseResults(stored([a, ...damaged, { ...b, extra: true }]))).toEqual([a, b]);
  });

  it('keeps the first 100 valid entries', () => {
    expect(parseResults(stored([null, ...list(101)]))).toEqual(list(100));
  });

  it.each([null, '', '{no', 'null', '[]', '{}', '{"results":"x"}'])('gives none for %j', (raw) => {
    expect(parseResults(raw)).toEqual([]);
  });
});

describe('joinResults', () => {
  it('takes a list that is not full as complete', () => {
    expect(joinResults(list(9), list(100))).toEqual(list(9));
    expect(joinResults([], list(100))).toEqual([]);
  });

  it('adds what comes after the oldest of the 10 recent results, 100 at most', () => {
    expect(joinResults(list(10), list(50))).toEqual(list(50));
    // Three spins that only the state key has.
    expect(joinResults(list(10), list(100, 3))).toEqual(list(100));
  });

  it('keeps the 10 alone when none of them is stored', () => {
    expect(joinResults(list(10), list(100, 200))).toEqual(list(10));
    expect(joinResults(list(10), [])).toEqual(list(10));
  });

  it('gives the stored list when the recent one is missing or damaged', () => {
    expect(joinResults(null, list(100))).toEqual(list(100));
    expect(joinResults(null, [])).toEqual([]);
  });

  it('joins at a newer entry when the one matching the last of the 10 is damaged', () => {
    const raw = stored(list(100).map((entry, i) => (i === 9 ? null : entry)));
    expect(joinResults(list(10), parseResults(raw))).toEqual(list(100));
  });

  it('matches by name and time together', () => {
    const other = list(20).map((entry) => ({ ...entry, atMs: entry.atMs + 1 }));
    expect(joinResults(list(10), other)).toEqual(list(10));
  });

  it('joins after the last of two equal entries, so that joining again adds nothing', () => {
    const recent = list(10);
    const twice = recent.slice(9);
    const all = [...recent, ...twice, ...list(3, 20)];
    const joined = joinResults(recent, all);
    expect(joined).toEqual([...recent, ...list(3, 20)]);
    expect(joinResults(recent, joined)).toEqual(joined);
  });
});
