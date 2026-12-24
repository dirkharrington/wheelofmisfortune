import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PLATFORM } from '../platform/platform';
import { SettingsStore } from '../settings/settings.store';
import { SETTINGS_KEY } from '../storage/settings-storage';
import { FakePlatform, MemoryStorage } from '../testing/fake-platform';
import { EN } from './en';
import { ES } from './es';
import { I18n } from './i18n';
import { MESSAGES } from './messages';

describe('I18n', () => {
  let platform: FakePlatform;

  const create = () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });
    return TestBed.inject(I18n);
  };

  beforeEach(() => {
    platform = new FakePlatform();
  });

  it.each([
    [['en-GB', 'es'], 'en'],
    [['fr', 'es-MX'], 'es'],
    [['fr'], 'en'],
    [[], 'en'],
  ] as const)('follows the browser until a language is chosen: %j', (preferred, language) => {
    platform.preferredLanguages = preferred;
    const i18n = create();
    expect(i18n.language()).toBe(language);
    expect(i18n.t()).toBe(MESSAGES[language]);
  });

  it('starts in the language that was chosen, and changes at once', () => {
    platform.storage?.setItem(SETTINGS_KEY, '{"language":"es"}');
    const i18n = create();
    expect(i18n.t()).toBe(ES);
    TestBed.inject(SettingsStore).set({ language: 'system' });
    expect(i18n.t()).toBe(EN);
  });

  it('gives dates the page’s language, and sorting the browser’s until one is chosen', () => {
    platform.preferredLanguages = ['es-MX', 'en-GB'];
    const i18n = create();
    expect([i18n.dateLocale(), i18n.sortLocale()]).toEqual(['es-MX', undefined]);
    TestBed.inject(SettingsStore).set({ language: 'en' });
    expect([i18n.dateLocale(), i18n.sortLocale()]).toEqual(['en-GB', 'en-GB']);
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
    platform.preferredLanguages = ['es'];
    platform.storage?.setItem(SETTINGS_KEY, '{"language":"en"}');
    const languages = vi.spyOn(platform, 'languages');
    const reads = vi.spyOn(platform.storage as MemoryStorage, 'getItem');
    expect(create().language()).toBe('es');
    expect(languages).toHaveBeenCalledTimes(1);
    expect(reads).not.toHaveBeenCalled();
  });
});
