import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PLATFORM } from '../platform/platform';
import { SettingsStore } from '../settings/settings.store';
import { SETTINGS_KEY } from '../storage/settings-storage';
import { FakePlatform, MemoryStorage } from '../testing/fake-platform';
import { EN } from './en';
import { I18n } from './i18n';

describe('I18n', () => {
  let platform: FakePlatform;

  const create = () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    return TestBed.inject(I18n);
  };

  beforeEach(() => {
    platform = new FakePlatform();
  });

  it.each([[['en-GB']], [['es-MX', 'es']], [['fr']], [[]]])(
    'is English, the only language there is, with %j',
    (preferred) => {
      platform.preferredLanguages = preferred;
      const i18n = create();
      expect(i18n.language()).toBe('en');
      expect(i18n.t()).toBe(EN);
    },
  );

  it('is English with Spanish stored by a later version, and leaves that stored', () => {
    platform.storage?.setItem(SETTINGS_KEY, '{"language":"es"}');
    const i18n = create();
    expect(i18n.language()).toBe('en');
    expect(platform.storage?.getItem(SETTINGS_KEY)).toBe('{"language":"es"}');
  });

  it('reads the browser’s list once', () => {
    const languages = vi.spyOn(platform, 'languages');
    const i18n = create();
    i18n.t();
    TestBed.inject(SettingsStore).set({ language: 'en' });
    expect(i18n.language()).toBe('en');
    expect(languages).toHaveBeenCalledTimes(1);
  });

  it('reads the browser’s list and not storage inside another site’s frame', () => {
    platform.framed = true;
    const languages = vi.spyOn(platform, 'languages');
    const reads = vi.spyOn(platform.storage as MemoryStorage, 'getItem');
    expect(create().language()).toBe('en');
    expect(languages).toHaveBeenCalledTimes(1);
    expect(reads).not.toHaveBeenCalled();
  });
});
