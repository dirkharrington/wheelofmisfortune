import type { WheelOption } from './domain/options';
import type { Messages } from './i18n/messages';

/** The label, with the weight where it has one, for the lines that say what will be or was stored. */
export function describeOption(t: Messages, { label, weight }: WheelOption): string {
  return weight === 1 ? label : t.weighted(label, weight);
}
