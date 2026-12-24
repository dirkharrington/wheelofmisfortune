import { describe, expect, it } from 'vitest';
import { LANGUAGES, chooseLanguage, dateLocale, sortLocale } from './language';

const BOTH = ['en', 'es'] as const;

describe('LANGUAGES', () => {
  it('holds only what the app has', () => {
    expect(LANGUAGES).toEqual(['en']);
  });
});

describe('chooseLanguage', () => {
  it.each([
    [['es-MX', 'en-US'], 'es'],
    [['en-GB', 'es'], 'en'],
    [['fr', 'es-MX', 'en'], 'es'],
    [['ES-mx'], 'es'],
    [['es-419'], 'es'],
    [['fr', 'de-AT'], 'en'],
    // Another language whose tag only starts the same.
    [['est', 'fr'], 'en'],
    [[], 'en'],
  ] as const)('takes the first of the browser’s that is offered: %j', (preferred, language) => {
    expect(chooseLanguage('system', preferred, BOTH, 'en')).toBe(language);
  });

  it('takes an explicit choice whatever the browser prefers', () => {
    expect(chooseLanguage('en', ['es-MX'], BOTH, 'en')).toBe('en');
    expect(chooseLanguage('es', ['en-US'], BOTH, 'en')).toBe('es');
  });

  it('never gives a language that is not offered', () => {
    expect(chooseLanguage('system', ['es-MX'], LANGUAGES, 'en')).toBe('en');
  });

  it('goes by the fallback, not by the first one offered', () => {
    expect(chooseLanguage('system', ['fr'], BOTH, 'es')).toBe('es');
  });
});

// The table in ADR 0011.
describe('dateLocale and sortLocale', () => {
  it.each([
    ['es', ['es-MX', 'en-US'], 'es-MX'],
    ['es', ['en-US', 'es-419', 'es-MX'], 'es-419'],
    ['en', ['fr', 'en-GB'], 'en-GB'],
    ['es', ['en-US'], 'es'],
    ['en', ['fr'], 'en'],
    ['en', [], 'en'],
  ])('%s with %j gives %s', (language, preferred, locale) => {
    expect(dateLocale(language, preferred)).toBe(locale);
    // With a language chosen, sorting is the same.
    expect(sortLocale(language, language, preferred)).toBe(locale);
  });

  it('leaves sorting on "system" to the browser', () => {
    expect(sortLocale('system', 'es', ['es-MX'])).toBeUndefined();
  });
});
