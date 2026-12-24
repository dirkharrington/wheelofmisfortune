import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../testing/fake-platform';
import { retireOldKeys } from './old-keys';
import { OLD_STORAGE_KEY, STORAGE_KEY, defaultState, serializeState } from './persisted-state';
import { SETTINGS_KEY } from './settings-storage';
import { OLD_WHEELS_KEY, WHEELS_KEY } from './wheels-storage';
import { LANGUAGES } from '../domain/language';
import { isValidLabel } from '../domain/options';
import { EN } from '../i18n/en';
import { MESSAGES } from '../i18n/messages';

const SAMPLES = EN.samples;
/**
 * Every sample ever released, or about to be, in every language. Lines are only ever added: a list that such samples
 * replaced may still be waiting under the old key (ADR 0011 point 16).
 */
const RELEASED = [
  'Do the dishes',
  'Take out the trash',
  'Fold the laundry',
  'Walk the dog',
  'Clean the bathroom',
  'Buy the snacks',
  // 8.2, one release before they are shown.
  'Lavar los platos',
  'Sacar la basura',
  'Doblar la ropa',
  'Pasear al perro',
  'Limpiar el ba\u00f1o',
  'Comprar los snacks',
];
const oldState = (options: unknown, theme: unknown = 'dark') =>
  JSON.stringify({ options, eliminate: true, history: [{ label: 'a', atMs: 5 }], theme });
const newState = (...labels: string[]) =>
  JSON.stringify({ options: labels.map((label) => ({ label })), eliminate: false, history: [] });
const wheel = (name: string) => ({ name, options: [{ label: 'x' }] });
const list = (...wheels: unknown[]) => JSON.stringify({ wheels });
const eleven = Array.from({ length: 11 }, (_, i) => wheel(`w${String(i)}`));
const THEME = '{"theme":"dark"}';

describe('retireOldKeys', () => {
  let storage: MemoryStorage;

  const put = (items: Record<string, string>) => {
    for (const [key, value] of Object.entries(items)) storage.setItem(key, value);
  };
  const all = () =>
    Object.fromEntries(
      Array.from({ length: storage.length }, (_, i) => {
        const key = storage.key(i) ?? '';
        return [key, storage.getItem(key)];
      }),
    );
  const has = (key: string) => storage.getItem(key) !== null;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it('does nothing without storage, and writes nothing without an old key', () => {
    expect(() => {
      retireOldKeys(null);
    }).not.toThrow();
    put({ [STORAGE_KEY]: 'damaged' });
    const write = vi.spyOn(storage, 'setItem');
    const remove = vi.spyOn(storage, 'removeItem');
    retireOldKeys(storage);
    expect(write).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('writes the new keys on the first start and deletes the old ones on the next', () => {
    const old = {
      [OLD_STORAGE_KEY]: oldState(['a', 'dishes x2']),
      [OLD_WHEELS_KEY]: list(wheel('Chores')),
    };
    put(old);
    retireOldKeys(storage);
    const written = {
      [STORAGE_KEY]:
        '{"options":[{"label":"a"},{"label":"dishes x2"}],"eliminate":true,' +
        '"history":[{"label":"a","atMs":5}]}',
      [SETTINGS_KEY]: THEME,
      [WHEELS_KEY]: list(wheel('Chores')),
    };
    expect(all()).toEqual({ ...old, ...written });
    retireOldKeys(storage);
    expect(all()).toEqual(written);
  });

  it('deletes nothing in a start that wrote a new key, even one for the other old key', () => {
    put({
      [OLD_STORAGE_KEY]: oldState(['a']),
      [STORAGE_KEY]: newState('a'),
      [SETTINGS_KEY]: THEME,
      [OLD_WHEELS_KEY]: list(wheel('Chores')),
    });
    retireOldKeys(storage);
    expect(has(OLD_STORAGE_KEY)).toBe(true);
    expect(has(OLD_WHEELS_KEY)).toBe(true);
  });

  it.each([OLD_STORAGE_KEY, OLD_WHEELS_KEY, STORAGE_KEY, SETTINGS_KEY, WHEELS_KEY])(
    'changes nothing when reading %s throws',
    (failing) => {
      put({ [OLD_STORAGE_KEY]: oldState(['a']), [OLD_WHEELS_KEY]: list(wheel('Chores')) });
      const before = all();
      const read = storage.getItem.bind(storage);
      const spy = vi.spyOn(storage, 'getItem').mockImplementation((key) => {
        if (key === failing) throw new DOMException('blocked', 'SecurityError');
        return read(key);
      });
      const write = vi.spyOn(storage, 'setItem');
      const remove = vi.spyOn(storage, 'removeItem');
      retireOldKeys(storage);
      expect(write).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
      spy.mockRestore();
      expect(all()).toEqual(before);
    },
  );

  it('leaves everything when storage is full', () => {
    put({ [OLD_STORAGE_KEY]: oldState(['a']), [OLD_WHEELS_KEY]: list(wheel('Chores')) });
    const before = all();
    storage.failWrites = true;
    retireOldKeys(storage);
    retireOldKeys(storage);
    expect(all()).toEqual(before);
  });

  it('keeps the old key while one of its new keys can not be written', () => {
    put({ [OLD_STORAGE_KEY]: oldState(['a']) });
    const write = storage.setItem.bind(storage);
    vi.spyOn(storage, 'setItem').mockImplementation((key, value) => {
      if (key === SETTINGS_KEY) throw new DOMException('full', 'QuotaExceededError');
      write(key, value);
    });
    retireOldKeys(storage);
    retireOldKeys(storage);
    expect(has(STORAGE_KEY)).toBe(true);
    expect(has(OLD_STORAGE_KEY)).toBe(true);
  });

  it('takes out a key that does not read back, and keeps the old one', () => {
    put({ [OLD_WHEELS_KEY]: list(wheel('Chores'), wheel('Dinner')) });
    const before = all();
    const write = storage.setItem.bind(storage);
    vi.spyOn(storage, 'setItem').mockImplementation((key) => {
      write(key, list(wheel('Chores')));
    });
    retireOldKeys(storage);
    retireOldKeys(storage);
    expect(all()).toEqual(before);
  });

  it('keeps the other old key when a removal throws', () => {
    put({ [OLD_STORAGE_KEY]: oldState(['a']), [OLD_WHEELS_KEY]: list() });
    retireOldKeys(storage);
    vi.spyOn(storage, 'removeItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(() => {
      retireOldKeys(storage);
    }).not.toThrow();
    expect(has(OLD_STORAGE_KEY)).toBe(true);
    expect(has(OLD_WHEELS_KEY)).toBe(true);
  });

  describe('the old wheel', () => {
    /** An old list and a current one, both already moved, then one start. */
    const kept = (old: unknown, state: string, settings = THEME) => {
      put({ [OLD_STORAGE_KEY]: oldState(old), [STORAGE_KEY]: state, [SETTINGS_KEY]: settings });
      retireOldKeys(storage);
      return has(OLD_STORAGE_KEY);
    };

    it.each([
      ['not JSON', 'oops'],
      ['not an object', '[]'],
      ['without options', '{}'],
      ['with a bad option', '{"options":[{"label":""}]}'],
    ])('is kept while the new list is %s', (_case, state) => {
      expect(kept(['a'], state)).toBe(true);
    });

    it.each([
      ['not JSON', 'oops'],
      ['not an object', '"dark"'],
      ['over 4,096 characters', JSON.stringify({ theme: 'dark', more: 'x'.repeat(4096) })],
    ])('is kept while the settings are %s', (_case, settings) => {
      expect(kept(['a'], newState('a'), settings)).toBe(true);
    });

    it('goes when an empty list was stored', () => {
      expect(kept(['a'], newState())).toBe(false);
    });

    it('is kept after the change that follows a damaged new list', () => {
      put({ [OLD_STORAGE_KEY]: oldState(['mine']), [STORAGE_KEY]: 'oops', [SETTINGS_KEY]: THEME });
      retireOldKeys(storage);
      // The app showed the samples, and the next change stored them.
      put({ [STORAGE_KEY]: serializeState(defaultState(EN.samples)) });
      retireOldKeys(storage);
      expect(has(OLD_STORAGE_KEY)).toBe(true);
    });

    it.each(RELEASED)('is kept while the new list has "%s" and the old one lacks it', (sample) => {
      expect(kept(['a'], newState('a', sample))).toBe(true);
    });

    it('is kept beside every sample of every language', () => {
      for (const language of LANGUAGES) {
        for (const sample of MESSAGES[language].samples) {
          // Above, each of those is put beside an old list.
          expect(RELEASED).toContain(sample);
        }
      }
    });

    it('is kept beside the Spanish samples a later version stored over it', () => {
      const spanish = RELEASED.slice(6);
      // Compared exactly, so each must be spelled as the app would store it.
      expect(spanish.filter((sample) => !isValidLabel(sample))).toEqual([]);
      expect(kept(['mine'], serializeState(defaultState(spanish)))).toBe(true);
    });

    it.each([
      ['a label the new list lacks', [...SAMPLES, 'mine']],
      ['a label that differs in case', [...SAMPLES.slice(1), 'do the dishes']],
    ])('is kept, with a sample in the new list, when it has %s', (_case, old) => {
      expect(kept(old, newState(...SAMPLES))).toBe(true);
    });

    it('is kept when it is empty and the new list holds samples', () => {
      expect(kept([], newState(...SAMPLES))).toBe(true);
    });

    it('goes when the new list has every label it has, whatever their weights and order', () => {
      const state = JSON.stringify({
        options: [{ label: 'mine' }, { label: 'Walk the dog', weight: 3, paused: true }],
      });
      expect(kept(['Walk the dog', 'mine'], state)).toBe(false);
    });

    it('goes when the new list holds no sample at all', () => {
      expect(kept(['mine'], newState('other', 'walk the dog'))).toBe(false);
    });

    it.each([
      ['has too many options', Array.from({ length: 25 }, (_, i) => String(i))],
      ['has no list', 'oops'],
    ])('goes once the new keys are usable when it %s', (_case, old) => {
      expect(kept(old, newState('Walk the dog'))).toBe(false);
    });

    it('never stores the defaults when it is damaged, and still moves its theme', () => {
      put({ [OLD_STORAGE_KEY]: oldState([1, 2]) });
      retireOldKeys(storage);
      retireOldKeys(storage);
      expect(all()).toEqual({ [OLD_STORAGE_KEY]: oldState([1, 2]), [SETTINGS_KEY]: THEME });
    });

    it.each(['oops', oldState(null, 'neon')])('writes nothing from %j', (old) => {
      put({ [OLD_STORAGE_KEY]: old });
      retireOldKeys(storage);
      expect(all()).toEqual({ [OLD_STORAGE_KEY]: old });
    });

    it('is kept while its theme can not be read from it', () => {
      put({ [OLD_STORAGE_KEY]: oldState(['a'], 'neon') });
      retireOldKeys(storage);
      retireOldKeys(storage);
      expect(has(STORAGE_KEY)).toBe(true);
      expect(has(OLD_STORAGE_KEY)).toBe(true);
    });
  });

  describe('the old saved wheels', () => {
    it.each([
      ['not JSON', 'oops'],
      ['not a list', '{}'],
      ['with a damaged wheel', list(wheel('a'), { name: 'b' })],
      ['with a repeated name', list(wheel('a'), wheel('A'))],
      ['with an eleventh wheel', list(...eleven)],
    ])('are not copied, and are kept, when they are %s', (_case, old) => {
      put({ [OLD_WHEELS_KEY]: old });
      retireOldKeys(storage);
      expect(all()).toEqual({ [OLD_WHEELS_KEY]: old });
    });

    it.each([
      ['not JSON', 'oops'],
      ['with a damaged wheel', list({ name: 'b' })],
      ['with a repeated name', list(wheel('a'), wheel('A'))],
      ['with an eleventh wheel', list(...eleven)],
    ])('are kept while the new ones are %s', (_case, wheels) => {
      put({ [OLD_WHEELS_KEY]: list(wheel('Chores')), [WHEELS_KEY]: wheels });
      retireOldKeys(storage);
      expect(has(OLD_WHEELS_KEY)).toBe(true);
    });

    it('go once the new ones are usable, even when they were damaged themselves', () => {
      put({ [OLD_WHEELS_KEY]: 'oops', [WHEELS_KEY]: list() });
      retireOldKeys(storage);
      expect(all()).toEqual({ [WHEELS_KEY]: list() });
    });

    it('are judged apart from the old wheel', () => {
      put({
        [OLD_STORAGE_KEY]: oldState(['mine']),
        [STORAGE_KEY]: newState(...SAMPLES),
        [SETTINGS_KEY]: THEME,
        [OLD_WHEELS_KEY]: list(),
        [WHEELS_KEY]: list(),
      });
      retireOldKeys(storage);
      expect(has(OLD_STORAGE_KEY)).toBe(true);
      expect(has(OLD_WHEELS_KEY)).toBe(false);
    });
  });
});
