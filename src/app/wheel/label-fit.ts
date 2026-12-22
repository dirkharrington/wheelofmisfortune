import { WHEEL_RADIUS, type Slice } from '../domain/wheel-geometry';

/** Labels stay between these radii: clear of the hub (radius 9) and of the slice border at the rim. */
export const LABEL_INNER_RADIUS = 12;
export const LABEL_OUTER_RADIUS = WHEEL_RADIUS - 3;

/**
 * Character widths in ems, first match wins. The font is the device's own, so these are the widths of a wide bold one;
 * narrower fonts leave a gap instead of running past the rim.
 */
const WIDTHS: readonly (readonly [RegExp, number])[] = [
  // Drawn over the letter before, or not at all. Spacing vowel signs (Mc) and Hangul fillers do take up room.
  [/(?![\p{Lo}\u{1bca0}-\u{1bca3}])[\p{Mn}\p{Me}\p{Default_Ignorable_Code_Point}]/u, 0],
  [/[ iljI.,:;'!|]/, 0.46],
  [/[mwMW@%\u2026]/, 1.12],
  [/[a-z0-9]/, 0.72],
  [/[ -~]/, 0.86],
  // Two letters in one, such as U+01C4.
  [/[\u01c4-\u01cc\u01f1-\u01f3\u0460-\u047f]/, 1.5],
  // Accented Latin, Greek, Cyrillic, Armenian and Georgian; then every other script with capitals.
  [/(?=[\u00c0-\u024f\u0370-\u058f\u10a0-\u10ff\u1c90-\u1cbf\u1e00-\u1eff])\p{Ll}/u, 1.02],
  [/(?=[\u00c0-\u024f\u0370-\u058f\u10a0-\u10ff\u1c90-\u1cbf\u1e00-\u1eff])\p{Lu}/u, 1.15],
  [/[\p{Lu}\p{Ll}\p{Lt}]/u, 1.5],
  // A whole phrase in one character.
  [/\ufdfd/, 12],
  [/\p{Script=Cuneiform}/u, 4.8],
  // Arabic number signs and ligatures, long dashes, tone marks, and scripts with many wide letters.
  [/[\u0600-\u0604\u070f\ufb50-\ufdff\u2e3a\u2e3b]|\u302e|\u302f/, 2.6],
  [/[\u1380-\u139f\u1670-\u1676\u2d80-\u2ddf\uaa00-\uab2f]/, 2.6],
  [/[\p{Script=Balinese}\p{Script=Javanese}\p{Script=Batak}\p{Script=Sundanese}]/u, 2.6],
  [/[\u{10000}-\u{1cfff}\u{1ee00}-\u{1eeff}]/u, 2.6],
  // Single wide letters and vowel signs in South and Southeast Asian scripts and Ethiopic; symbols.
  [/[\u0b94\u0bf5\u0bf8\u0c0b\u0c60\u0c61\u0c8a\u0ce0\u0d10\u0d5d\u0d78\u0f12\u0fd0]/, 2.6],
  [/[\u103f\u132c\u17d8\u2a0c\u2b33]|\u0bcc|\u0ccb|\u0ddb|\u102a/, 2.6],
  // Vowel signs, then letters, of Devanagari, Bengali, Gurmukhi and Gujarati; Hebrew, Oriya, Thai and Lao letters.
  [/(?=[\u0900-\u0aff])\p{Mc}/u, 0.8],
  [/[\u05d0-\u05ff\u0904-\u0b7f\u0e01-\u0eff]/, 1.25],
  [/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u, 1.1],
];
/** Emoji and everything else. */
const WIDEST = 1.5;

/** Estimated width of a label, in ems. */
export function labelWidth(text: string): number {
  return Array.from(text).reduce(
    (sum, char) => sum + (WIDTHS.find(([pattern]) => pattern.test(char))?.[1] ?? WIDEST),
    0,
  );
}

/** Room for half a level label below the hub, measured at its lower edge, where the wheel is narrower. */
function levelReach(y: number, size: number): number {
  return Math.sqrt(LABEL_OUTER_RADIUS ** 2 - (y + size / 2) ** 2);
}

/** Room for half a label drawn along the radius. */
function radialReach(radius: number): number {
  return Math.min(LABEL_OUTER_RADIUS - radius, radius - LABEL_INNER_RADIUS);
}

/** The largest size up to `max` at which a slice's label stays between the hub and the rim. */
export function fitFontSize(slice: Slice, max: number): number {
  const { shortLabel, labelX, labelY, labelRotation } = slice;
  // Only a lone option's label is level and straight below the hub.
  const lone = labelX === 0 && labelRotation === 0;
  const reach = lone ? levelReach(labelY, max) : radialReach(Math.hypot(labelX, labelY));
  const size = Math.min(max, (2 * reach) / labelWidth(shortLabel));
  return Math.floor(size * 1000) / 1000;
}
