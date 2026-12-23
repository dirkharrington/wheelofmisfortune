import { describe, expect, it } from 'vitest';
import { MAX_INPUT_CODE_UNITS } from './options';
import {
  MAX_NAME_LENGTH,
  MAX_WHEELS,
  type SavedWheel,
  WHEELS_ERROR_MESSAGES,
  checkSave,
  isShareableName,
  isValidName,
  planImport,
  sameWheel,
} from './saved-wheel';
import { opts } from '../testing/options';

const options = opts('pizza', 'tacos');
const full: SavedWheel[] = Array.from({ length: MAX_WHEELS }, (_, i) => ({
  name: `Wheel ${String(i)}`,
  options,
}));
const longName = 'x'.repeat(MAX_NAME_LENGTH + 1);
/** Zero-width space, soft hyphen, word joiner, variation selector, Hangul filler and tag space. */
const invisible = ['\u200B', '\u00AD', '\u2060', '\uFE0F', '\u3164', '\u{E0020}'];

describe('isValidName', () => {
  it('accepts a normalised name, commas included, up to the limit in code points', () => {
    expect(isValidName('Chores, weekdays')).toBe(true);
    expect(isValidName('\u{1F355}'.repeat(MAX_NAME_LENGTH))).toBe(true);
  });

  it('rejects empty, unnormalised, over-long and invisible names', () => {
    for (const name of ['', ' padded ', 'e\u0301', 'a\u200Eb', longName, ...invisible]) {
      expect(isValidName(name)).toBe(false);
    }
  });

  it('rejects a huge name before normalising it, which would take most of a minute', () => {
    expect(isValidName(`a${'\u0301\u0316'.repeat(160_000)}`)).toBe(false);
  });
});

describe('checkSave', () => {
  it('returns the normalised name of a new wheel', () => {
    expect(checkSave('  Friday   dinner ', options, [])).toEqual({
      ok: true,
      name: 'Friday dinner',
      replaces: null,
    });
  });

  it('finds the wheel a name would replace, ignoring case', () => {
    const dinner = { name: 'Dinner', options: opts('sushi') };
    expect(checkSave('dINNER', options, [dinner])).toEqual({
      ok: true,
      name: 'dINNER',
      replaces: dinner,
    });
  });

  it('refuses a name with no visible character', () => {
    for (const input of ['', '   ', '\u0000', '\u200E', ...invisible, invisible.join('')]) {
      expect(checkSave(input, options, [])).toEqual({ ok: false, error: 'empty-name' });
    }
  });

  it('refuses a long name, and long input before normalising it', () => {
    const error = { ok: false, error: 'name-too-long' };
    expect(checkSave(longName, options, [])).toEqual(error);
    expect(checkSave(' '.repeat(MAX_INPUT_CODE_UNITS + 1), options, [])).toEqual(error);
  });

  it('refuses a wheel with no options', () => {
    expect(checkSave('Dinner', [], [])).toEqual({ ok: false, error: 'no-options' });
  });

  it('refuses an 11th wheel but not a replacement', () => {
    expect(checkSave('One more', options, full)).toEqual({ ok: false, error: 'full' });
    expect(checkSave('wheel 3', options, full)).toMatchObject({ ok: true });
  });

  it('reports the first rule broken', () => {
    expect(checkSave('', [], full)).toEqual({ ok: false, error: 'empty-name' });
    expect(checkSave(longName, [], full)).toEqual({ ok: false, error: 'name-too-long' });
    expect(checkSave('New', [], full)).toEqual({ ok: false, error: 'no-options' });
  });

  it('has a message for every error', () => {
    for (const message of Object.values(WHEELS_ERROR_MESSAGES)) {
      expect(message.length).toBeGreaterThan(0);
    }
  });
});

describe('planImport', () => {
  const wheel = (name: string, ...labels: string[]) => ({ name, options: opts(...labels) });
  const stored = [wheel('A', 'x'), wheel('Dinner', 'pizza'), wheel('C', 'z')];

  it('adds new names at the end, replaces in place and leaves identical wheels alone', () => {
    const incoming = [wheel('New', 'n'), wheel('dinner', 'sushi'), wheel('A', 'x')];
    expect(planImport(incoming, stored)).toEqual({
      ok: true,
      wheels: [wheel('A', 'x'), wheel('dinner', 'sushi'), wheel('C', 'z'), wheel('New', 'n')],
      added: ['New'],
      replaced: ['dinner'],
      unchanged: ['A'],
    });
    expect(stored[1]).toEqual(wheel('Dinner', 'pizza'));
  });

  it.each([
    ['its case', wheel('a', 'x')],
    ['a weight', { name: 'A', options: [{ label: 'x', weight: 2, paused: false }] }],
    ['a pause', { name: 'A', options: [{ label: 'x', weight: 1, paused: true }] }],
  ])('counts a wheel that differs in %s as a replacement', (_, incoming) => {
    expect(planImport([incoming], stored)).toMatchObject({ replaced: [incoming.name] });
  });

  it('refuses a list that would pass ten, and allows replacing in a full one', () => {
    const ten = Array.from({ length: 10 }, (_, i) => wheel(`W${String(i)}`, 'a'));
    expect(planImport([wheel('W0', 'b')], ten)).toMatchObject({ ok: true });
    expect(planImport([wheel('W0', 'b'), wheel('More', 'a')], ten)).toEqual({
      ok: false,
      error: 'full',
    });
  });
});

describe('isShareableName', () => {
  it.each(['Dinner', 'Fish, chips', '\u0645\u06CC\u200C\u062E', '\u{1F468}\u200D\u{1F373} night'])(
    'allows %j',
    (name) => {
      expect(isShareableName(name)).toBe(true);
    },
  );

  it.each(['Din\u200Bner', 'Din\u200Cner', 'Dinner\u2060', ' Dinner', '\u200B', 'x'.repeat(41)])(
    'refuses %j',
    (name) => {
      expect(isShareableName(name)).toBe(false);
    },
  );
});

describe('misfortune mode', () => {
  const dinner: SavedWheel = { name: 'Dinner', options };

  it('tells absent from false, and on from off', () => {
    expect(sameWheel(dinner, { ...dinner })).toBe(true);
    expect(sameWheel({ ...dinner, eliminate: true }, { ...dinner, eliminate: true })).toBe(true);
    expect(sameWheel(dinner, { ...dinner, eliminate: false })).toBe(false);
    expect(sameWheel({ ...dinner, eliminate: true }, { ...dinner, eliminate: false })).toBe(false);
    expect(sameWheel(dinner, { ...dinner, name: 'dinner' })).toBe(false);
    expect(sameWheel(dinner, { ...dinner, options: opts('pizza') })).toBe(false);
  });

  it('stays with a wheel an import replaces, and an added wheel has none', () => {
    const incoming = [
      { ...dinner, options: opts('soup'), eliminate: false },
      { name: 'New', options, eliminate: true },
    ];
    const plan = planImport(incoming, [{ ...dinner, eliminate: true }]);
    expect(plan.ok && plan.wheels).toStrictEqual([
      { name: 'Dinner', options: opts('soup'), eliminate: true },
      { name: 'New', options },
    ]);
    const without = planImport([{ ...dinner, options: opts('soup') }], [dinner]);
    expect(without.ok && without.wheels).toStrictEqual([{ name: 'Dinner', options: opts('soup') }]);
  });

  it('does not make a wheel with the same name and options a change', () => {
    const plan = planImport([dinner], [{ ...dinner, eliminate: false }]);
    expect(plan.ok && plan.unchanged).toEqual(['Dinner']);
    expect(plan.ok && plan.wheels).toStrictEqual([{ ...dinner, eliminate: false }]);
  });
});
