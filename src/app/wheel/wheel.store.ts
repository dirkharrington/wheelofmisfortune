import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  type AddResult,
  type EditResult,
  type WheelOption,
  activeOptions,
  parseEdit,
  parseOptions,
  sameOptions,
} from '../domain/options';
import { drawWeighted, randomFraction, shuffled } from '../domain/random';
import { MAX_RESULTS } from '../domain/results';
import { SPIN_LENGTHS_MS } from '../domain/settings';
import { resultTones, spinTones } from '../domain/sound';
import { targetRotation } from '../domain/wheel-geometry';
import { I18n } from '../i18n/i18n';
import { PLATFORM, type Tone } from '../platform/platform';
import { SettingsStore } from '../settings/settings.store';
import { type HistoryEntry, defaultState, readState, writeState } from '../storage/persisted-state';

/** Full turns before the wheel settles (ADR 0003). */
export const EXTRA_TURNS = 5;
/** How far off the slice centre the pointer may land, as a fraction of the slice (ADR 0003). */
const MAX_JITTER = 0.4;

/** The wheel's state and every change to it. Persists after each change (ADR 0004). */
@Injectable({ providedIn: 'root' })
export class WheelStore {
  private readonly platform = inject(PLATFORM);
  private readonly i18n = inject(I18n);
  /** In the language at start. A later change of language never changes the options (ADR 0011). */
  private readonly samples = this.i18n.t().samples;
  private readonly read = readState(this.platform.storage, this.samples);
  private readonly initial = this.read ?? defaultState(this.samples);
  private readonly settings = inject(SettingsStore);
  private cancelSpin: (() => void) | null = null;
  /** The winner already drawn, while the wheel turns. */
  private drawn = '';
  /** Stops whatever sound this store started last. */
  private stopSound: (() => void) | null = null;

  private readonly savingState = signal<'ok' | 'unreadable' | 'failed'>(
    this.read === null ? 'unreadable' : this.platform.storage === null ? 'failed' : 'ok',
  );
  private readonly optionsState = signal<readonly WheelOption[]>(this.initial.options);
  private readonly eliminateState = signal(this.initial.eliminate);
  private readonly historyState = signal<readonly HistoryEntry[]>(this.initial.history);
  private readonly rotationState = signal(0);
  private readonly spinDurationState = signal(0);
  private readonly spinningState = signal(false);
  private readonly resultState = signal<string | null>(null);
  /** The list before the last removal and the list it left behind. In memory only (ADR 0006). */
  private readonly optionsUndo = signal<{
    before: readonly WheelOption[];
    after: readonly WheelOption[];
  } | null>(null);
  private readonly historyUndo = signal<readonly HistoryEntry[] | null>(null);

  /**
   * Whether changes are being kept. 'unreadable' lasts until the page is reloaded, and nothing is written meanwhile;
   * otherwise it says how the last write went (ADR 0006).
   */
  readonly saving = this.savingState.asReadonly();
  /** The whole list, paused options included. */
  readonly options = this.optionsState.asReadonly();
  /** What is on the wheel. */
  readonly active = computed(() => activeOptions(this.optionsState()));
  readonly eliminate = this.eliminateState.asReadonly();
  readonly history = this.historyState.asReadonly();
  readonly rotation = this.rotationState.asReadonly();
  readonly spinDurationMs = this.spinDurationState.asReadonly();
  readonly spinning = this.spinningState.asReadonly();
  readonly result = this.resultState.asReadonly();
  readonly canSpin = computed(() => !this.spinningState() && this.active().length >= 2);
  // Every change to the options makes a new array, so the undo lapses with the next one.
  readonly canUndoOptions = computed(() => this.optionsUndo()?.after === this.optionsState());
  readonly canUndoHistory = computed(() => this.historyUndo() !== null);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.cancelSpin?.();
      this.hush();
    });
    // Turning sound off silences a spin that is running.
    effect(() => {
      if (!this.settings.settings().sound) this.hush();
    });
  }

  /** Adds one option or several (comma-separated). Adds nothing if any part is invalid. */
  add(input: string): AddResult {
    if (this.spinningState()) return { ok: false, error: 'spinning' };
    const result = parseOptions(input, this.optionsState());
    if (result.ok) {
      this.optionsState.update((options) => [...options, ...result.options]);
      this.persist();
    }
    return result;
  }

  /** Changes one option where it is. Saving it unchanged changes nothing, so a pending undo stays. */
  edit(label: string, input: string): EditResult {
    if (this.spinningState()) return { ok: false, error: 'spinning' };
    const options = this.optionsState();
    const current = options.find((option) => option.label === label) ?? {
      label,
      weight: 1,
      paused: false,
    };
    const result = parseEdit(input, current, options);
    if (result.ok && !sameOptions([current], [result.option])) {
      this.optionsState.set(options.map((option) => (option === current ? result.option : option)));
      this.persist();
    }
    return result;
  }

  /** A paused option keeps its place in the list and leaves the wheel. */
  setPaused(label: string, paused: boolean): void {
    if (this.spinningState()) return;
    const options = this.optionsState();
    if (!options.some((option) => option.label === label && option.paused !== paused)) return;
    this.optionsState.set(
      options.map((option) => (option.label === label ? { ...option, paused } : option)),
    );
    this.persist();
  }

  remove(label: string): void {
    if (this.spinningState()) return;
    this.changeUndoably(this.optionsState().filter((option) => option.label !== label));
    this.persist();
  }

  /** Swaps an option with its neighbour. At either end nothing changes. */
  move(label: string, by: -1 | 1): void {
    if (this.spinningState()) return;
    const options = this.optionsState();
    const from = options.findIndex((option) => option.label === label);
    const to = from + by;
    if (from < 0 || to < 0 || to >= options.length) return;
    const next = [...options];
    next.splice(to, 0, ...next.splice(from, 1));
    this.optionsState.set(next);
    this.persist();
  }

  /** By label, in the language chosen or else the browser's, ignoring case, with 2 before 10. Equal labels keep their order. */
  sort(): void {
    const { compare } = new Intl.Collator(this.i18n.sortLocale(), {
      sensitivity: 'accent',
      numeric: true,
    });
    this.reorder([...this.optionsState()].sort((a, b) => compare(a.label, b.label)));
  }

  shuffle(): void {
    if (this.spinningState()) return;
    const options = this.optionsState();
    const order = shuffled(options.length, this.platform.fillRandom);
    this.reorder(order.flatMap((i) => options.slice(i, i + 1)));
  }

  clear(): void {
    if (this.spinningState()) return;
    this.changeUndoably([]);
    this.resultState.set(null);
    this.persist();
  }

  clearHistory(): void {
    if (this.spinningState() || this.historyState().length === 0) return;
    this.historyUndo.set(this.historyState());
    this.historyState.set([]);
    this.persist();
  }

  /**
   * Puts a whole set of options on the wheel, and sets misfortune mode in the same write when one is given. Returns false,
   * changing nothing, while it spins.
   */
  replaceOptions(options: readonly WheelOption[], undoable = false, eliminate?: boolean): boolean {
    if (this.spinningState()) return false;
    if (undoable) this.changeUndoably([...options]);
    else this.optionsState.set([...options]);
    if (eliminate !== undefined) this.eliminateState.set(eliminate);
    this.resultState.set(null);
    this.persist();
    return true;
  }

  /** Puts back the list from before the last removal. False when there is none, or the wheel spins. */
  undoOptions(): boolean {
    const undo = this.optionsUndo();
    if (undo === null || !this.canUndoOptions() || this.spinningState()) return false;
    // A new array, so that no older undo comes back to life.
    this.optionsState.set([...undo.before]);
    this.optionsUndo.set(null);
    this.persist();
    return true;
  }

  /** Puts back the cleared results. False when there are none, or the wheel spins. */
  undoHistory(): boolean {
    const history = this.historyUndo();
    if (history === null || this.spinningState()) return false;
    this.historyState.set(history);
    this.historyUndo.set(null);
    this.persist();
    return true;
  }

  setEliminate(value: boolean): void {
    this.eliminateState.set(value);
    this.persist();
  }

  /**
   * Draws the winner first, then turns the wheel to it (ADR 0003). Returns false when the wheel can't spin
   * (already spinning, or fewer than two options).
   */
  spin(): boolean {
    if (!this.canSpin()) return false;
    const options = this.active();
    const weights = options.map((option) => option.weight);
    const winner = drawWeighted(weights, this.platform.fillRandom);
    const jitter = (randomFraction(this.platform.fillRandom) * 2 - 1) * MAX_JITTER;
    const durationMs = this.platform.prefersReducedMotion()
      ? 0
      : SPIN_LENGTHS_MS[this.settings.settings().spinLength];
    const label = options
      .slice(winner, winner + 1)
      .map((option) => option.label)
      .join('');

    const from = this.rotationState();
    const to = targetRotation(from, winner, weights, jitter, EXTRA_TURNS);
    this.rotationState.set(to);
    this.spinDurationState.set(durationMs);
    this.spinningState.set(true);
    this.resultState.set(null);
    this.drawn = label;
    // Even with no ticks to play, so that the browser lets the result be heard: this is still the click's doing.
    this.play((volume) => spinTones(from, to, weights, durationMs, volume));
    this.cancelSpin = this.platform.setTimer(() => {
      this.finish(label);
    }, durationMs);
    return true;
  }

  /** Ends the running spin at once on the winner already drawn. False when the wheel isn't spinning. */
  skipSpin(): boolean {
    if (!this.spinningState()) return false;
    this.cancelSpin?.();
    this.spinDurationState.set(0);
    this.finish(this.drawn);
    return true;
  }

  private finish(label: string): void {
    this.cancelSpin = null;
    this.spinningState.set(false);
    this.resultState.set(label);
    this.play(resultTones);
    const entry: HistoryEntry = { label, atMs: this.platform.now() };
    this.historyState.update((history) => [entry, ...history].slice(0, MAX_RESULTS));
    this.historyUndo.set(null);
    if (this.eliminateState()) {
      this.optionsState.update((options) => options.filter((option) => option.label !== label));
    }
    this.persist();
  }

  /** In place of anything still sounding, and only with sound on. */
  private play(tones: (volume: number) => readonly Tone[]): void {
    this.hush();
    const { sound, volume } = this.settings.settings();
    if (sound) this.stopSound = this.platform.playTones(tones(volume));
  }

  private hush(): void {
    this.stopSound?.();
    this.stopSound = null;
  }

  /** Undoable. The same order again is no change, so it leaves a pending undo alone. */
  private reorder(next: readonly WheelOption[]): void {
    const options = this.optionsState();
    if (this.spinningState() || next.every((option, i) => option === options[i])) return;
    this.changeUndoably(next);
    this.persist();
  }

  private changeUndoably(options: readonly WheelOption[]): void {
    const before = this.optionsState();
    this.optionsState.set(options);
    this.optionsUndo.set({ before, after: options });
  }

  private persist(): void {
    // After a failed read at start, a write would put the defaults over the list that couldn't be read.
    if (this.read === null) return;
    const written = writeState(this.platform.storage, {
      options: [...this.optionsState()],
      eliminate: this.eliminateState(),
      history: [...this.historyState()],
    });
    this.savingState.set(written ? 'ok' : 'failed');
  }
}
