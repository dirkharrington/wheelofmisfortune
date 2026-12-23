import { foldKey } from './options';

export const MAX_RESULTS = 100;

export interface ResultCount {
  readonly label: string;
  readonly count: number;
}

/**
 * How often each name is among the results, which are passed newest first. Names are matched as options are, and shown as
 * last spelled. The highest count comes first; equal counts go by the newest result.
 */
export function countResults(
  results: readonly { readonly label: string }[],
): readonly ResultCount[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const { label } of results) {
    const key = foldKey(label);
    const found = counts.get(key);
    if (found) found.count += 1;
    else counts.set(key, { label, count: 1 });
  }
  // The map holds the names newest first, and the sort keeps that order among equals.
  return [...counts.values()].sort((a, b) => b.count - a.count);
}
