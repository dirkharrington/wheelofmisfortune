import { describe, expect, it } from 'vitest';
import { MAX_LABEL_LENGTH, MAX_OPTIONS, type WheelOption } from './options';
import {
  EXPORT_FILE_NAME,
  MAX_FILE_BYTES,
  PORTABLE_ERROR_MESSAGES,
  readFileText,
  writeFileText,
} from './portable';
import { MAX_NAME_LENGTH, MAX_WHEELS, type SavedWheel } from './saved-wheel';
import { opts } from '../testing/options';

const file = (wheels: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ format: 'wheelofmisfortune', version: 1, wheels, ...extra });
const dinner = { name: 'Dinner', options: [{ label: 'pizza' }] };
const written = (wheels: readonly SavedWheel[]) => {
  const result = writeFileText(wheels);
  if (!result.ok) throw new Error(result.error);
  return result.text;
};

/** Ten full wheels, the longest names and labels, in characters of the given kind. */
function fullest(character: string): SavedWheel[] {
  // Each label stays unique and within 40 code points.
  const padded = (start: string, length: number) =>
    start + character.repeat(length - Array.from(start).length);
  return Array.from({ length: MAX_WHEELS }, (_, w) => ({
    name: padded(`w${String(w)}`, MAX_NAME_LENGTH),
    options: Array.from({ length: MAX_OPTIONS }, (_, o): WheelOption => ({
      label: padded(`o${String(o)}`, MAX_LABEL_LENGTH),
      weight: 1 + (o % 10),
      paused: o % 3 === 0,
    })),
  }));
}

describe('writeFileText and readFileText', () => {
  it('writes the documented shape, with weight 1 and paused false left out', () => {
    expect(EXPORT_FILE_NAME).toBe('wheels.json');
    const wheel = {
      name: 'Dinner',
      options: [
        { label: 'pizza', weight: 2, paused: false },
        { label: 'tacos', weight: 1, paused: true },
      ],
    };
    expect(written([wheel])).toBe(
      '{"format":"wheelofmisfortune","version":1,"wheels":[{"name":"Dinner","options":' +
        '[{"label":"pizza","weight":2},{"label":"tacos","paused":true}]}]}',
    );
  });

  it.each(['x', '\u00e9', '\u20ac', '\u{1F355}', '"', '\\'])(
    'round-trips ten full wheels of %j within the limit, losing nothing',
    (character) => {
      const wheels = fullest(character);
      const text = written(wheels);
      expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(MAX_FILE_BYTES);
      expect(readFileText(text)).toEqual({ ok: true, wheels });
    },
  );

  it('keeps the order of wheels and options', () => {
    const wheels = [
      { name: 'b', options: opts('z', 'a') },
      { name: 'a', options: opts('m') },
    ];
    expect(readFileText(written(wheels))).toEqual({ ok: true, wheels });
  });

  it('refuses to write a label that could not be read back, and names the wheel', () => {
    for (const label of ['a\u200Bb', '\u2800']) {
      expect(
        writeFileText([
          { name: 'Fine', options: opts('ok') },
          { name: 'Dinner', options: opts('ok', label) },
        ]),
      ).toEqual({ ok: false, error: 'hidden-label', wheel: 'Dinner' });
    }
  });
});

describe('a name with a hidden character', () => {
  it('is not written, and the wheel is named', () => {
    const wheels = [
      { name: 'Fine', options: opts('a') },
      { name: 'Din\u200Bner', options: opts('b') },
    ];
    expect(writeFileText(wheels)).toEqual({
      ok: false,
      error: 'hidden-name',
      wheel: 'Din\u200Bner',
    });
  });
});

describe('readFileText refuses', () => {
  const error = (text: string) => {
    const result = readFileText(text);
    return result.ok ? 'accepted' : result.error;
  };
  const options = (...list: unknown[]) => file([{ name: 'A', options: list }]);

  it.each(['', '{', 'PK\u0003\u0004', '['.repeat(60_000)])('damaged text %#', (text) => {
    expect(error(text)).toBe('damaged');
  });

  it('a text over the limit, without parsing it', () => {
    expect(error(' '.repeat(MAX_FILE_BYTES + 1))).toBe('too-large');
  });

  it.each([
    'null',
    '[]',
    '"wheelofmisfortune"',
    '{}',
    '{"format":"other","version":1,"wheels":[]}',
    '{"__proto__":{"format":"wheelofmisfortune","version":1}}',
    '{"format":"wheelofmisfortune","wheels":[]}',
    '{"format":"wheelofmisfortune","version":"1","wheels":[]}',
    '{"format":"wheelofmisfortune","version":0,"wheels":[]}',
  ])('what is not one of ours: %s', (text) => {
    expect(error(text)).toBe('not-a-wheel');
  });

  it('a higher version, whatever else it holds', () => {
    expect(error(file('something new', { version: 2 }))).toBe('newer-version');
    expect(PORTABLE_ERROR_MESSAGES['newer-version']).toContain('newer version of the app');
  });

  const name = (value: unknown) => file([{ ...dinner, name: value }]);
  it.each([
    ['no wheels', file(undefined)],
    ['wheels that are not a list', file({ 0: dinner })],
    ['an empty list', file([])],
    ['eleven wheels', file(Array.from({ length: 11 }, (_, i) => ({ ...dinner, name: String(i) })))],
    ['a wheel that is not an object', file([dinner, 'Chores'])],
    ['a wheel without a name', file([{ options: dinner.options }])],
    ['a name that is not text', name(5)],
    ['a name that is not normalised', name(' Dinner ')],
    ['a name with nothing to see', name('\u200B')],
    ['a name with a hidden character', name('Din\u200Bner')],
    ['a name that is too long', name('x'.repeat(MAX_NAME_LENGTH + 1))],
    ['two names equal without case', file([dinner, { ...dinner, name: 'dinner' }])],
    ['no options', options()],
    ['options that are not a list', file([{ name: 'A', options: 'pizza' }])],
    ['too many options', options(...Array.from({ length: 25 }, (_, i) => ({ label: String(i) })))],
    ['an option that is not an object', options('pizza')],
    ['a label that is not text', options({ label: 1 })],
    ['a label with a comma', options({ label: 'a,b' })],
    ['a label that is too long', options({ label: 'x'.repeat(MAX_LABEL_LENGTH + 1) })],
    ['a label that is not normalised', options({ label: 'a\u202Eb' })],
    ['a label with a hidden character', options({ label: 'piz\u200Bza' })],
    ['a label with nothing to see', options({ label: '\u3164' })],
    ['two labels equal without case', options({ label: 'a' }, { label: 'A' })],
    ['weight 0', options({ label: 'a', weight: 0 })],
    ['weight 11', options({ label: 'a', weight: 11 })],
    ['a fraction of a weight', options({ label: 'a', weight: 1.5 })],
    ['a weight as text', options({ label: 'a', weight: '2' })],
    ['a null weight', options({ label: 'a', weight: null })],
    [
      'a weight too large to be a number',
      options({ label: 'a' }).replace('}]', ',"weight":1e999}]'),
    ],
    ['paused as text', options({ label: 'a', paused: 'no' })],
    ['one bad wheel among good ones', file([dinner, { name: 'B', options: [] }])],
  ])('%s', (_, text) => {
    expect(error(text)).toBe('broken-rule');
  });

  it('nothing for unknown properties, which are never copied, __proto__ included', () => {
    const text =
      '{"format":"wheelofmisfortune","version":1,"added":true,"__proto__":{"polluted":1},"wheels":' +
      '[{"name":"A","__proto__":{"polluted":1},"colour":"red","options":' +
      '[{"label":"a","__proto__":{"weight":10},"constructor":{"prototype":1},"odds":99}]}]}';
    const result = readFileText(text);
    expect(result).toEqual({ ok: true, wheels: [{ name: 'A', options: opts('a') }] });
    const wheel = result.ok ? result.wheels[0] : undefined;
    expect(Object.keys(wheel ?? {})).toEqual(['name', 'options']);
    expect(Object.keys(wheel?.options[0] ?? {})).toEqual(['label', 'weight', 'paused']);
    expect(Object.prototype).not.toHaveProperty('polluted');
  });
});
