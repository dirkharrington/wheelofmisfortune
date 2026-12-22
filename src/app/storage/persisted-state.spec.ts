import { describe, expect, it } from 'vitest';
import { MAX_OPTIONS, parseOptions } from '../domain/options';
import { MemoryStorage } from '../testing/fake-platform';
import {
  MAX_HISTORY,
  STORAGE_KEY,
  defaultState,
  parseState,
  readState,
  writeState,
} from './persisted-state';

const good = {
  options: ['Dishes', 'Trash'],
  eliminate: true,
  history: [{ label: 'Dishes', atMs: 1_700_000_000_000 }],
  theme: 'dark',
};

describe('defaultState', () => {
  it('returns a fresh copy each time', () => {
    const a = defaultState();
    a.options.push('mutated');
    expect(defaultState().options).not.toContain('mutated');
    expect(defaultState().options.length).toBeGreaterThanOrEqual(2);
  });
});

describe('parseState', () => {
  it('reads a valid value', () => {
    expect(parseState(JSON.stringify(good))).toEqual(good);
  });

  it('accepts an empty option list and every theme', () => {
    for (const theme of ['system', 'light', 'dark']) {
      expect(parseState(JSON.stringify({ ...good, options: [], theme }))).toEqual({
        ...good,
        options: [],
        theme,
      });
    }
  });

  it('falls back to defaults for missing, unparsable or non-object values', () => {
    expect(parseState(null)).toEqual(defaultState());
    expect(parseState('{not json')).toEqual(defaultState());
    expect(parseState('null')).toEqual(defaultState());
    expect(parseState('[]')).toEqual(defaultState());
    expect(parseState('"text"')).toEqual(defaultState());
  });

  it('replaces only the invalid fields', () => {
    const state = parseState(JSON.stringify({ ...good, eliminate: 'yes', theme: 'neon' }));
    expect(state.options).toEqual(good.options);
    expect(state.history).toEqual(good.history);
    expect(state.eliminate).toBe(false);
    expect(state.theme).toBe('system');
  });

  it('rejects an invalid option list as a whole', () => {
    const defaults = defaultState().options;
    const tooMany = Array.from({ length: MAX_OPTIONS + 1 }, (_, i) => `o${String(i)}`);
    for (const options of [
      'Dishes',
      tooMany,
      ['Dishes', 3],
      ['Dishes', ' padded '],
      ['Dishes', 'a,b'],
      ['Dishes', 'dishes'],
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
    ]) {
      expect(parseState(JSON.stringify({ ...good, history })).history).toEqual([]);
    }
  });

  it('drops unknown keys in history entries', () => {
    const state = parseState(
      JSON.stringify({ ...good, history: [{ label: 'Dishes', atMs: 2, extra: true }] }),
    );
    expect(state.history).toEqual([{ label: 'Dishes', atMs: 2 }]);
  });
});

describe('readState and writeState', () => {
  it('round-trips through storage', () => {
    const storage = new MemoryStorage();
    const state = { ...defaultState(), options: ['A', 'B'], theme: 'light' as const };
    expect(writeState(storage, state)).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBe(JSON.stringify(state));
    expect(readState(storage)).toEqual(state);
  });

  it('uses defaults and reports failure without storage', () => {
    expect(readState(null)).toEqual(defaultState());
    expect(writeState(null, defaultState())).toBe(false);
  });

  it('reads back an accented label typed with a bidi mark inside it', () => {
    const storage = new MemoryStorage();
    const added = parseOptions('Cafe\u200E\u0301, tea', []);
    const options = added.ok ? [...added.labels] : [];
    writeState(storage, { ...defaultState(), options });
    expect(readState(storage).options).toEqual(['Caf\u00e9', 'tea']);
  });

  it('never throws when storage does', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    storage.failWrites = true;
    expect(readState(storage)).toEqual(defaultState());
    expect(writeState(storage, defaultState())).toBe(false);
  });
});
