import { describe, expect, it } from 'vitest';
import {
  ADD_ERROR_MESSAGES,
  MAX_INPUT_CODE_UNITS,
  MAX_LABEL_LENGTH,
  MAX_OPTIONS,
  codePointLength,
  foldKey,
  isValidLabel,
  normalizeLabel,
  parseOptions,
} from './options';

describe('normalizeLabel', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeLabel('  take   out \t the\ntrash ')).toBe('take out the trash');
  });

  it('turns control characters into spaces and drops bidi controls', () => {
    expect(normalizeLabel('a\u0000b')).toBe('a b');
    expect(normalizeLabel('ab\u202Ecd\u2066')).toBe('abcd');
  });

  it('composes to NFC', () => {
    expect(normalizeLabel('cafe\u0301')).toBe('caf\u00e9');
  });

  it('composes a letter and accent that a dropped character had kept apart', () => {
    const accepted = parseOptions('Cafe\u200E\u0301', []);
    expect(accepted).toEqual({ ok: true, labels: ['Caf\u00e9'] });
    expect(isValidLabel(normalizeLabel('Cafe\u200E\u0301'))).toBe(true);
  });

  it('changes nothing the second time', () => {
    for (const raw of [
      'e\u2066\u0301',
      'e\u0000\u0301',
      ' \u2000e\u200F\u0301\u2001 ',
      '\u1100\u202A\u1161',
      '\u212B\u037E\u0344',
      '\ud83c\u200E\udf55',
    ]) {
      const once = normalizeLabel(raw);
      expect(normalizeLabel(once)).toBe(once);
    }
  });
});

describe('codePointLength and foldKey', () => {
  it('counts code points, not UTF-16 units', () => {
    expect(codePointLength('\u{1F355}\u{1F32E}')).toBe(2);
  });

  it('folds case', () => {
    expect(foldKey('Dishes')).toBe(foldKey('dishes'));
  });
});

describe('isValidLabel', () => {
  it('accepts a normalised label', () => {
    expect(isValidLabel('Walk the dog')).toBe(true);
  });

  it('rejects empty, unnormalised, comma and over-long labels', () => {
    expect(isValidLabel('')).toBe(false);
    expect(isValidLabel(' padded ')).toBe(false);
    expect(isValidLabel('a,b')).toBe(false);
    expect(isValidLabel('x'.repeat(MAX_LABEL_LENGTH + 1))).toBe(false);
  });

  it('rejects a huge label before normalising it, which would take most of a minute', () => {
    expect(isValidLabel(`a${'\u0301\u0316'.repeat(160_000)}`)).toBe(false);
  });

  it('accepts the longest label in characters of two code units', () => {
    expect(isValidLabel('\u{1F355}'.repeat(MAX_LABEL_LENGTH))).toBe(true);
  });
});

describe('parseOptions', () => {
  it('parses one option', () => {
    expect(parseOptions(' pizza ', [])).toEqual({ ok: true, labels: ['pizza'] });
  });

  it('parses several, skipping blank parts', () => {
    expect(parseOptions('pizza, , tacos,sushi,', [])).toEqual({
      ok: true,
      labels: ['pizza', 'tacos', 'sushi'],
    });
  });

  it('rejects input that is too long before parsing', () => {
    expect(parseOptions('a'.repeat(MAX_INPUT_CODE_UNITS + 1), [])).toEqual({
      ok: false,
      error: 'input-too-long',
    });
  });

  it('rejects blank input', () => {
    expect(parseOptions(' , ,', [])).toEqual({ ok: false, error: 'empty' });
  });

  it('rejects a label over the limit', () => {
    expect(parseOptions(`ok, ${'x'.repeat(MAX_LABEL_LENGTH + 1)}`, [])).toEqual({
      ok: false,
      error: 'label-too-long',
    });
  });

  it('accepts a label of exactly the limit in code points', () => {
    const label = '\u{1F355}'.repeat(MAX_LABEL_LENGTH);
    expect(parseOptions(label, [])).toEqual({ ok: true, labels: [label] });
  });

  it('rejects duplicates of existing options, ignoring case', () => {
    expect(parseOptions('PIZZA', ['pizza'])).toEqual({ ok: false, error: 'duplicate' });
  });

  it('rejects duplicates within the input', () => {
    expect(parseOptions('tacos, Tacos', [])).toEqual({ ok: false, error: 'duplicate' });
  });

  it('rejects input that would overflow the wheel', () => {
    const existing = Array.from({ length: MAX_OPTIONS - 1 }, (_, i) => `option ${String(i)}`);
    expect(parseOptions('one', existing)).toEqual({ ok: true, labels: ['one'] });
    expect(parseOptions('one, two', existing)).toEqual({ ok: false, error: 'too-many' });
  });

  it('has a message for every error', () => {
    for (const message of Object.values(ADD_ERROR_MESSAGES)) {
      expect(message.length).toBeGreaterThan(0);
    }
  });
});
