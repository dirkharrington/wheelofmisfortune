import { describe, expect, it } from 'vitest';
import { SPIN_EASING, resultTones, spinTones } from './sound';
import { indexAtPointer, targetRotation } from './wheel-geometry';

/** Where the wheel is after a share of the spin's time, worked out the slow way: walk along the curve. */
function progressAt(time: number): number {
  const [x1, y1, x2, y2] = SPIN_EASING;
  const at = (s: number, a: number, b: number) =>
    3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s ** 2 * b + s ** 3;
  let s = 0;
  while (s < 1 && at(s, x1, x2) < time) s += 0.000_01;
  return at(s, y1, y2);
}

describe('spinTones', () => {
  it.each([
    [[1, 1], 0, 0],
    [[1, 1, 1, 1, 1, 1], 0, 4],
    [[5, 1, 2], 1234.5, 1],
    [[10, ...Array.from({ length: 23 }, () => 1)], 77, 9],
  ])('ticks once for each border of %j crossed, all within the spin', (weights, from, winner) => {
    const to = targetRotation(from, winner, weights, 0.3, 5);
    const tones = spinTones(from, to, weights, 4200, 100);

    // Turning in steps far smaller than a slice, the slice under the pointer changes once a border.
    let crossed = 0;
    let index = indexAtPointer(from + 0.0005, weights);
    for (let at = from + 0.0005; at <= to; at += 0.25) {
      const next = indexAtPointer(at, weights);
      if (next !== index) crossed += 1;
      index = next;
    }
    expect(tones).toHaveLength(crossed);
    for (const [i, tone] of tones.entries()) {
      expect(tone.atMs).toBeGreaterThanOrEqual(0);
      expect(tone.durationMs).toBeGreaterThan(0);
      // Over before the next one starts, and before the spin ends.
      expect(tone.atMs + tone.durationMs).toBeLessThanOrEqual(tones[i + 1]?.atMs ?? 4200);
    }
  });

  it('times each tick by the easing of the wheel', () => {
    // Two halves, a turn and a quarter: the borders pass at 180 and 360 degrees.
    const tones = spinTones(0, 450, [1, 1], 4000, 100);
    expect(tones).toHaveLength(2);
    expect(progressAt((tones[0]?.atMs ?? 0) / 4000)).toBeCloseTo(180 / 450, 3);
    expect(progressAt((tones[1]?.atMs ?? 0) / 4000)).toBeCloseTo(360 / 450, 3);
    // The wheel starts fast: the first 40% of the way takes far less than 40% of the time.
    expect(tones[0]?.atMs).toBeLessThan(600);
  });

  it('is silent with no time to turn, nowhere to turn to, or no border', () => {
    expect(spinTones(0, 1800, [1, 1], 0, 100)).toEqual([]);
    expect(spinTones(90, 90, [1, 1], 4200, 100)).toEqual([]);
    expect(spinTones(0, 1800, [3], 4200, 100)).toEqual([]);
  });

  it('keeps the tick within the volume', () => {
    expect(spinTones(0, 450, [1, 1], 4000, 100)[0]?.gain).toBeCloseTo(0.3);
    expect(spinTones(0, 450, [1, 1], 4000, 10)[0]?.gain).toBeCloseTo(0.03);
  });
});

describe('resultTones', () => {
  it.each([10, 50, 100])('plays notes one at a time, within volume %i', (volume) => {
    const tones = resultTones(volume);
    expect(tones.length).toBeGreaterThan(1);
    for (const [i, tone] of tones.entries()) {
      expect(tone.gain).toBeCloseTo(volume / 200);
      expect(tone.atMs + tone.durationMs).toBeLessThanOrEqual(tones[i + 1]?.atMs ?? 500);
    }
  });
});
