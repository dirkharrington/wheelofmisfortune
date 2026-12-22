import { describe, expect, it } from 'vitest';
import { checkSave } from '../domain/saved-wheel';
import { parseOptions } from '../domain/options';
import { MemoryStorage } from '../testing/fake-platform';
import { WHEELS_KEY, parseWheels, readWheels, writeWheels } from './wheels-storage';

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
        { name: 'Dinner', options: ['pizza', 'tacos'] },
        { name: 'Chores, weekdays', options: ['dishes'] },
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
  ])('skips only the wheel that %s', (_, damaged) => {
    const wheels = parse(...ten.slice(0, 4), damaged, ...ten.slice(5));
    expect(wheels.map((wheel) => wheel.name)).toEqual(namesWithout(4));
  });

  it('skips repeated names, ignoring case', () => {
    expect(parse(stored('Dinner', 'a'), stored('DINNER', 'b'))).toEqual([
      { name: 'Dinner', options: ['a'] },
    ]);
  });

  it('keeps the first 10 valid wheels', () => {
    const wheels = parse(stored('', 'a'), ...ten, stored('Eleventh', 'a'));
    expect(wheels.map((wheel) => wheel.name)).toEqual(ten.map((wheel) => wheel.name));
  });

  it('ignores properties it does not know', () => {
    const wheel = { name: 'Dinner', colour: 'red', options: [{ label: 'pizza', weight: 3 }] };
    expect(parseWheels(JSON.stringify({ wheels: [wheel], version: 2 }))).toEqual([
      { name: 'Dinner', options: ['pizza'] },
    ]);
  });
});

describe('readWheels and writeWheels', () => {
  it('writes the documented shape and reads it back', () => {
    const storage = new MemoryStorage();
    const wheels = [{ name: 'Dinner', options: ['pizza', 'tacos'] }];
    expect(writeWheels(storage, wheels)).toBe(true);
    expect(storage.getItem(WHEELS_KEY)).toBe(
      '{"wheels":[{"name":"Dinner","options":[{"label":"pizza"},{"label":"tacos"}]}]}',
    );
    expect(readWheels(storage)).toEqual(wheels);
  });

  it('reads back whatever is accepted, with bidi characters between a letter and its accent', () => {
    const storage = new MemoryStorage();
    const check = checkSave('Cafe\u200E\u0301 \u2067menu\u2069', ['x'], []);
    const added = parseOptions('cre\u2066\u0300me, a\u202E\u030Ab', []);
    const wheel = {
      name: check.ok ? check.name : '',
      options: added.ok ? added.labels : [],
    };
    writeWheels(storage, [wheel]);
    expect(readWheels(storage)).toEqual([
      { name: 'Caf\u00e9 menu', options: ['cr\u00e8me', '\u00e5b'] },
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
