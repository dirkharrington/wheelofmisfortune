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
import { describeOption } from '../describe-option';
import {
  ADD_ERROR_MESSAGES,
  MAX_INPUT_CODE_UNITS,
  type WheelOption,
  formatOption,
  parseEdit,
  sameOptions,
} from '../domain/options';
import { buildSlices } from '../domain/wheel-geometry';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { dropRepeatClick, ignoreRepeatClick, isRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';

interface Row {
  label: string;
  weight: number;
  paused: boolean;
  /** Removed while it was being edited. */
  gone: boolean;
  /** Null without a slice: the option is paused, or gone while it was being edited. */
  colorIndex: number | null;
}

/** The options on the wheel: change one in place, remove one or all, and undo a removal. */
@Component({
  selector: 'wom-option-list',
  templateUrl: './option-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'option-panel' },
})
export class OptionList {
  /** Nothing here can take focus, so the option bar, which belongs to the parent, should. */
  readonly needsFocus = output();

  protected readonly store = inject(WheelStore);
  private readonly injector = inject(Injector);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly undoButton = viewChild<ElementRef<HTMLButtonElement>>('undoButton');
  private readonly clearButton = viewChild<ElementRef<HTMLButtonElement>>('clearButton');
  private readonly editButtons = viewChildren<ElementRef<HTMLButtonElement>>('editButton');
  private readonly removeButtons = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');

  protected readonly maxLength = MAX_INPUT_CODE_UNITS;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  protected readonly ignoreRepeatClick = ignoreRepeatClick;
  /** The label of the option being edited; '', which no option has, when none is. */
  protected readonly editing = signal('');
  protected readonly draft = signal('');
  /** Why the last save was refused; cleared as soon as the user types. */
  private readonly refusal = signal<string | null>(null);
  /** What was last done, shown while the list it describes is still the current one. */
  private readonly outcome = signal<{ text: string; of: readonly WheelOption[] } | null>(null);

  protected readonly status = computed(() => {
    const outcome = this.outcome();
    return outcome?.of === this.store.options() ? outcome.text : '';
  });

  /**
   * The list. An option that goes while it is being edited (misfortune mode, a loaded wheel) keeps a row at the end,
   * so that what was typed isn't lost.
   */
  protected readonly rows = computed<Row[]>(() => {
    const colors = new Map(
      buildSlices(this.store.active()).map((slice) => [slice.label, slice.colorIndex]),
    );
    const rows: Row[] = this.store.options().map(({ label, weight, paused }) => ({
      label,
      weight,
      paused,
      gone: false,
      colorIndex: colors.get(label) ?? null,
    }));
    const editing = this.editing();
    if (editing !== '' && !rows.some((row) => row.label === editing)) {
      rows.push({ label: editing, weight: 1, paused: false, gone: true, colorIndex: null });
    }
    return rows;
  });

  /** What Enter would do with the text in the edit field, or why the last try was refused. */
  protected readonly editStatus = computed(() => {
    const refusal = this.refusal();
    if (refusal !== null) return { text: refusal, error: true };
    const current = this.option(this.editing());
    const result = parseEdit(this.draft(), current, this.store.options());
    if (!result.ok) return { text: ADD_ERROR_MESSAGES[result.error], error: true };
    const text = sameOptions([current], [result.option])
      ? 'Enter saves, Esc cancels.'
      : `Press Enter to save ${describeOption(result.option)}.`;
    return { text, error: false };
  });

  protected edit(label: string, event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    this.editing.set(label);
    this.draft.set(formatOption(this.option(label)));
    this.refusal.set(null);
    afterNextRender(
      () => {
        const field = this.field()?.nativeElement;
        field?.focus();
        field?.select();
      },
      { injector: this.injector },
    );
  }

  protected onInput(event: Event): void {
    this.draft.set((event.target as HTMLInputElement).value);
    this.refusal.set(null);
  }

  protected save(event: Event, label: string): void {
    event.preventDefault();
    const before = this.store.options();
    const result = this.store.edit(label, this.draft());
    if (!result.ok) {
      this.refusal.set(ADD_ERROR_MESSAGES[result.error]);
      return;
    }
    const options = this.store.options();
    if (options !== before) {
      const { label: saved, weight } = result.option;
      const suffix = weight === 1 ? '' : ` (weight ${String(weight)})`;
      this.outcome.set({ text: `Saved "${saved}"${suffix}.`, of: options });
    }
    this.close(result.option.label);
  }

  /** Takes effect at once, apart from the edit, so what was typed stays in the field. */
  protected togglePause(row: Row, event: MouseEvent): void {
    // Safari doesn't focus a clicked button, and focus left on the page body would let Space spin.
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    if (isRepeatClick(event)) return;
    this.store.setPaused(row.label, !row.paused);
    this.outcome.set({
      text: `${row.paused ? 'Resumed' : 'Paused'} "${row.label}".`,
      of: this.store.options(),
    });
  }

  protected cancel(event: Event, label: string): void {
    event.preventDefault();
    if (event instanceof MouseEvent && isRepeatClick(event)) return;
    this.close(label);
  }

  protected remove(label: string, event: MouseEvent): void {
    if (dropRepeatClick(event, this.undoButton())) return;
    this.store.remove(label);
    this.offerUndo(`Removed "${label}".`);
  }

  protected clear(event: MouseEvent): void {
    if (dropRepeatClick(event, this.undoButton())) return;
    this.editing.set('');
    this.store.clear();
    this.offerUndo('Cleared all options.');
  }

  /** Focus then goes back to what was removed: the row's button, or "Clear all". */
  protected undo(event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    const before = this.store.options();
    if (!this.store.undoOptions()) return;
    const options = this.store.options();
    const restored =
      before.length === 0 ? undefined : options.find((option) => !before.includes(option));
    this.outcome.set({ text: 'Your earlier options are back.', of: options });
    this.focusAfterRender(
      () => this.button(this.removeButtons(), 'Remove', restored?.label) ?? this.clearButton(),
    );
  }

  /** The stored option, or a stand-in for one that has gone. */
  private option(label: string): WheelOption {
    return (
      this.store.options().find((option) => option.label === label) ?? {
        label,
        weight: 1,
        paused: false,
      }
    );
  }

  /** Back to the row, or, when it has gone, to something else that Space won't spin from. */
  private close(label: string): void {
    this.editing.set('');
    afterNextRender(
      () => {
        const target = this.button(this.editButtons(), 'Edit', label) ?? this.clearButton();
        if (target && !target.nativeElement.disabled) target.nativeElement.focus();
        else this.needsFocus.emit();
      },
      { injector: this.injector },
    );
  }

  private button(
    buttons: readonly ElementRef<HTMLButtonElement>[],
    verb: string,
    label: string | undefined,
  ): ElementRef<HTMLButtonElement> | undefined {
    return buttons.find(
      (button) => button.nativeElement.getAttribute('aria-label') === `${verb} ${String(label)}`,
    );
  }

  private offerUndo(done: string): void {
    this.outcome.set({ text: `${done} You can undo this.`, of: this.store.options() });
    this.focusAfterRender(() => this.undoButton());
  }

  private focusAfterRender(target: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => target()?.nativeElement.focus(), { injector: this.injector });
  }
}
