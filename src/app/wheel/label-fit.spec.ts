import { describe, expect, it } from 'vitest';
import { LABEL_INNER_RADIUS, LABEL_OUTER_RADIUS, fitFontSize, labelWidth } from './label-fit';
import { buildSlices, labelFontSize } from '../domain/wheel-geometry';

describe('labelWidth', () => {
  it('gives wide characters more room than narrow ones', () => {
    expect(labelWidth('ill')).toBeLessThan(labelWidth('abc'));
    expect(labelWidth('abc')).toBeLessThan(labelWidth('ABC'));
    expect(labelWidth('ABC')).toBeLessThan(labelWidth('WMW'));
    expect(labelWidth('WMW')).toBeLessThan(labelWidth('\u{1F355}'.repeat(3)));
  });

  it('makes room for vowel signs that sit beside their letter', () => {
    // Tamil KA with the vowel sign AA; Hangul filler.
    expect(labelWidth('\u0b95\u0bbe')).toBeGreaterThan(labelWidth('\u0b95'));
    expect(labelWidth('\u3164')).toBeGreaterThan(0);
  });

  it('knows the characters that are wider than most', () => {
    const ordinary = labelWidth('\u0e01');
    for (const wide of ['\u{1242b}', '\ufdfd', '\ufd65', '\u0601', '\u0bcc', '\u{131c0}']) {
      expect(labelWidth(wide)).toBeGreaterThan(ordinary);
    }
    expect(labelWidth('\u01c4')).toBeGreaterThan(labelWidth('\u00c9'));
    expect(labelWidth('\u00c9')).toBeGreaterThan(labelWidth('\u00e9'));
    expect(labelWidth('\u13a0')).toBeGreaterThan(labelWidth('\u00c9'));
  });

  it('does not overestimate common scripts, so their labels stay readable', () => {
    // Hindi "khana banana", Georgian and Armenian letters.
    expect(labelWidth('\u0916\u093e\u0928\u093e \u092c\u0928\u093e\u0928\u093e')).toBeLessThan(10);
    expect(labelWidth('\u10d0')).toBeLessThan(1.1);
    expect(labelWidth('\u0561')).toBeLessThan(1.1);
  });

  it('ignores combining marks and joiners', () => {
    expect(labelWidth('e\u0301')).toBe(labelWidth('e'));
    expect(labelWidth('\u200d')).toBe(0);
  });
});

describe('fitFontSize', () => {
  it('keeps the largest size for a label that fits', () => {
    expect(fitFontSize('Dishes', 0, -54, 11)).toBe(11);
  });

  it('lets a lone centred label use the whole wheel', () => {
    expect(fitFontSize('Take out the tr\u2026', 0, 0, 11)).toBe(11);
  });

  it('keeps every label between the hub and the rim, for every wheel size', () => {
    for (const label of ['Take out the trash', 'W'.repeat(40), '\u{1F355}'.repeat(40)]) {
      for (let count = 2; count <= 24; count += 1) {
        for (const slice of buildSlices(Array.from({ length: count }, () => label))) {
          const { shortLabel, labelX, labelY } = slice;
          const size = fitFontSize(shortLabel, labelX, labelY, labelFontSize(count));
          const radius = Math.hypot(labelX, labelY);
          const half = (labelWidth(shortLabel) * size) / 2;
          expect(radius + half).toBeLessThanOrEqual(LABEL_OUTER_RADIUS + 0.001);
          expect(radius - half).toBeGreaterThanOrEqual(LABEL_INNER_RADIUS - 0.001);
        }
      }
    }
  });
});
