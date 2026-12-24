import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../testing/fake-platform';
import { DEFAULT_SETTINGS } from '../domain/settings';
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
    expect(readSettings(new MemoryStorage())).toEqual({
      theme: 'system',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
    expect(readSettings(null)).toEqual({
      theme: 'system',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
  });

  it('reads every theme', () => {
    for (const theme of ['system', 'light', 'dark']) {
      expect(readSettings(storageWith(JSON.stringify({ theme })))).toEqual({
        theme,
        spinLength: 'normal',
        sound: false,
        volume: 50,
        confetti: false,
        palette: 'classic',
        language: 'system',
      });
    }
  });

  it('takes the old theme while its own key is absent', () => {
    expect(readSettings(storageWith(null, oldDark))).toEqual({
      theme: 'dark',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
  });

  it.each(['', '{no', '[]', '{}', '{"theme":"neon"}'])(
    'does not fall back to the old theme when its key holds %j',
    (value) => {
      expect(readSettings(storageWith(value, oldDark))).toEqual({
        theme: 'system',
        spinLength: 'normal',
        sound: false,
        volume: 50,
        confetti: false,
        palette: 'classic',
        language: 'system',
      });
    },
  );

  it.each(['{no', 'null', '{"theme":"neon"}'])('defaults when the old key holds %j', (old) => {
    expect(readSettings(storageWith(null, old))).toEqual({
      theme: 'system',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
  });

  it('reads every spin length', () => {
    for (const spinLength of ['none', 'short', 'normal', 'long']) {
      expect(readSettings(storageWith(JSON.stringify({ spinLength })))).toEqual({
        ...DEFAULT_SETTINGS,
        spinLength,
      });
    }
  });

  it.each(['"slow"', '"toString"', '"__proto__"', '2000', 'null', '["short"]'])(
    'keeps the theme when the spin length is %s',
    (value) => {
      expect(readSettings(storageWith(`{"theme":"dark","spinLength":${value}}`))).toEqual({
        ...DEFAULT_SETTINGS,
        theme: 'dark',
        spinLength: 'normal',
        sound: false,
        volume: 50,
        confetti: false,
        palette: 'classic',
        language: 'system',
      });
    },
  );

  it('keeps the spin length when the theme is bad', () => {
    expect(readSettings(storageWith('{"theme":"neon","spinLength":"long"}'))).toEqual({
      ...DEFAULT_SETTINGS,
      spinLength: 'long',
    });
  });

  it('is quiet and plain until told otherwise', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ sound: false, volume: 50, confetti: false });
  });

  it('reads sound, every volume and confetti', () => {
    for (let volume = 10; volume <= 100; volume += 10) {
      const stored = JSON.stringify({ sound: true, volume, confetti: true });
      expect(readSettings(storageWith(stored))).toEqual({
        ...DEFAULT_SETTINGS,
        sound: true,
        volume,
        confetti: true,
      });
    }
  });

  it.each([
    ['sound', ['1', '"true"', 'null']],
    ['volume', ['0', '5', '15', '110', '-10', '"50"', '50.5', '1e999']],
    ['confetti', ['1', '"yes"', '{}']],
  ] as const)('falls back for a bad %s alone', (field, values) => {
    const good = {
      theme: 'dark',
      spinLength: 'long',
      sound: true,
      volume: 30,
      confetti: true,
      palette: 'ocean',
      language: 'system',
    };
    for (const value of values) {
      const stored = JSON.stringify({ ...good, [field]: 'VALUE' }).replace('"VALUE"', value);
      expect(readSettings(storageWith(stored))).toEqual({
        ...good,
        [field]: DEFAULT_SETTINGS[field],
      });
    }
  });

  it('ignores a value over 4096 characters', () => {
    const stored = JSON.stringify({ theme: 'dark', more: 'x'.repeat(4096) });
    expect(readSettings(storageWith(stored))).toEqual({
      theme: 'system',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
  });

  it('never throws', () => {
    const storage = storageWith('{"theme":"dark"}');
    storage.failReads = true;
    expect(readSettings(storage)).toEqual({
      theme: 'system',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
  });
});

describe('the colour theme', () => {
  it.each(['classic', 'ocean', 'forest'] as const)('is read and written: %s', (palette) => {
    const storage = new MemoryStorage();
    expect(writeSetting(storage, { palette })).toBe(true);
    expect(readSettings(storage).palette).toBe(palette);
  });

  it.each(['"neon"', '1', 'null', '["ocean"]'])('falls back alone for %s', (bad) => {
    const storage = new MemoryStorage();
    storage.setItem(SETTINGS_KEY, `{"theme":"dark","palette":${bad}}`);
    expect(readSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' });
  });

  it('keeps the other settings when it is written', () => {
    const storage = new MemoryStorage();
    storage.setItem(SETTINGS_KEY, '{"theme":"dark","later":1}');
    writeSetting(storage, { palette: 'forest' });
    expect(JSON.parse(storage.getItem(SETTINGS_KEY) ?? '')).toEqual({
      theme: 'dark',
      later: 1,
      palette: 'forest',
    });
  });
});

describe('the language', () => {
  it.each(['system', 'en'] as const)('is read and written: %s', (language) => {
    const storage = new MemoryStorage();
    expect(writeSetting(storage, { language })).toBe(true);
    expect(readSettings(storage).language).toBe(language);
  });

  // "es" is what a later version stores.
  it.each(['"es"', '"fr"', '"EN"', '3', 'null', '["en"]'])(
    'reads as "system" when it is %s, and stays stored while another setting changes',
    (stored) => {
      const storage = new MemoryStorage();
      storage.setItem(SETTINGS_KEY, `{"language":${stored},"theme":"dark"}`);
      expect(readSettings(storage)).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' });
      writeSetting(storage, { theme: 'light' });
      expect(storage.getItem(SETTINGS_KEY)).toBe(`{"language":${stored},"theme":"light"}`);
    },
  );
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
