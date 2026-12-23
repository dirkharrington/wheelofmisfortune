import type { WheelOption } from './domain/options';

/** The label, with the weight where it has one, for the lines that say what will be or was stored. */
export function describeOption({ label, weight }: WheelOption): string {
  return weight === 1 ? label : `${label} (weight ${String(weight)})`;
}
