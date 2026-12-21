import { describe, expect, it } from 'vitest';
import { type FillRandom, randomFraction, randomIndex } from './random';

/** A FillRandom that returns the given values in turn. */
function sequence(...values: number[]): FillRandom {
  let next = 0;
  return (array) => {
    array[0] = values[next] ?? 0;
    next += 1;
    return array;
  };
}

describe('randomIndex', () => {
  it('returns 0 when there is nothing to choose between', () => {
    const fill = sequence(7);
    expect(randomIndex(0, fill)).toBe(0);
    expect(randomIndex(1, fill)).toBe(0);
    expect(randomIndex(2.5, fill)).toBe(0);
  });

  it('maps a value to its remainder', () => {
    expect(randomIndex(4, sequence(10))).toBe(2);
  });

  it('draws again when the value falls in the biased tail', () => {
    // For n = 3 the limit is 2^32 - 1, so 0xFFFFFFFF is rejected and the next value is used.
    expect(randomIndex(3, sequence(0xffffffff, 5))).toBe(2);
  });

  it('is uniform over a full cycle of residues', () => {
    const counts = [0, 0, 0, 0, 0];
    for (let value = 0; value < 50; value += 1) {
      const index = randomIndex(5, sequence(value));
      counts[index] = (counts[index] ?? 0) + 1;
    }
    expect(counts).toEqual([10, 10, 10, 10, 10]);
  });
});

describe('randomFraction', () => {
  it('returns thousandths in [0, 1)', () => {
    expect(randomFraction(sequence(0))).toBe(0);
    expect(randomFraction(sequence(1999))).toBe(0.999);
  });
});
