import { describe, expect, it } from 'vitest';
import { MAX_OPTIONS, parseOptions } from '../domain/options';
import { MemoryStorage } from '../testing/fake-platform';
import {
  MAX_HISTORY,
  OLD_STORAGE_KEY,
  STORAGE_KEY,
  defaultState,
  dropStaleResults,
  parseOldState,
  parseState,
  readState,
  writeState,
} from './persisted-state';
import { RESULTS_KEY } from './results-storage';
import { EN } from '../i18n/en';
import { labelsOf, opts } from '../testing/options';

const SAMPLES = EN.samples;

const history = [{ label: 'Dishes', atMs: 1_700_000_000_000 }];
/** As stored, and as read. */
const good = { options: [{ label: 'Dishes' }, { label: 'Trash' }], eliminate: true, history };
const goodState = { options: opts('Dishes', 'Trash'), eliminate: true, history };

describe('defaultState', () => {
  it('returns a fresh copy each time', () => {
    const a = defaultState(SAMPLES);
    a.options.push(...opts('mutated'));
    expect(labelsOf(defaultState(SAMPLES).options)).not.toContain('mutated');
    expect(defaultState(SAMPLES).options.length).toBeGreaterThanOrEqual(2);
  });
});

describe('parseState', () => {
  it('reads a valid value', () => {
    expect(parseState(JSON.stringify(good), SAMPLES)).toEqual(goodState);
  });

  it('reads weights and paused options, and never parses a label', () => {
    const options = [
      { label: 'dishes x2' },
      { label: 'trash', weight: 10 },
      { label: 'laundry', paused: true },
    ];
    expect(parseState(JSON.stringify({ ...good, options }), SAMPLES).options).toEqual([
      { label: 'dishes x2', weight: 1, paused: false },
      { label: 'trash', weight: 10, paused: false },
      { label: 'laundry', weight: 1, paused: true },
    ]);
  });

  it('accepts an empty option list', () => {
    expect(parseState(JSON.stringify({ ...good, options: [] }), SAMPLES)).toEqual({
      ...goodState,
      options: [],
    });
  });

  it('falls back to defaults for missing, unparsable or non-object values', () => {
    expect(parseState(null, SAMPLES)).toEqual(defaultState(SAMPLES));
    expect(parseState('{not json', SAMPLES)).toEqual(defaultState(SAMPLES));
    expect(parseState('null', SAMPLES)).toEqual(defaultState(SAMPLES));
    expect(parseState('[]', SAMPLES)).toEqual(defaultState(SAMPLES));
    expect(parseState('"text"', SAMPLES)).toEqual(defaultState(SAMPLES));
  });

  it('replaces only the invalid fields', () => {
    const state = parseState(JSON.stringify({ ...good, eliminate: 'yes' }), SAMPLES);
    expect(state.options).toEqual(goodState.options);
    expect(state.history).toEqual(history);
    expect(state.eliminate).toBe(false);
  });

  it('rejects an invalid option list as a whole', () => {
    const defaults = defaultState(SAMPLES).options;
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
      expect(parseState(JSON.stringify({ ...good, options }), SAMPLES).options).toEqual(defaults);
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
      expect(parseState(JSON.stringify({ ...good, history }), SAMPLES).history).toEqual([]);
    }
  });

  it('keeps the last moment a date can hold, and past it resets the results only', () => {
    const last = [{ label: 'Dishes', atMs: 8_640_000_000_000_000 }];
    expect(parseState(JSON.stringify({ ...good, history: last }), SAMPLES).history).toEqual(last);
    expect(() => new Date(8_640_000_000_000_000).toISOString()).not.toThrow();

    const past = [{ label: 'Dishes', atMs: 8_640_000_000_000_001 }];
    expect(parseState(JSON.stringify({ ...good, history: past }), SAMPLES)).toEqual({
      ...goodState,
      history: [],
    });
  });

  it('drops unknown keys in history entries', () => {
    const state = parseState(
      JSON.stringify({ ...good, history: [{ label: 'Dishes', atMs: 2, extra: true }] }),
      SAMPLES,
    );
    expect(state.history).toEqual([{ label: 'Dishes', atMs: 2 }]);
  });
});

describe('parseOldState', () => {
  it('turns each label into an option of weight 1, without parsing it', () => {
    const raw = JSON.stringify({ ...good, options: ['dishes x2', 'Trash'], theme: 'dark' });
    expect(parseOldState(raw, SAMPLES)).toEqual({
      ...goodState,
      options: opts('dishes x2', 'Trash'),
    });
  });

  it('falls back to the default list for anything that is not a list of labels', () => {
    for (const options of ['Dishes', [{ label: 'Dishes' }], ['a', 'A']]) {
      expect(parseOldState(JSON.stringify({ ...good, options }), SAMPLES).options).toEqual(
        defaultState(SAMPLES).options,
      );
    }
    expect(parseOldState(null, SAMPLES)).toEqual(defaultState(SAMPLES));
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
    expect(readState(storage, SAMPLES)).toEqual(state);
  });

  it('reads the old key while the new one is absent', () => {
    expect(OLD_STORAGE_KEY).toBe('wheelofmisfortune:v1');
    expect(readState(withOld(), SAMPLES)).toEqual(fromOld);
  });

  it('never writes or removes the old key', () => {
    const storage = withOld();
    writeState(storage, defaultState(SAMPLES));
    expect(storage.getItem(OLD_STORAGE_KEY)).toBe(old);
    expect(readState(storage, SAMPLES)).toEqual(defaultState(SAMPLES));
  });

  it.each(['', '{no', '[]', '{}'])(
    'does not use the old key when the new one holds %j',
    (value) => {
      const storage = withOld();
      storage.setItem(STORAGE_KEY, value);
      expect(readState(storage, SAMPLES)).toEqual(defaultState(SAMPLES));
    },
  );

  it('uses defaults and reports failure without storage', () => {
    expect(readState(null, SAMPLES)).toEqual(defaultState(SAMPLES));
    expect(writeState(null, defaultState(SAMPLES))).toBe(false);
  });

  it('reads back an accented label typed with a bidi mark inside it', () => {
    const storage = new MemoryStorage();
    const added = parseOptions('Cafe\u200E\u0301, tea', []);
    const options = added.ok ? [...added.options] : [];
    writeState(storage, { ...defaultState(SAMPLES), options });
    expect(readState(storage, SAMPLES)?.options).toEqual(opts('Caf\u00e9', 'tea'));
  });

  it('never throws when storage does', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    storage.failWrites = true;
    expect(readState(storage, SAMPLES)).toBeNull();
    expect(writeState(storage, defaultState(SAMPLES))).toBe(false);
  });

  it.each([STORAGE_KEY, OLD_STORAGE_KEY, RESULTS_KEY])(
    'reads null when reading %s throws',
    (key) => {
      const storage = withOld();
      const read = storage.getItem.bind(storage);
      storage.getItem = (asked) => {
        if (asked === key) throw new DOMException('blocked', 'SecurityError');
        return read(asked);
      };
      expect(readState(storage, SAMPLES)).toBeNull();
    },
  );
});

const results = (length: number, from = 0) =>
  Array.from({ length }, (_, i) => ({ label: `r${String(from + i)}`, atMs: 10_000 - from - i }));
const json = (length: number) =>
  results(length)
    .map(({ label, atMs }) => `{"label":"${label}","atMs":${String(atMs)}}`)
    .join(',');
const stateJson = (length: number) =>
  `{"options":[],"eliminate":false,"history":[${json(length)}]}`;
const state = (length: number) => ({ options: [], eliminate: false, history: results(length) });

/** A storage where every change to one key throws. */
function failing(key: string): MemoryStorage {
  const storage = new MemoryStorage();
  const set = storage.setItem.bind(storage);
  const remove = storage.removeItem.bind(storage);
  const check = (asked: string) => {
    if (asked === key) throw new DOMException('full', 'QuotaExceededError');
  };
  storage.setItem = (asked, value) => {
    check(asked);
    set(asked, value);
  };
  storage.removeItem = (asked) => {
    check(asked);
    remove(asked);
  };
  return storage;
}

describe('the two result keys', () => {
  it('keeps 10 results in the state key alone, and removes the other', () => {
    const storage = new MemoryStorage();
    storage.setItem(RESULTS_KEY, 'left over');
    expect(writeState(storage, state(10))).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBe(stateJson(10));
    expect(storage.getItem(RESULTS_KEY)).toBeNull();
  });

  it.each([11, 100])('writes %i results to the results key, and 10 to the state key', (length) => {
    const storage = new MemoryStorage();
    expect(writeState(storage, state(length))).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBe(stateJson(10));
    expect(storage.getItem(RESULTS_KEY)).toBe(`{"results":[${json(length)}]}`);
    expect(readState(storage, SAMPLES)).toEqual(state(length));
  });

  it('writes no more than 100', () => {
    const storage = new MemoryStorage();
    writeState(storage, state(101));
    expect(storage.getItem(RESULTS_KEY)).toBe(`{"results":[${json(100)}]}`);
  });

  it('writes the results key when the state key fails, and says so', () => {
    const storage = failing(STORAGE_KEY);
    expect(writeState(storage, state(11))).toBe(false);
    expect(storage.getItem(RESULTS_KEY)).toBe(`{"results":[${json(11)}]}`);
  });

  it.each([10, 11])('writes the state key when the results key fails, at %i', (length) => {
    const storage = failing(RESULTS_KEY);
    expect(writeState(storage, state(length))).toBe(false);
    expect(storage.getItem(STORAGE_KEY)).toBe(stateJson(10));
  });

  it('reads the results key as it is while the history is missing or damaged', () => {
    for (const value of [null, '{no', '{}', '{"history":"x"}']) {
      const storage = new MemoryStorage();
      if (value !== null) storage.setItem(STORAGE_KEY, value);
      storage.setItem(RESULTS_KEY, `{"results":[${json(11)}]}`);
      expect(readState(storage, SAMPLES)?.history).toEqual(results(11));
    }
  });

  it('joins with the old key while the new one is absent', () => {
    const storage = new MemoryStorage();
    storage.setItem(OLD_STORAGE_KEY, stateJson(10));
    storage.setItem(RESULTS_KEY, `{"results":[${json(20)}]}`);
    expect(readState(storage, SAMPLES)?.history).toEqual(results(20));
  });
});

describe('dropStaleResults', () => {
  function storageWith(stored: string | null, key = STORAGE_KEY): MemoryStorage {
    const storage = new MemoryStorage();
    if (stored !== null) storage.setItem(key, stored);
    storage.setItem(RESULTS_KEY, `{"results":[${json(20)}]}`);
    return storage;
  }

  it.each([
    ['a cleared history', stateJson(0)],
    ['a history that is not full', stateJson(9)],
    ['10 results it does not have', JSON.stringify({ history: results(10, 50) })],
  ])('removes a key that adds nothing to %s', (_name, stored) => {
    for (const key of [STORAGE_KEY, OLD_STORAGE_KEY]) {
      const storage = storageWith(stored, key);
      dropStaleResults(storage);
      expect(storage.getItem(RESULTS_KEY)).toBeNull();
    }
  });

  it.each([
    ['older results to add', stateJson(10)],
    ['a damaged history', '{"history":[{"label":""}]}'],
    ['a damaged value', '{no'],
    ['no stored state', null],
  ])('keeps the key with %s', (_name, stored) => {
    const storage = storageWith(stored);
    dropStaleResults(storage);
    expect(storage.getItem(RESULTS_KEY)).not.toBeNull();
  });

  it('never throws, and leaves the key when it can not read or remove', () => {
    const unreadable = storageWith(stateJson(0));
    unreadable.failReads = true;
    dropStaleResults(unreadable);
    unreadable.failReads = false;
    expect(unreadable.getItem(RESULTS_KEY)).not.toBeNull();

    const fixed = failing(RESULTS_KEY);
    fixed.getItem = (key) => (key === RESULTS_KEY ? '{}' : stateJson(0));
    expect(() => {
      dropStaleResults(fixed);
    }).not.toThrow();
  });

  it('does nothing without storage or without the key', () => {
    dropStaleResults(null);
    const storage = new MemoryStorage();
    dropStaleResults(storage);
    expect(storage.length).toBe(0);
  });
});
