import { describe, expect, it } from 'vitest';
import { MAX_OPTIONS, parseOptions } from '../domain/options';
import { MemoryStorage } from '../testing/fake-platform';
import {
  MAX_HISTORY,
  OLD_STORAGE_KEY,
  STORAGE_KEY,
  defaultState,
  parseOldState,
  parseState,
  readState,
  writeState,
} from './persisted-state';
import { labelsOf, opts } from '../testing/options';

const history = [{ label: 'Dishes', atMs: 1_700_000_000_000 }];
/** As stored, and as read. */
const good = { options: [{ label: 'Dishes' }, { label: 'Trash' }], eliminate: true, history };
const goodState = { options: opts('Dishes', 'Trash'), eliminate: true, history };

describe('defaultState', () => {
  it('returns a fresh copy each time', () => {
    const a = defaultState();
    a.options.push(...opts('mutated'));
    expect(labelsOf(defaultState().options)).not.toContain('mutated');
    expect(defaultState().options.length).toBeGreaterThanOrEqual(2);
  });
});

describe('parseState', () => {
  it('reads a valid value', () => {
    expect(parseState(JSON.stringify(good))).toEqual(goodState);
  });

  it('reads weights and paused options, and never parses a label', () => {
    const options = [
      { label: 'dishes x2' },
      { label: 'trash', weight: 10 },
      { label: 'laundry', paused: true },
    ];
    expect(parseState(JSON.stringify({ ...good, options })).options).toEqual([
      { label: 'dishes x2', weight: 1, paused: false },
      { label: 'trash', weight: 10, paused: false },
      { label: 'laundry', weight: 1, paused: true },
    ]);
  });

  it('accepts an empty option list', () => {
    expect(parseState(JSON.stringify({ ...good, options: [] }))).toEqual({
      ...goodState,
      options: [],
    });
  });

  it('falls back to defaults for missing, unparsable or non-object values', () => {
    expect(parseState(null)).toEqual(defaultState());
    expect(parseState('{not json')).toEqual(defaultState());
    expect(parseState('null')).toEqual(defaultState());
    expect(parseState('[]')).toEqual(defaultState());
    expect(parseState('"text"')).toEqual(defaultState());
  });

  it('replaces only the invalid fields', () => {
    const state = parseState(JSON.stringify({ ...good, eliminate: 'yes' }));
    expect(state.options).toEqual(goodState.options);
    expect(state.history).toEqual(history);
    expect(state.eliminate).toBe(false);
  });

  it('rejects an invalid option list as a whole', () => {
    const defaults = defaultState().options;
    const tooMany = Array.from({ length: MAX_OPTIONS + 1 }, (_, i) => ({ label: `o${String(i)}` }));
    const bad = (option: unknown) => [{ label: 'Dishes' }, option];
    for (const options of [
      'Dishes',
      tooMany,
      ['Dishes'],
      bad(null),
      bad({ label: 3 }),
      bad({ label: ' padded ' }),
      bad({ label: 'a,b' }),
      bad({ label: 'dishes' }),
      bad({ label: 'x', weight: 0 }),
      bad({ label: 'x', weight: 11 }),
      bad({ label: 'x', weight: 1.5 }),
      bad({ label: 'x', weight: '2' }),
      bad({ label: 'x', weight: null }),
      bad({ label: 'x', paused: 'yes' }),
    ]) {
      expect(parseState(JSON.stringify({ ...good, options })).options).toEqual(defaults);
    }
  });

  it('rejects an invalid history as a whole', () => {
    const tooLong = Array.from({ length: MAX_HISTORY + 1 }, () => ({ label: 'x', atMs: 1 }));
    for (const history of [
      'none',
      tooLong,
      [null],
      [['Dishes', 1]],
      [{ label: 5, atMs: 1 }],
      [{ label: ' ', atMs: 1 }],
      [{ label: 'Dishes', atMs: '1' }],
      [{ label: 'Dishes', atMs: 1.5 }],
      [{ label: 'Dishes', atMs: -1 }],
      [{ label: 'Dishes', atMs: 8_640_000_000_000_001 }],
      [{ label: 'Dishes', atMs: Number.MAX_SAFE_INTEGER }],
    ]) {
      expect(parseState(JSON.stringify({ ...good, history })).history).toEqual([]);
    }
  });

  it('keeps the last moment a date can hold, and past it resets the results only', () => {
    const last = [{ label: 'Dishes', atMs: 8_640_000_000_000_000 }];
    expect(parseState(JSON.stringify({ ...good, history: last })).history).toEqual(last);
    expect(() => new Date(8_640_000_000_000_000).toISOString()).not.toThrow();

    const past = [{ label: 'Dishes', atMs: 8_640_000_000_000_001 }];
    expect(parseState(JSON.stringify({ ...good, history: past }))).toEqual({
      ...goodState,
      history: [],
    });
  });

  it('drops unknown keys in history entries', () => {
    const state = parseState(
      JSON.stringify({ ...good, history: [{ label: 'Dishes', atMs: 2, extra: true }] }),
    );
    expect(state.history).toEqual([{ label: 'Dishes', atMs: 2 }]);
  });
});

describe('parseOldState', () => {
  it('turns each label into an option of weight 1, without parsing it', () => {
    const raw = JSON.stringify({ ...good, options: ['dishes x2', 'Trash'], theme: 'dark' });
    expect(parseOldState(raw)).toEqual({ ...goodState, options: opts('dishes x2', 'Trash') });
  });

  it('falls back to the default list for anything that is not a list of labels', () => {
    for (const options of ['Dishes', [{ label: 'Dishes' }], ['a', 'A']]) {
      expect(parseOldState(JSON.stringify({ ...good, options })).options).toEqual(
        defaultState().options,
      );
    }
    expect(parseOldState(null)).toEqual(defaultState());
  });
});

describe('readState and writeState', () => {
  const old = JSON.stringify({
    options: ['dishes x2', 'Trash'],
    eliminate: true,
    history,
    theme: 'dark',
  });
  const fromOld = { ...goodState, options: opts('dishes x2', 'Trash') };

  function withOld(): MemoryStorage {
    const storage = new MemoryStorage();
    storage.setItem(OLD_STORAGE_KEY, old);
    return storage;
  }

  it('writes the documented shape and reads it back', () => {
    const storage = new MemoryStorage();
    const state = {
      options: [
        { label: 'dishes', weight: 2, paused: false },
        { label: 'trash', weight: 1, paused: false },
        { label: 'laundry', weight: 1, paused: true },
      ],
      eliminate: false,
      history,
    };
    expect(writeState(storage, state)).toBe(true);
    expect(STORAGE_KEY).toBe('wheelofmisfortune:v2');
    expect(storage.getItem(STORAGE_KEY)).toBe(
      '{"options":[{"label":"dishes","weight":2},{"label":"trash"},{"label":"laundry","paused":true}],' +
        '"eliminate":false,"history":[{"label":"Dishes","atMs":1700000000000}]}',
    );
    expect(readState(storage)).toEqual(state);
  });

  it('reads the old key while the new one is absent', () => {
    expect(OLD_STORAGE_KEY).toBe('wheelofmisfortune:v1');
    expect(readState(withOld())).toEqual(fromOld);
  });

  it('never writes or removes the old key', () => {
    const storage = withOld();
    writeState(storage, defaultState());
    expect(storage.getItem(OLD_STORAGE_KEY)).toBe(old);
    expect(readState(storage)).toEqual(defaultState());
  });

  it.each(['', '{no', '[]', '{}'])(
    'does not use the old key when the new one holds %j',
    (value) => {
      const storage = withOld();
      storage.setItem(STORAGE_KEY, value);
      expect(readState(storage)).toEqual(defaultState());
    },
  );

  it('uses defaults and reports failure without storage', () => {
    expect(readState(null)).toEqual(defaultState());
    expect(writeState(null, defaultState())).toBe(false);
  });

  it('reads back an accented label typed with a bidi mark inside it', () => {
    const storage = new MemoryStorage();
    const added = parseOptions('Cafe\u200E\u0301, tea', []);
    const options = added.ok ? [...added.options] : [];
    writeState(storage, { ...defaultState(), options });
    expect(readState(storage)?.options).toEqual(opts('Caf\u00e9', 'tea'));
  });

  it('never throws when storage does', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    storage.failWrites = true;
    expect(readState(storage)).toBeNull();
    expect(writeState(storage, defaultState())).toBe(false);
  });

  it.each([STORAGE_KEY, OLD_STORAGE_KEY])('reads null when reading %s throws', (key) => {
    const storage = withOld();
    const read = storage.getItem.bind(storage);
    storage.getItem = (asked) => {
      if (asked === key) throw new DOMException('blocked', 'SecurityError');
      return read(asked);
    };
    expect(readState(storage)).toBeNull();
  });
});
