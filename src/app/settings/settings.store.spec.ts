import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PLATFORM } from '../platform/platform';
import { SETTINGS_KEY, readSettings } from '../storage/settings-storage';
import { FakePlatform, MemoryStorage } from '../testing/fake-platform';
import { SettingsStore } from './settings.store';

describe('SettingsStore', () => {
  let platform: FakePlatform;
  let storage: MemoryStorage;

  function create(): SettingsStore {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    return TestBed.inject(SettingsStore);
  }

  beforeEach(() => {
    platform = new FakePlatform();
    storage = platform.storage as MemoryStorage;
  });

  it('starts from what is stored, without writing', () => {
    expect(create().settings()).toEqual({
      theme: 'system',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
    expect(storage.getItem(SETTINGS_KEY)).toBeNull();
  });

  it('shows and stores a change', () => {
    const store = create();
    store.set({ theme: 'dark' });
    expect(store.settings()).toEqual({
      theme: 'dark',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
    expect(readSettings(storage)).toEqual({
      theme: 'dark',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
  });

  it('shows a change that cannot be stored', () => {
    const store = create();
    storage.failWrites = true;
    store.set({ theme: 'light' });
    expect(store.settings()).toEqual({
      theme: 'light',
      spinLength: 'normal',
      sound: false,
      volume: 50,
      confetti: false,
      palette: 'classic',
      language: 'system',
    });
  });
});
