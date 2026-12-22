import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MAX_INPUT_CODE_UNITS, foldKey, normalizeLabel } from '../domain/options';
import {
  MAX_WHEELS,
  WHEELS_ERROR_MESSAGES,
  type WheelsError,
  checkSave,
} from '../domain/saved-wheel';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { WheelStore } from '../wheel/wheel.store';
import { SavedWheelsStore } from './saved-wheels.store';

interface Status {
  text: string;
  error: boolean;
  /** The error is about what is in the name field. */
  invalid?: boolean;
  /** The text offers Undo, so it goes when the undo does. */
  offersUndo?: boolean;
}

/**
 * True for the second click of a double-click. The first one moves the rows, so the second can land on another wheel or
 * on Undo, and must not act there.
 */
function isRepeatClick(event: MouseEvent): boolean {
  return event.detail > 1;
}

/** The "Saved wheels" panel: name the current wheel, then load or delete the saved ones. */
@Component({
  selector: 'wom-saved-wheels',
  templateUrl: './saved-wheels.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedWheels {
  /** A wheel was loaded; the Spin button, which takes focus next, belongs to the parent. */
  readonly loaded = output();

  protected readonly store = inject(SavedWheelsStore);
  private readonly wheelStore = inject(WheelStore);
  private readonly injector = inject(Injector);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly undoButton = viewChild<ElementRef<HTMLButtonElement>>('undoButton');
  private readonly loadButtons = viewChildren<ElementRef<HTMLButtonElement>>('loadButton');

  protected readonly maxWheels = MAX_WHEELS;
  protected readonly maxLength = MAX_INPUT_CODE_UNITS;
  protected readonly spinning = this.wheelStore.spinning;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  protected readonly foldKey = foldKey;
  protected readonly value = signal('');
  /** The outcome of the last action; cleared as soon as the user types. */
  private readonly outcome = signal<Status | null>(null);

  /** True when the typed name is already saved, so Save reads Replace. */
  protected readonly replacing = computed(() => this.indexOf(normalizeLabel(this.value())) >= 0);

  /** The outcome of the last action, or what Enter would do with the current text. */
  protected readonly status = computed<Status>(() => {
    const outcome = this.outcome();
    if (outcome !== null && (!outcome.offersUndo || this.store.canUndo())) return outcome;
    const value = this.value();
    if (value.trim() === '') return { text: '', error: false };
    const check = checkSave(value, this.wheelStore.options(), this.store.wheels());
    if (!check.ok) {
      return { text: WHEELS_ERROR_MESSAGES[check.error], error: true, invalid: true };
    }
    const text =
      check.replaces === null
        ? `Press Enter to save the wheel as "${check.name}".`
        : `Press Enter to replace the saved wheel "${check.replaces.name}".`;
    return { text, error: false };
  });

  protected onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
    this.outcome.set(null);
  }

  protected onEscape(): void {
    this.value.set('');
    this.outcome.set(null);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const result = this.store.save(this.value(), this.replacing());
    if (!result.ok) {
      this.fail(result.error, true);
      return;
    }
    this.value.set('');
    this.outcome.set(
      result.action === 'replaced'
        ? { text: `Replaced "${result.name}". You can undo this.`, error: false, offersUndo: true }
        : { text: `Saved "${result.name}".`, error: false },
    );
  }

  protected load(name: string, event: MouseEvent): void {
    if (isRepeatClick(event)) {
      // The press took focus back from Spin.
      if (!this.outcome()?.error) this.loaded.emit();
      return;
    }
    this.keepFocus(event);
    const result = this.store.load(name);
    if (!result.ok) {
      this.fail(result.error);
      return;
    }
    const undoable = this.store.canUndo();
    const offer = undoable ? ' You can undo this.' : '';
    this.outcome.set({
      text: `Loaded "${result.name}".${offer}`,
      error: false,
      offersUndo: undoable,
    });
    // Stays here unless the parent can move it on to Spin. The page must not scroll, even if this row has moved.
    this.focusAfterRender(() => this.loadButton(result.name), { preventScroll: true });
    this.loaded.emit();
  }

  protected remove(name: string, event: MouseEvent): void {
    if (isRepeatClick(event)) {
      this.undoButton()?.nativeElement.focus();
      return;
    }
    this.keepFocus(event);
    const result = this.store.remove(name);
    if (!result.ok) {
      this.fail(result.error);
      return;
    }
    this.outcome.set({
      text: `Deleted "${result.name}". You can undo this.`,
      error: false,
      offersUndo: true,
    });
    this.focusAfterRender(() => this.undoButton());
  }

  protected undo(event: MouseEvent): void {
    this.keepFocus(event);
    if (isRepeatClick(event)) return;
    const result = this.store.undo();
    if (result === null) return;
    if (!result.ok) {
      this.fail(result.error);
      return;
    }
    const text =
      result.action === 'load-undone'
        ? 'Your earlier options are back.'
        : `Restored "${result.name}".`;
    this.outcome.set({ text, error: false });
    this.focusAfterRender(() => this.loadButton(result.name));
  }

  private fail(error: WheelsError, invalid = false): void {
    this.outcome.set({ text: WHEELS_ERROR_MESSAGES[error], error: true, invalid });
    // The row that had focus is gone with the wheel.
    if (error === 'missing') this.focusAfterRender(() => this.field());
  }

  /** Safari doesn't focus a clicked button, and focus left on the page body would let Space spin. */
  private keepFocus(event: Event): void {
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
  }

  private indexOf(name: string): number {
    const key = foldKey(name);
    return this.store.wheels().findIndex((wheel) => foldKey(wheel.name) === key);
  }

  private loadButton(name: string): ElementRef<HTMLButtonElement> | undefined {
    return this.loadButtons()[this.indexOf(name)];
  }

  /** Focuses the target once it is rendered, or the name field when there is no such target. */
  private focusAfterRender(
    target: () => ElementRef<HTMLElement> | undefined,
    options?: FocusOptions,
  ): void {
    afterNextRender(
      () => {
        (target() ?? this.field()).nativeElement.focus(options);
      },
      { injector: this.injector },
    );
  }
}
