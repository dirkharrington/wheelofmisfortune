import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { type AddResult, parseOptions } from '../domain/options';
import { randomFraction, randomIndex } from '../domain/random';
import { targetRotation } from '../domain/wheel-geometry';
import { PLATFORM } from '../platform/platform';
import {
  type HistoryEntry,
  MAX_HISTORY,
  type ThemePreference,
  readState,
  writeState,
} from '../storage/persisted-state';

/** How long a spin animates (ms). Matches the CSS easing curve in styles.css. */
export const SPIN_MS = 4200;
/** Full turns before the wheel settles (ADR 0003). */
export const EXTRA_TURNS = 5;
/** How far off the slice centre the pointer may land, as a fraction of the slice (ADR 0003). */
const MAX_JITTER = 0.4;

/** The wheel's state and every change to it. Persists after each change (ADR 0004). */
@Injectable({ providedIn: 'root' })
export class WheelStore {
  private readonly platform = inject(PLATFORM);
  private readonly initial = readState(this.platform.storage);
  private cancelSpin: (() => void) | null = null;

  private readonly optionsState = signal<readonly string[]>(this.initial.options);
  private readonly eliminateState = signal(this.initial.eliminate);
  private readonly historyState = signal<readonly HistoryEntry[]>(this.initial.history);
  private readonly themeState = signal<ThemePreference>(this.initial.theme);
  private readonly rotationState = signal(0);
  private readonly spinDurationState = signal(0);
  private readonly spinningState = signal(false);
  private readonly resultState = signal<string | null>(null);

  readonly options = this.optionsState.asReadonly();
  readonly eliminate = this.eliminateState.asReadonly();
  readonly history = this.historyState.asReadonly();
  readonly theme = this.themeState.asReadonly();
  readonly rotation = this.rotationState.asReadonly();
  readonly spinDurationMs = this.spinDurationState.asReadonly();
  readonly spinning = this.spinningState.asReadonly();
  readonly result = this.resultState.asReadonly();
  readonly canSpin = computed(() => !this.spinningState() && this.optionsState().length >= 2);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.cancelSpin?.();
    });
  }

  /** Adds one option or several (comma-separated). Adds nothing if any part is invalid. */
  add(input: string): AddResult {
    if (this.spinningState()) return { ok: false, error: 'spinning' };
    const result = parseOptions(input, this.optionsState());
    if (result.ok) {
      this.optionsState.update((options) => [...options, ...result.labels]);
      this.persist();
    }
    return result;
  }

  remove(label: string): void {
    if (this.spinningState()) return;
    this.optionsState.update((options) => options.filter((option) => option !== label));
    this.persist();
  }

  clear(): void {
    if (this.spinningState()) return;
    this.optionsState.set([]);
    this.resultState.set(null);
    this.persist();
  }

  clearHistory(): void {
    this.historyState.set([]);
    this.persist();
  }

  /** Puts a whole set of options on the wheel. Returns false, changing nothing, while it spins. */
  replaceOptions(options: readonly string[]): boolean {
    if (this.spinningState()) return false;
    this.optionsState.set([...options]);
    this.resultState.set(null);
    this.persist();
    return true;
  }

  setEliminate(value: boolean): void {
    this.eliminateState.set(value);
    this.persist();
  }

  setTheme(theme: ThemePreference): void {
    this.themeState.set(theme);
    this.persist();
  }

  /**
   * Draws the winner first, then turns the wheel to it (ADR 0003). Returns false when the wheel can't spin
   * (already spinning, or fewer than two options).
   */
  spin(): boolean {
    if (!this.canSpin()) return false;
    const options = this.optionsState();
    const winner = randomIndex(options.length, this.platform.fillRandom);
    const jitter = (randomFraction(this.platform.fillRandom) * 2 - 1) * MAX_JITTER;
    const durationMs = this.platform.prefersReducedMotion() ? 0 : SPIN_MS;
    const label = options.slice(winner, winner + 1).join('');

    this.rotationState.set(
      targetRotation(this.rotationState(), winner, options.length, jitter, EXTRA_TURNS),
    );
    this.spinDurationState.set(durationMs);
    this.spinningState.set(true);
    this.resultState.set(null);
    this.cancelSpin = this.platform.setTimer(() => {
      this.finish(label);
    }, durationMs);
    return true;
  }

  private finish(label: string): void {
    this.cancelSpin = null;
    this.spinningState.set(false);
    this.resultState.set(label);
    const entry: HistoryEntry = { label, atMs: this.platform.now() };
    this.historyState.update((history) => [entry, ...history].slice(0, MAX_HISTORY));
    if (this.eliminateState()) {
      this.optionsState.update((options) => options.filter((option) => option !== label));
    }
    this.persist();
  }

  private persist(): void {
    writeState(this.platform.storage, {
      options: [...this.optionsState()],
      eliminate: this.eliminateState(),
      history: [...this.historyState()],
      theme: this.themeState(),
    });
  }
}
