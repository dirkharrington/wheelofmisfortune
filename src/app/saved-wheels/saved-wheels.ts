import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MAX_INPUT_CODE_UNITS, foldKey, normalizeLabel } from '../domain/options';
import {
  MAX_WHEELS,
  type SavedWheel,
  WHEELS_ERROR_MESSAGES,
  type WheelsError,
  checkSave,
} from '../domain/saved-wheel';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { ignoreRepeatClick, isRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';
import { SavedWheelsStore } from './saved-wheels.store';

interface Status {
  text: string;
  error: boolean;
  /** The error is about what is in the name field. */
  invalid?: boolean;
  /** The text offers Undo, so it goes when the undo does. */
  offersUndo?: boolean;
  /** The last action loaded a wheel. */
  load?: boolean;
}

/** The "Saved wheels" panel: name the current wheel, then load, rename, move or delete the saved ones. */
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
  private readonly editButtons = viewChildren<ElementRef<HTMLButtonElement>>('editButton');
  private readonly renameField = viewChild<ElementRef<HTMLInputElement>>('renameField');
  private readonly upButton = viewChild<ElementRef<HTMLButtonElement>>('upButton');
  private readonly downButton = viewChild<ElementRef<HTMLButtonElement>>('downButton');

  protected readonly maxWheels = MAX_WHEELS;
  protected readonly maxLength = MAX_INPUT_CODE_UNITS;
  protected readonly spinning = this.wheelStore.spinning;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  protected readonly ignoreRepeatClick = ignoreRepeatClick;
  protected readonly foldKey = foldKey;
  protected readonly value = signal('');
  /** The outcome of the last action; cleared as soon as the user types. */
  private readonly outcome = signal<Status | null>(null);

  /**
   * The key of the wheel whose row is open for renaming and moving; '', which no wheel has, when none is. It closes
   * when the wheel leaves the list.
   */
  protected readonly editing = linkedSignal<readonly SavedWheel[], string>({
    source: this.store.wheels,
    computation: (wheels, previous) => {
      const key = previous?.value ?? '';
      return wheels.some((wheel) => foldKey(wheel.name) === key) ? key : '';
    },
  });
  protected readonly draft = signal('');
  /** Why the last rename was refused; cleared as soon as the user types, or the list it was said about changes. */
  private readonly refusal = signal<{ text: string; of: readonly SavedWheel[] } | null>(null);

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
    this.empty();
    this.outcome.set(null);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const result = this.store.save(this.value(), this.replacing());
    if (!result.ok) {
      this.fail(result.error, true);
      return;
    }
    this.empty();
    this.outcome.set(
      result.action === 'replaced'
        ? { text: `Replaced "${result.name}". You can undo this.`, error: false, offersUndo: true }
        : { text: `Saved "${result.name}".`, error: false },
    );
  }

  protected load(name: string, event: MouseEvent): void {
    if (isRepeatClick(event)) {
      // The press took focus back from Spin. Only after a load: a double-click on a Move button can land here too.
      if (this.outcome()?.load) this.loaded.emit();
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
      load: true,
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

  protected edit(wheel: SavedWheel, event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    this.editing.set(foldKey(wheel.name));
    this.draft.set(wheel.name);
    this.refusal.set(null);
    afterNextRender(
      () => {
        const field = this.renameField()?.nativeElement;
        field?.focus();
        field?.select();
      },
      { injector: this.injector },
    );
  }

  protected onRenameInput(event: Event): void {
    this.draft.set((event.target as HTMLInputElement).value);
    this.refusal.set(null);
  }

  /** What Enter would do with the text in the rename field, or why the last try was refused. */
  protected renameStatus(wheel: SavedWheel): { text: string; error: boolean } {
    const refusal = this.refusal();
    const wheels = this.store.wheels();
    if (refusal?.of === wheels) return { text: refusal.text, error: true };
    const others = wheels.filter((other) => other !== wheel);
    const check = checkSave(this.draft(), wheel.options, others);
    if (!check.ok) return { text: WHEELS_ERROR_MESSAGES[check.error], error: true };
    if (check.replaces !== null) return { text: WHEELS_ERROR_MESSAGES.exists, error: true };
    const text =
      check.name === wheel.name
        ? 'Enter saves, Esc cancels.'
        : `Press Enter to rename it to "${check.name}".`;
    return { text, error: false };
  }

  protected rename(event: Event, name: string): void {
    event.preventDefault();
    const result = this.store.rename(name, this.draft());
    if (!result.ok) {
      // A wheel that is gone takes its row with it, so the panel says so.
      if (result.error === 'missing') this.fail(result.error);
      else this.refusal.set({ text: WHEELS_ERROR_MESSAGES[result.error], of: this.store.wheels() });
      return;
    }
    if (result.name !== name) {
      this.outcome.set({ text: `Renamed "${name}" to "${result.name}".`, error: false });
    }
    this.close(result.name);
  }

  protected cancel(event: Event, name: string): void {
    event.preventDefault();
    if (event instanceof MouseEvent && isRepeatClick(event)) return;
    this.close(name);
  }

  /**
   * Takes every click, a double-click's second one too, as the options' Move buttons do. Focus follows the button to
   * the row's new place; at the end of the list it goes to the other one.
   */
  protected move(name: string, by: -1 | 1): void {
    const result = this.store.move(name, by);
    if (!result.ok) {
      this.fail(result.error);
      return;
    }
    const position = this.indexOf(result.name) + 1;
    const of = this.store.wheels().length;
    this.outcome.set({
      text: `Moved "${result.name}" to position ${String(position)} of ${String(of)}.`,
      error: false,
    });
    this.focusAfterRender(() => {
      const [same, other] =
        by < 0 ? [this.upButton(), this.downButton()] : [this.downButton(), this.upButton()];
      return same?.nativeElement.disabled ? other : same;
    });
  }

  private close(name: string): void {
    this.editing.set('');
    this.focusAfterRender(() => this.labelled(this.editButtons(), `Edit saved wheel ${name}`));
  }

  /** Emptied directly as well: typing and submitting within one frame leaves the binding unchanged. */
  private empty(): void {
    this.value.set('');
    this.field().nativeElement.value = '';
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
    return this.labelled(this.loadButtons(), `Load ${name}`);
  }

  /** By label, not by place: the row being edited has no such button. */
  private labelled(
    buttons: readonly ElementRef<HTMLButtonElement>[],
    label: string,
  ): ElementRef<HTMLButtonElement> | undefined {
    return buttons.find((button) => button.nativeElement.getAttribute('aria-label') === label);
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
