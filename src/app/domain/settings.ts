import type { LanguagePreference } from './language';

export type ThemePreference = 'system' | 'light' | 'dark';

/** A colour theme, with a light and a dark form (styles.css). */
export type Palette = 'classic' | 'ocean' | 'forest';

export type SpinLength = 'none' | 'short' | 'normal' | 'long';

/** How long a spin animates (ms). Reduced motion means 0 whatever is chosen. */
export const SPIN_LENGTHS_MS: Readonly<Record<SpinLength, number>> = {
  none: 0,
  short: 2000,
  normal: 4200,
  long: 8000,
};

export interface Settings {
  readonly theme: ThemePreference;
  readonly spinLength: SpinLength;
  /** False is mute; the volume is kept. */
  readonly sound: boolean;
  /** Per cent: 10 to 100 in tens. */
  readonly volume: number;
  readonly confetti: boolean;
  readonly palette: Palette;
  readonly language: LanguagePreference;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  spinLength: 'normal',
  sound: false,
  volume: 50,
  confetti: false,
  palette: 'classic',
  language: 'system',
};
