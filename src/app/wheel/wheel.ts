import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { WheelOption } from '../domain/options';
import { fitFontSize } from './label-fit';
import { WHEEL_RADIUS, buildSlices, labelFontSize, type Slice } from '../domain/wheel-geometry';

/** The wheel drawing. Styles live in src/styles.css (ADR 0002). */
@Component({
  selector: 'wom-wheel',
  templateUrl: './wheel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Wheel {
  readonly options = input.required<readonly WheelOption[]>();
  /** Clockwise, in degrees. */
  readonly rotation = input(0);
  /** Transition time for the next rotation change; 0 for none. */
  readonly durationMs = input(0);

  protected readonly radius = WHEEL_RADIUS;
  protected readonly slices = computed(() => {
    return buildSlices(this.options()).map((slice) => {
      const max = labelFontSize(slice.sweepDeg);
      // In high contrast the slices have no colour, so each label starts with its row's number (styles.css).
      const number = `${String(slice.index + 1)}. `;
      return {
        ...slice,
        number,
        fontSize: fitFontSize(slice, max),
        numberedSize: fitFontSize({ ...slice, shortLabel: number + slice.shortLabel }, max),
      };
    });
  });
  protected readonly transform = computed(() => `rotate(${String(this.rotation())}deg)`);
  protected readonly description = computed(() => {
    const options = this.options();
    return options.length === 0
      ? 'Empty wheel'
      : `Wheel with ${String(options.length)} options: ${options.map(({ label, weight }) => (weight === 1 ? label : `${label} \u00d7${String(weight)}`)).join(', ')}`;
  });

  protected labelTransform({ labelRotation, labelX, labelY }: Slice): string {
    // A lone label undoes the wheel's own turn, so it stays level and below the hub.
    return this.options().length === 1
      ? `rotate(${String(-this.rotation())})`
      : `rotate(${String(labelRotation)} ${String(labelX)} ${String(labelY)})`;
  }
}
