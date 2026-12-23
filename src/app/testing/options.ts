import type { WheelOption } from '../domain/options';

/** Options as typed: weight 1, not paused. */
export function opts(...labels: readonly string[]): WheelOption[] {
  return labels.map((label) => ({ label, weight: 1, paused: false }));
}

export function labelsOf(options: readonly WheelOption[] | undefined): string[] {
  return (options ?? []).map((option) => option.label);
}
