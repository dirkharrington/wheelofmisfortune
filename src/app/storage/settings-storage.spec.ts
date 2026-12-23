import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../testing/fake-platform';
import { OLD_STORAGE_KEY } from './persisted-state';
import { SETTINGS_KEY, readSettings, writeSetting } from './settings-storage';

function storageWith(settings: string | null, old: string | null = null): MemoryStorage {
  const storage = new MemoryStorage();
  if (settings !== null) storage.setItem(SETTINGS_KEY, settings);
  if (old !== null) storage.setItem(OLD_STORAGE_KEY, old);
  return storage;
}

const oldDark = '{"options":["a"],"eliminate":false,"history":[],"theme":"dark"}';

describe('readSettings', () => {
  it('defaults to the system theme', () => {
    expect(SETTINGS_KEY).toBe('wheelofmisfortune:settings:v1');
    expect(readSettings(new MemoryStorage())).toEqual({ theme: 'system' });
    expect(readSettings(null)).toEqual({ theme: 'system' });
  });

  it('reads every theme', () => {
    for (const theme of ['system', 'light', 'dark']) {
      expect(readSettings(storageWith(JSON.stringify({ theme })))).toEqual({ theme });
    }
  });

  it('takes the old theme while its own key is absent', () => {
    expect(readSettings(storageWith(null, oldDark))).toEqual({ theme: 'dark' });
  });

  it.each(['', '{no', '[]', '{}', '{"theme":"neon"}'])(
    'does not fall back to the old theme when its key holds %j',
    (value) => {
      expect(readSettings(storageWith(value, oldDark))).toEqual({ theme: 'system' });
    },
  );

  it.each(['{no', 'null', '{"theme":"neon"}'])('defaults when the old key holds %j', (old) => {
    expect(readSettings(storageWith(null, old))).toEqual({ theme: 'system' });
  });

  it('ignores a value over 4096 characters', () => {
    const stored = JSON.stringify({ theme: 'dark', more: 'x'.repeat(4096) });
    expect(readSettings(storageWith(stored))).toEqual({ theme: 'system' });
  });

  it('never throws', () => {
    const storage = storageWith('{"theme":"dark"}');
    storage.failReads = true;
    expect(readSettings(storage)).toEqual({ theme: 'system' });
  });
});

describe('writeSetting', () => {
  it('writes the setting and nothing else', () => {
    const storage = new MemoryStorage();
    expect(writeSetting(storage, { theme: 'light' })).toBe(true);
    expect(storage.getItem(SETTINGS_KEY)).toBe('{"theme":"light"}');
  });

  it('keeps settings it does not know, and values it cannot use', () => {
    const storage = storageWith('{"theme":"neon","spinLength":"short","later":{"a":1}}');
    writeSetting(storage, {});
    expect(storage.getItem(SETTINGS_KEY)).toBe(
      '{"theme":"neon","spinLength":"short","later":{"a":1}}',
    );
    writeSetting(storage, { theme: 'dark' });
    expect(storage.getItem(SETTINGS_KEY)).toBe(
      '{"theme":"dark","spinLength":"short","later":{"a":1}}',
    );
  });

  it('carries the old theme into the first write of another setting', () => {
    const storage = storageWith(null, oldDark);
    // A setting a later release adds; today's only one is the theme.
    writeSetting(storage, {});
    expect(storage.getItem(SETTINGS_KEY)).toBe('{"theme":"dark"}');
    expect(storage.getItem(OLD_STORAGE_KEY)).toBe(oldDark);
  });

  it('prefers the theme being set over the old one', () => {
    const storage = storageWith(null, oldDark);
    writeSetting(storage, { theme: 'light' });
    expect(storage.getItem(SETTINGS_KEY)).toBe('{"theme":"light"}');
  });

  it('does not take the old theme once its key exists', () => {
    const storage = storageWith('{}', oldDark);
    writeSetting(storage, {});
    expect(storage.getItem(SETTINGS_KEY)).toBe('{}');
  });

  it.each(['{no', '[1]', '"x"', `{"more":"${'x'.repeat(4096)}"}`])(
    'replaces a stored value that is not a usable object (%#)',
    (value) => {
      const storage = storageWith(value, oldDark);
      writeSetting(storage, { theme: 'light' });
      expect(storage.getItem(SETTINGS_KEY)).toBe('{"theme":"light"}');
    },
  );

  it('writes nothing after a failed read, and reports a failed write', () => {
    const storage = storageWith('{"later":true}');
    storage.failReads = true;
    expect(writeSetting(storage, { theme: 'dark' })).toBe(false);
    storage.failReads = false;
    expect(storage.getItem(SETTINGS_KEY)).toBe('{"later":true}');
    storage.failWrites = true;
    expect(writeSetting(storage, { theme: 'dark' })).toBe(false);
    expect(writeSetting(null, { theme: 'dark' })).toBe(false);
  });
});
