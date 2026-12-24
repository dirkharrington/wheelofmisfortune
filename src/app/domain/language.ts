/** Only what the app has: a language is never offered before its texts are there (ADR 0011 point 12). */
export const LANGUAGES = ['en', 'es'] as const;

export type Language = (typeof LANGUAGES)[number];
export type LanguagePreference = 'system' | Language;

/** 'es' for 'es-MX' and 'ES-mx'. */
function mainPart(tag: string): string {
  return tag.toLowerCase().replace(/-.*/, '');
}

/** The one chosen; on 'system' the first of the browser's that is offered, by its main part, or else the fallback. */
export function chooseLanguage<L extends string>(
  preference: 'system' | L,
  preferred: readonly string[],
  offered: readonly L[],
  fallback: L,
): L {
  if (preference !== 'system') return preference;
  for (const tag of preferred) {
    const match = offered.find((language) => language === mainPart(tag));
    if (match !== undefined) return match;
  }
  return fallback;
}

/** For dates, which belong to the page's words: the browser's own form of the page's language, or else the plain one. */
export function dateLocale(language: string, preferred: readonly string[]): string {
  return preferred.find((tag) => mainPart(tag) === language) ?? language;
}

/**
 * For sorting, which is of the person's words. On 'system' undefined, the browser's default; with a language chosen, the
 * same as for dates.
 */
export function sortLocale(
  preference: string,
  language: string,
  preferred: readonly string[],
): string | undefined {
  return preference === 'system' ? undefined : dateLocale(language, preferred);
}
