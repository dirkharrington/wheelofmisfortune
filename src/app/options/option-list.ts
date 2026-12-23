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
import type { SavedWheel } from '../domain/saved-wheel';
import { STARTER_WHEELS } from '../domain/starters';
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
  /** The number its slice carries in high contrast, counted clockwise from the pointer's start. */
  number: number | null;
}

/** The options on the wheel: change one in place, remove one or all, load a starter wheel, and undo. */
@Component({
  selector: 'wom-option-list',
  templateUrl: './option-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'option-panel' },
})
export class OptionList {
  /** Nothing here can take focus, so the option bar, which belongs to the parent, should. */
  readonly needsFocus = output();
  /** A starter wheel was loaded; the Spin button, which takes focus next, belongs to the parent. */
  readonly loaded = output();

  protected readonly store = inject(WheelStore);
  private readonly injector = inject(Injector);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly undoButton = viewChild<ElementRef<HTMLButtonElement>>('undoButton');
  private readonly upButton = viewChild<ElementRef<HTMLButtonElement>>('upButton');
  private readonly downButton = viewChild<ElementRef<HTMLButtonElement>>('downButton');
  private readonly sortButton = viewChild<ElementRef<HTMLButtonElement>>('sortButton');
  private readonly shuffleButton = viewChild<ElementRef<HTMLButtonElement>>('shuffleButton');
  /** Which of the two last changed the order, for where focus goes when that is undone. */
  private shuffledLast = false;
  private readonly clearButton = viewChild<ElementRef<HTMLButtonElement>>('clearButton');
  private readonly editButtons = viewChildren<ElementRef<HTMLButtonElement>>('editButton');
  private readonly removeButtons = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');
  private readonly starterButtons = viewChildren<ElementRef<HTMLButtonElement>>('starterButton');
  /** The list the last starter wheel left, while its Undo can still be the current one. */
  private starterLoad: { name: string; list: readonly WheelOption[] } | null = null;

  protected readonly maxLength = MAX_INPUT_CODE_UNITS;
  protected readonly starters = STARTER_WHEELS;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  protected readonly ignoreRepeatClick = ignoreRepeatClick;
  /** The label of the option being edited; '', which no option has, when none is. */
  protected readonly editing = signal('');
  protected readonly draft = signal('');
  /** Why the last save was refused; cleared as soon as the user types, or the list it was said about changes. */
  private readonly refusal = signal<{ text: string; of: readonly WheelOption[] } | null>(null);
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
    const slices = new Map(buildSlices(this.store.active()).map((slice) => [slice.label, slice]));
    const rows: Row[] = this.store.options().map(({ label, weight, paused }) => ({
      label,
      weight,
      paused,
      gone: false,
      colorIndex: slices.get(label)?.colorIndex ?? null,
      number: (slices.get(label)?.index ?? -1) + 1 || null,
    }));
    const editing = this.editing();
    if (editing !== '' && !rows.some((row) => row.label === editing)) {
      rows.push({
        label: editing,
        weight: 1,
        paused: false,
        gone: true,
        colorIndex: null,
        number: null,
      });
    }
    return rows;
  });

  /** What Enter would do with the text in the edit field, or why the last try was refused. */
  protected readonly editStatus = computed(() => {
    const refusal = this.refusal();
    if (refusal?.of === this.store.options()) return { text: refusal.text, error: true };
    const current = this.option(this.editing());
    const result = parseEdit(this.draft(), current, this.store.options());
    if (!result.ok) return { text: ADD_ERROR_MESSAGES[result.error], error: true };
    const text = sameOptions([current], [result.option])
      ? 'Enter saves, Esc cancels.'
      : `Press Enter to save ${describeOption(result.option)}.`;
    return { text, error: false };
  });

  /** Says what another part of the page did to this list, while the list is as that left it. */
  announce(text: string): void {
    this.outcome.set({ text, of: this.store.options() });
  }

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
      this.refusal.set({ text: ADD_ERROR_MESSAGES[result.error], of: this.store.options() });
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
    // A move's second click can land here, and must not take focus from the Move button.
    if (isRepeatClick(event)) return;
    // Safari doesn't focus a clicked button, and focus left on the page body would let Space spin.
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    this.store.setPaused(row.label, !row.paused);
    this.outcome.set({
      text: `${row.paused ? 'Resumed' : 'Paused'} "${row.label}".`,
      of: this.store.options(),
    });
  }

  /**
   * Takes every click, a double-click's second one too: only this row has Move buttons, and they sit side by side, so a
   * click can't find the opposite one where the row used to be, or move another row.
   * Focus follows the button to the row's new place; at the end of the list it goes to the other one.
   */
  protected move(label: string, by: -1 | 1): void {
    this.store.move(label, by);
    const options = this.store.options();
    const position = options.findIndex((option) => option.label === label) + 1;
    this.outcome.set({
      text: `Moved "${label}" to position ${String(position)} of ${String(options.length)}.`,
      of: options,
    });
    this.focusAfterRender(() => {
      const [same, other] =
        by < 0 ? [this.upButton(), this.downButton()] : [this.downButton(), this.upButton()];
      return same?.nativeElement.disabled ? other : same;
    });
  }

  protected sort(event: MouseEvent): void {
    this.reorder(event, false);
  }

  protected shuffle(event: MouseEvent): void {
    this.reorder(event, true);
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

  /**
   * One click, with Undo. Trying one starter after another keeps the way back to the list from before the first.
   */
  protected loadStarter(starter: SavedWheel, event: MouseEvent): void {
    if (isRepeatClick(event)) {
      // The press took focus back from Spin. Only after a load: another button's second click can land here.
      if (this.starterLoad?.list === this.store.options()) this.loaded.emit();
      return;
    }
    // Safari doesn't focus a clicked button, and focus left on the page body would let Space spin.
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    if (sameOptions(this.store.options(), starter.options)) {
      const text = `The "${starter.name}" starter wheel is already loaded.`;
      this.outcome.set({ text, of: this.store.options() });
    } else {
      if (this.starterLoad?.list === this.store.options()) this.store.undoOptions();
      if (!this.store.replaceOptions(starter.options, true)) return;
      this.starterLoad = { name: starter.name, list: this.store.options() };
      this.outcome.set({
        text: `Loaded the "${starter.name}" starter wheel. You can undo this.`,
        of: this.store.options(),
      });
    }
    this.loaded.emit();
  }

  /** Focus then goes back to what was removed: the row's button, or "Clear all"; after a starter, its button. */
  protected undo(event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    const before = this.store.options();
    if (!this.store.undoOptions()) return;
    const options = this.store.options();
    const restored =
      before.length === 0 ? undefined : options.find((option) => !before.includes(option));
    // Nothing went and nothing came back: only the order changed.
    const reordered = before.length === options.length && restored === undefined;
    this.outcome.set({ text: 'Your earlier options are back.', of: options });
    const starter = this.starterLoad?.list === before ? this.starterLoad.name : null;
    this.focusAfterRender(() => {
      if (starter !== null) return this.starterButton(starter);
      if (reordered) return this.shuffledLast ? this.shuffleButton() : this.sortButton();
      return this.button(this.removeButtons(), 'Remove', restored?.label) ?? this.clearButton();
    });
  }

  private reorder(event: MouseEvent, shuffle: boolean): void {
    // A second shuffle would replace the undo, and with it the way back to the first order. Nor does a second click
    // that only landed here take focus, or the next Space would press this button.
    if (isRepeatClick(event)) return;
    // Safari doesn't focus a clicked button, and focus left on the page body would let Space spin.
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    const before = this.store.options();
    if (shuffle) this.store.shuffle();
    else this.store.sort();
    const options = this.store.options();
    if (options === before) {
      const text = shuffle ? 'The shuffle kept the same order.' : 'Already sorted.';
      this.outcome.set({ text, of: options });
      return;
    }
    this.shuffledLast = shuffle;
    const done = shuffle ? 'Shuffled the options.' : 'Sorted A to Z.';
    this.outcome.set({ text: `${done} You can undo this.`, of: options });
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

  private starterButton(name: string): ElementRef<HTMLButtonElement> | undefined {
    return this.starterButtons()[this.starters.findIndex((starter) => starter.name === name)];
  }

  private offerUndo(done: string): void {
    this.outcome.set({ text: `${done} You can undo this.`, of: this.store.options() });
    this.focusAfterRender(() => this.undoButton());
  }

  private focusAfterRender(target: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => target()?.nativeElement.focus(), { injector: this.injector });
  }
}
