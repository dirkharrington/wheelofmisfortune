import { WHEEL_RADIUS } from '../domain/wheel-geometry';

/** Labels stay between these radii: clear of the hub (radius 9) and of the slice border at the rim. */
export const LABEL_INNER_RADIUS = 12;
export const LABEL_OUTER_RADIUS = WHEEL_RADIUS - 3;

/**
 * Character widths in ems, first match wins. The font is the device's own, so these are the widths of a wide bold one;
 * narrower fonts leave a gap instead of running past the rim.
 */
const WIDTHS: readonly (readonly [RegExp, number])[] = [
  [/[\p{M}\p{Cf}]/u, 0],
  [/[ iljI.,:;'!|]/, 0.46],
  [/[mwMW@%\u2026]/, 1.12],
  [/[a-z0-9]/, 0.72],
  [/[ -~]/, 0.86],
  [/[\p{Lu}\p{Ll}]/u, 1],
];
/** Emoji, CJK and everything else. */
const WIDEST = 1.4;

/** Estimated width of a label, in ems. */
export function labelWidth(text: string): number {
  return Array.from(text).reduce(
    (sum, char) => sum + (WIDTHS.find(([pattern]) => pattern.test(char))?.[1] ?? WIDEST),
    0,
  );
}

/** The largest size up to `max` at which a label centred on (x, y) stays between the hub and the rim. */
export function fitFontSize(text: string, x: number, y: number, max: number): number {
  const radius = Math.hypot(x, y);
  // A lone option's label is centred on the wheel and may use its whole width.
  const reach =
    radius === 0
      ? LABEL_OUTER_RADIUS
      : Math.min(LABEL_OUTER_RADIUS - radius, radius - LABEL_INNER_RADIUS);
  const size = Math.min(max, (2 * reach) / labelWidth(text));
  return Math.floor(size * 1000) / 1000;
}
