import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { randomFraction, randomIndex } from '../domain/random';
import { SEGMENT_COLORS } from '../domain/wheel-geometry';
import { PLATFORM } from '../platform/platform';
import { SettingsStore } from '../settings/settings.store';
import { WheelStore } from '../wheel/wheel.store';

export const PIECES = 60;
/** Longer than the last piece takes: its delay and its fall together. */
export const CONFETTI_MS = 3200;

interface Piece {
  left: number;
  delayMs: number;
  durationMs: number;
  drift: string;
  turn: string;
  color: number;
}

/** A shower for each winner, for those who turn it on. Decoration only: hidden from screen readers and the pointer. */
@Component({
  selector: 'wom-confetti',
  templateUrl: './confetti.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'confetti', 'aria-hidden': 'true' },
})
export class Confetti {
  private readonly platform = inject(PLATFORM);
  private readonly settings = inject(SettingsStore);
  private readonly store = inject(WheelStore);
  private readonly fallen = signal<readonly Piece[]>([]);
  private cancel: (() => void) | null = null;

  protected readonly pieces = computed(() =>
    this.settings.settings().confetti ? this.fallen() : [],
  );

  constructor() {
    // Only a new result starts one: the settings are read without being followed.
    effect(() => {
      this.shower(this.store.result() !== null);
    });
    inject(DestroyRef).onDestroy(() => this.cancel?.());
  }

  /** Takes away what is falling, and for a winner starts again, unless motion is to be spared. */
  private shower(won: boolean): void {
    this.cancel?.();
    const wanted = won && !this.platform.prefersReducedMotion();
    this.fallen.set(wanted ? Array.from({ length: PIECES }, () => this.piece()) : []);
    if (!wanted) return;
    this.cancel = this.platform.setTimer(() => {
      this.fallen.set([]);
    }, CONFETTI_MS);
  }

  private piece(): Piece {
    const { fillRandom } = this.platform;
    const fraction = () => randomFraction(fillRandom);
    return {
      left: fraction() * 100,
      delayMs: Math.round(fraction() * 400),
      durationMs: 1800 + Math.round(fraction() * 800),
      drift: `${String(Math.round(fraction() * 160) - 80)}px`,
      turn: `${String(Math.round(fraction() * 720) - 360)}deg`,
      color: randomIndex(SEGMENT_COLORS, fillRandom),
    };
  }
}
