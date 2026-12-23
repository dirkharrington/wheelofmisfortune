import { describe, expect, it } from 'vitest';
import {
  type FillRandom,
  randomFraction,
  randomIndex,
  drawWeighted,
  drawMany,
  shuffled,
  splitTeams,
} from './random';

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

describe('drawWeighted', () => {
  it.each([
    [[1, 1, 1]],
    [[2, 1]],
    [[1, 10, 3, 1, 7]],
    [Array.from({ length: 24 }, (_, i) => (i % 10) + 1)],
  ])('lets each of %j win exactly its weight over every draw below the total', (weights) => {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const wins = weights.map(() => 0);
    for (let draw = 0; draw < total; draw += 1) {
      let calls = 0;
      const winner = drawWeighted(weights, (array) => {
        calls += 1;
        array[0] = draw;
        return array;
      });
      expect(calls).toBe(1);
      wins[winner] = (wins[winner] ?? 0) + 1;
    }
    expect(wins).toEqual(weights);
  });
});

describe('drawMany', () => {
  /** Hands out these draws, and fails on one too many. */
  function draws(...values: number[]): FillRandom {
    return (array) => {
      array[0] = values.shift() ?? Number.NaN;
      return array;
    };
  }

  it.each([[[1, 1, 1]], [[2, 1, 1]], [[1, 3, 2]], [[5, 1, 2, 1]]])(
    'gives the first two places of %j their exact odds, with no repeats',
    (weights) => {
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      const pairs = new Map<string, number>();
      for (let first = 0; first < total; first += 1) {
        const [winner = -1] = drawMany(weights, 1, draws(first));
        const rest = total - (weights[winner] ?? 0);
        for (let second = 0; second < rest; second += 1) {
          const order = drawMany(weights, 2, draws(first, second));
          expect(new Set(order).size).toBe(2);
          // Each first draw stands for as many cases, whatever is left for the second.
          const key = order.join('-');
          pairs.set(key, (pairs.get(key) ?? 0) + 1);
        }
      }
      // A pair comes up (first draws that give i) times (second draws that give j): exactly weight by weight.
      weights.forEach((first, i) => {
        weights.forEach((second, j) => {
          expect(pairs.get(`${String(i)}-${String(j)}`) ?? 0).toBe(i === j ? 0 : first * second);
        });
      });
    },
  );

  it('puts everyone in order, each once, from 2 to 24', () => {
    for (let n = 2; n <= 24; n += 1) {
      const weights = Array.from({ length: n }, (_, i) => (i % 10) + 1);
      const order = drawMany(weights, n, sequence(...Array.from({ length: n }, (_, i) => i * 7)));
      expect([...order].sort((a, b) => a - b)).toEqual(weights.map((_, i) => i));
    }
  });

  it('draws no more than there are, and nothing for no count', () => {
    expect(drawMany([1, 1], 5, sequence(0, 0))).toHaveLength(2);
    expect(drawMany([1, 1], 0, sequence())).toEqual([]);
    expect(drawMany([1, 1], -1, sequence())).toEqual([]);
    expect(drawMany([], 3, sequence())).toEqual([]);
  });
});

describe('shuffled', () => {
  it('gives each order of three once over every possible draw', () => {
    const orders: string[] = [];
    // The first item takes no draw; the second has two places and the third three.
    for (let second = 0; second < 2; second += 1) {
      for (let third = 0; third < 3; third += 1) {
        const draws = [second, third];
        const order = shuffled(3, (array) => {
          array[0] = draws.shift() ?? Number.NaN;
          return array;
        });
        expect(draws).toEqual([]);
        orders.push(order.join(''));
      }
    }
    expect([...orders].sort()).toEqual(['012', '021', '102', '120', '201', '210']);
  });

  it('keeps every item, and needs no draw for fewer than two', () => {
    const unused = () => {
      throw new Error('drawn');
    };
    expect(shuffled(0, unused)).toEqual([]);
    expect(shuffled(1, unused)).toEqual([0]);
  });
});

describe('splitTeams', () => {
  /** A different draw each time, the same every run. */
  function varied(): FillRandom {
    let value = 1;
    return (array) => {
      value = (value * 48271) % 0x7fffffff;
      array[0] = value;
      return array;
    };
  }

  it('leaves nobody out, with sizes one apart at most, for 2 to 24 and every team count', () => {
    for (let n = 2; n <= 24; n += 1) {
      for (let count = 2; count <= n; count += 1) {
        const teams = splitTeams(n, count, varied());
        expect(teams).toHaveLength(count);
        const sizes = teams.map((team) => team.length);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(1);
        expect(teams.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
      }
    }
  });

  it('puts each of three on the larger of two teams as often as the others', () => {
    const larger = [0, 0, 0];
    for (let second = 0; second < 2; second += 1) {
      for (let third = 0; third < 3; third += 1) {
        const values = [second, third];
        const [first = []] = splitTeams(3, 2, (array) => {
          array[0] = values.shift() ?? Number.NaN;
          return array;
        });
        expect(first).toHaveLength(2);
        for (const i of first) larger[i] = (larger[i] ?? 0) + 1;
      }
    }
    expect(larger).toEqual([4, 4, 4]);
  });

  it('makes no more teams than there are options, and none from nothing', () => {
    expect(splitTeams(2, 5, sequence(0))).toHaveLength(2);
    expect(splitTeams(0, 2, sequence())).toEqual([]);
    expect(splitTeams(3, 0, sequence())).toEqual([]);
    expect(splitTeams(3, -1, sequence())).toEqual([]);
    expect(splitTeams(4, 2.5, varied())).toHaveLength(2);
  });
});
