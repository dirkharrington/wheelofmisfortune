import { describe, expect, it } from 'vitest';
import {
  SEGMENT_COLORS,
  WHEEL_RADIUS,
  buildSlices,
  indexAtPointer,
  labelFontSize,
  mod,
  shortLabel,
  targetRotation,
} from './wheel-geometry';
import { opts } from '../testing/options';

describe('mod', () => {
  it('is never negative', () => {
    expect(mod(-90, 360)).toBe(270);
    expect(mod(725, 360)).toBe(5);
    expect(mod(0, 360)).toBe(0);
  });
});

describe('shortLabel', () => {
  it('keeps short labels', () => {
    expect(shortLabel('Dishes')).toBe('Dishes');
  });

  it('ends long labels in an ellipsis, counting code points', () => {
    expect(shortLabel('abcdefghij', 5)).toBe('abcd\u2026');
    expect(shortLabel('\u{1F355}'.repeat(6), 5)).toBe(`${'\u{1F355}'.repeat(4)}\u2026`);
  });
});

describe('labelFontSize', () => {
  it('is what it was for equal slices, from 15 degrees up', () => {
    const forCount = (count: number) => labelFontSize(360 / count);
    expect(forCount(1)).toBe(11);
    expect(forCount(2)).toBe(11);
    expect(forCount(8)).toBe(11);
    expect(forCount(14)).toBe(8);
    expect(forCount(24)).toBe(6.333);
    expect(labelFontSize(15)).toBe(6.333);
  });

  it('gets smaller below 15 degrees, and gives no label under 10', () => {
    expect(labelFontSize(12)).toBe(5.067);
    expect(labelFontSize(10)).toBe(4.222);
    expect(labelFontSize(9.99)).toBe(0);
    expect(labelFontSize(360 / 231)).toBe(0);
  });
});

describe('buildSlices', () => {
  it('returns nothing for no options', () => {
    expect(buildSlices([])).toEqual([]);
  });

  it('draws one option as a full circle with a level label below the hub', () => {
    const [slice] = buildSlices(opts('Only me'));
    expect(slice?.path).toBe(
      `M 0 -${String(WHEEL_RADIUS)} A 96 96 0 1 1 0 96 A 96 96 0 1 1 0 -96 Z`,
    );
    expect(slice?.labelX).toBe(0);
    expect(slice?.labelY).toBe(40);
    expect(slice?.labelRotation).toBe(0);
    expect(slice?.colorIndex).toBe(0);
  });

  it('draws two halves, the first on the right', () => {
    const slices = buildSlices(opts('a', 'b'));
    expect(slices.map((s) => s.path)).toEqual([
      'M 0 0 L 0 -96 A 96 96 0 0 1 0 96 Z',
      'M 0 0 L 0 96 A 96 96 0 0 1 0 -96 Z',
    ]);
    expect(slices[0]?.labelX).toBeGreaterThan(0);
    expect(slices[1]?.labelX).toBeLessThan(0);
  });

  it('turns labels on the left half so they never read upside down', () => {
    const slices = buildSlices(opts('a', 'b', 'c', 'd'));
    // Centres at 45, 135, 225 and 315 degrees.
    expect(slices.map((s) => s.labelRotation)).toEqual([-45, 45, 315, 405]);
  });

  it('cycles colours and keeps the last slice off the first colour', () => {
    const nine = buildSlices(
      opts(...Array.from({ length: SEGMENT_COLORS + 1 }, (_, i) => String(i))),
    );
    expect(nine.map((s) => s.colorIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 1]);
    const three = buildSlices(opts('a', 'b', 'c'));
    expect(three.map((s) => s.colorIndex)).toEqual([0, 1, 2]);
  });

  it('keeps the full label and a short one', () => {
    const [slice] = buildSlices(opts('Reorganise the whole garage', 'b'));
    expect(slice?.label).toBe('Reorganise the whole garage');
    expect(slice?.shortLabel).toBe('Reorganise the \u2026');
  });
});

describe('weighted slices', () => {
  const heavy = [
    { label: 'a', weight: 3, paused: false },
    { label: 'b', weight: 1, paused: false },
  ];

  it('gives each slice its share of the circle', () => {
    const slices = buildSlices(heavy);
    expect(slices.map((s) => s.sweepDeg)).toEqual([270, 90]);
  });

  it('draws a slice over 180 degrees the long way round', () => {
    expect(buildSlices(heavy).map((s) => s.path)).toEqual([
      'M 0 0 L 0 -96 A 96 96 0 1 1 -96 0 Z',
      'M 0 0 L -96 0 A 96 96 0 0 1 0 -96 Z',
    ]);
  });
});

describe('targetRotation and indexAtPointer', () => {
  const mixes: [string, (i: number) => number][] = [
    ['equal', () => 1],
    ['mixed', (i) => ((i * 7) % 10) + 1],
    ['one heavy', (i) => (i === 0 ? 10 : 1)],
    ['one light among heavy', (i) => (i === 1 ? 1 : 10)],
  ];

  it.each(mixes)('lands on the winner at both ends of the jitter: %s weights', (_, weightOf) => {
    for (let count = 2; count <= 24; count += 1) {
      const weights = Array.from({ length: count }, (_, i) => weightOf(i));
      for (let winner = 0; winner < count; winner += 1) {
        for (const jitter of [-0.4, 0, 0.4]) {
          const current = (count * 37 + winner * 11) % 1000;
          const target = targetRotation(current, winner, weights, jitter, 5);
          expect(indexAtPointer(target, weights)).toBe(winner);
          expect(target).toBeGreaterThanOrEqual(current + 5 * 360);
          expect(target).toBeLessThan(current + 6 * 360);
        }
      }
    }
  });

  it('reads the slice under the pointer', () => {
    expect(indexAtPointer(0, [1, 1, 1, 1])).toBe(0);
    expect(indexAtPointer(-100, [1, 1, 1, 1])).toBe(1);
    expect(indexAtPointer(10, [1, 1, 1, 1])).toBe(3);
    expect(indexAtPointer(-260, [3, 1])).toBe(0);
    expect(indexAtPointer(-270, [3, 1])).toBe(1);
  });
});
