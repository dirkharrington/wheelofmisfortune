import { describe, expect, it } from 'vitest';
import { MAX_RESULTS, countResults } from './results';

const results = (...labels: string[]) => labels.map((label) => ({ label }));

describe('countResults', () => {
  it('has a limit of 100 results', () => {
    expect(MAX_RESULTS).toBe(100);
  });

  it('counts two spellings as one name, under the newer one', () => {
    expect(countResults(results('Dishes', 'trash', 'dishes'))).toEqual([
      { label: 'Dishes', count: 2 },
      { label: 'trash', count: 1 },
    ]);
  });

  it('puts the highest count first, and equal counts in the order of their newest result', () => {
    expect(countResults(results('c', 'a', 'b', 'b', 'a', 'd', 'd', 'd'))).toEqual([
      { label: 'd', count: 3 },
      { label: 'a', count: 2 },
      { label: 'b', count: 2 },
      { label: 'c', count: 1 },
    ]);
  });

  it('gives no counts for no results', () => {
    expect(countResults([])).toEqual([]);
  });
});
