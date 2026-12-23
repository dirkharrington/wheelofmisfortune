import { describe, expect, it } from 'vitest';
import { checkSave } from '../domain/saved-wheel';
import { parseOptions } from '../domain/options';
import { MemoryStorage } from '../testing/fake-platform';
import { OLD_WHEELS_KEY, WHEELS_KEY, parseWheels, readWheels, writeWheels } from './wheels-storage';
import { opts } from '../testing/options';

const stored = (name: unknown, ...labels: unknown[]) => ({
  name,
  options: labels.map((label) => ({ label })),
});
const parse = (...wheels: unknown[]) => parseWheels(JSON.stringify({ wheels }));
const ten = Array.from({ length: 10 }, (_, i) => stored(`Wheel ${String(i)}`, 'a', 'b'));
const namesWithout = (index: number) =>
  ten.map((wheel) => wheel.name).filter((_, i) => i !== index);

describe('parseWheels', () => {
  it('reads names and options in order', () => {
    expect(parse(stored('Dinner', 'pizza', 'tacos'), stored('Chores, weekdays', 'dishes'))).toEqual(
      [
        { name: 'Dinner', options: opts('pizza', 'tacos') },
        { name: 'Chores, weekdays', options: opts('dishes') },
      ],
    );
  });

  it('is empty for missing, unparsable or differently shaped text', () => {
    for (const raw of [null, '{no', 'null', '[]', '"x"', '{}', '{"wheels":{}}']) {
      expect(parseWheels(raw)).toEqual([]);
    }
  });

  it.each([
    ['is not an object', 'Dinner'],
    ['is a list', ['Dinner']],
    ['has a name of the wrong type', stored(7, 'a')],
    ['has a name that is not normalised', stored(' padded ', 'a')],
    ['has an invisible name', stored('\u200B', 'a')],
    ['has options of the wrong type', { name: 'Bad', options: 'a' }],
    ['has a bare string as an option', { name: 'Bad', options: ['a'] }],
    ['has a label of the wrong type', stored('Bad', 3)],
    ['has a label over 40 code points', stored('Bad', 'x'.repeat(41))],
    ['has a label with a comma', stored('Bad', 'a,b')],
    ['has a duplicate label', stored('Bad', 'a', 'A')],
    ['has no options', stored('Bad')],
    ['has 25 options', stored('Bad', ...Array.from({ length: 25 }, (_, i) => `o${String(i)}`))],
    ['has a weight out of range', { name: 'Bad', options: [{ label: 'a', weight: 11 }] }],
    ['has a paused of the wrong type', { name: 'Bad', options: [{ label: 'a', paused: 1 }] }],
  ])('skips only the wheel that %s', (_, damaged) => {
    const wheels = parse(...ten.slice(0, 4), damaged, ...ten.slice(5));
    expect(wheels.map((wheel) => wheel.name)).toEqual(namesWithout(4));
  });

  it('skips repeated names, ignoring case', () => {
    expect(parse(stored('Dinner', 'a'), stored('DINNER', 'b'))).toEqual([
      { name: 'Dinner', options: opts('a') },
    ]);
  });

  it('keeps the first 10 valid wheels', () => {
    const wheels = parse(stored('', 'a'), ...ten, stored('Eleventh', 'a'));
    expect(wheels.map((wheel) => wheel.name)).toEqual(ten.map((wheel) => wheel.name));
  });

  it('ignores properties it does not know', () => {
    const wheel = { name: 'Dinner', colour: 'red', options: [{ label: 'pizza', emoji: 'x' }] };
    expect(parseWheels(JSON.stringify({ wheels: [wheel], version: 2 }))).toEqual([
      { name: 'Dinner', options: opts('pizza') },
    ]);
  });
});

describe('the key from earlier releases', () => {
  const old = JSON.stringify({ wheels: [stored('Old', 'dishes x2', 'trash')] });
  const oldWheels = [{ name: 'Old', options: opts('dishes x2', 'trash') }];

  function withOld(): MemoryStorage {
    const storage = new MemoryStorage();
    storage.setItem(OLD_WHEELS_KEY, old);
    return storage;
  }

  it('is read while the new key is absent, and labels are not parsed for a weight', () => {
    expect([WHEELS_KEY, OLD_WHEELS_KEY]).toEqual([
      'wheelofmisfortune:wheels:v2',
      'wheelofmisfortune:wheels:v1',
    ]);
    expect(readWheels(withOld())).toEqual(oldWheels);
  });

  it('is never written or removed', () => {
    const storage = withOld();
    writeWheels(storage, [...oldWheels, { name: 'New', options: opts('a') }]);
    writeWheels(storage, []);
    expect(storage.getItem(OLD_WHEELS_KEY)).toBe(old);
    // An empty list is a value: the old wheels don't come back.
    expect(readWheels(storage)).toEqual([]);
  });

  it.each(['', '{no', '[]', '{}'])('is not used when the new key holds %j', (damaged) => {
    const storage = withOld();
    storage.setItem(WHEELS_KEY, damaged);
    expect(readWheels(storage)).toEqual([]);
  });
});

describe('readWheels and writeWheels', () => {
  it('writes the documented shape and reads it back', () => {
    const storage = new MemoryStorage();
    const wheels = [
      {
        name: 'Dinner',
        options: [
          { label: 'pizza', weight: 2, paused: false },
          { label: 'tacos', weight: 1, paused: false },
          { label: 'soup', weight: 3, paused: true },
          { label: 'dishes x2', weight: 1, paused: false },
        ],
      },
    ];
    expect(writeWheels(storage, wheels)).toBe(true);
    expect(storage.getItem(WHEELS_KEY)).toBe(
      '{"wheels":[{"name":"Dinner","options":[{"label":"pizza","weight":2},{"label":"tacos"},' +
        '{"label":"soup","weight":3,"paused":true},{"label":"dishes x2"}]}]}',
    );
    expect(readWheels(storage)).toEqual(wheels);
  });

  it('reads back whatever is accepted, with bidi characters between a letter and its accent', () => {
    const storage = new MemoryStorage();
    const check = checkSave('Cafe\u200E\u0301 \u2067menu\u2069', opts('x'), []);
    const added = parseOptions('cre\u2066\u0300me, a\u202E\u030Ab', []);
    const wheel = {
      name: check.ok ? check.name : '',
      options: added.ok ? added.options : [],
    };
    writeWheels(storage, [wheel]);
    expect(readWheels(storage)).toEqual([
      { name: 'Caf\u00e9 menu', options: opts('cr\u00e8me', '\u00e5b') },
    ]);
  });

  it('tells an empty list apart from storage that cannot be read', () => {
    const storage = new MemoryStorage();
    expect(readWheels(storage)).toEqual([]);
    storage.failReads = true;
    expect(readWheels(storage)).toBeNull();
    expect(readWheels(null)).toBeNull();
  });

  it('reports a failed write', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    expect(writeWheels(storage, [])).toBe(false);
    expect(writeWheels(null, [])).toBe(false);
  });
});

describe('the misfortune mode of a wheel', () => {
  const one = { name: 'a', options: opts('x') };

  it.each([true, false])('keeps %j over the round trip', (eliminate) => {
    const storage = new MemoryStorage();
    writeWheels(storage, [{ ...one, eliminate }]);
    expect(storage.getItem(WHEELS_KEY)).toBe(
      `{"wheels":[{"name":"a","options":[{"label":"x"}],"eliminate":${String(eliminate)}}]}`,
    );
    expect(readWheels(storage)).toStrictEqual([{ ...one, eliminate }]);
  });

  it('keeps an absent one absent', () => {
    const storage = new MemoryStorage();
    writeWheels(storage, [one]);
    expect(storage.getItem(WHEELS_KEY)).toBe('{"wheels":[{"name":"a","options":[{"label":"x"}]}]}');
    expect(readWheels(storage)).toStrictEqual([one]);
  });

  it.each(['"yes"', '1', 'null'])('reads %s as absent and keeps the wheel', (value) => {
    const raw = `{"wheels":[{"name":"a","options":[{"label":"x"}],"eliminate":${value}}]}`;
    expect(parseWheels(raw)).toStrictEqual([one]);
  });
});
