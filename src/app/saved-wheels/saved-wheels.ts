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
  EXPORT_FILE_NAME,
  MAX_FILE_BYTES,
  PORTABLE_ERROR_MESSAGES,
  type PortableError,
  readFileText,
} from '../domain/portable';
import {
  MAX_WHEELS,
  type SavedWheel,
  WHEELS_ERROR_MESSAGES,
  type WheelsError,
  checkSave,
} from '../domain/saved-wheel';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { PLATFORM } from '../platform/platform';
import { ignoreRepeatClick, isRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';
import { ImportPreview, type PreviewItem } from './import-preview';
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
  /** The misfortune mode that `text` names, and what to say once it is no longer that. */
  mode?: { is: boolean; otherwise: string };
}

/** A file's wheels, and what importing them would do, waiting for a yes. */
interface Preview {
  incoming: readonly SavedWheel[];
  items: readonly PreviewItem[];
  unchanged: readonly string[];
  /** The stored wheels shown as replaced. */
  replacing: readonly SavedWheel[];
}

function count(n: number): string {
  return n === 1 ? '1 wheel' : `${String(n)} wheels`;
}

/**
 * The "Saved wheels" panel: name the current wheel, then load, rename, move or delete the saved ones, and save them all
 * to a file or bring them back from one.
 */
@Component({
  selector: 'wom-saved-wheels',
  imports: [ImportPreview],
  templateUrl: './saved-wheels.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedWheels {
  /** A wheel was loaded; the Spin button, which takes focus next, belongs to the parent. */
  readonly loaded = output();

  protected readonly store = inject(SavedWheelsStore);
  private readonly wheelStore = inject(WheelStore);
  private readonly injector = inject(Injector);
  private readonly platform = inject(PLATFORM);
  private readonly importButton = viewChild.required<ElementRef<HTMLButtonElement>>('importButton');
  private readonly importPreview = viewChild<ImportPreview>('importPreview');
  /** Counts the files chosen, so that a slow read of an earlier one is dropped. */
  private chosen = 0;
  /** The pending undo takes back an import. */
  private undoesImport = false;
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

  protected readonly preview = signal<Preview | null>(null);
  /** What the last export or import said, beside their buttons. */
  protected readonly fileStatus = signal({ text: '', error: false });

  /** True when the typed name is already saved, so Save reads Replace. */
  protected readonly replacing = computed(() => this.indexOf(normalizeLabel(this.value())) >= 0);

  /** The outcome of the last action, or what Enter would do with the current text. */
  protected readonly status = computed<Status>(() => {
    const outcome = this.outcome();
    if (outcome !== null && (!outcome.offersUndo || this.store.canUndo())) {
      const { mode } = outcome;
      return mode === undefined || mode.is === this.wheelStore.eliminate()
        ? outcome
        : { ...outcome, text: mode.otherwise };
    }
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
    this.undoesImport = false;
    const mode = this.wheelStore.eliminate() ? ', with misfortune mode on' : '';
    this.outcome.set(
      result.action === 'replaced'
        ? {
            text: `Replaced "${result.name}"${mode}. You can undo this.`,
            error: false,
            offersUndo: true,
          }
        : { text: `Saved "${result.name}"${mode}.`, error: false },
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
    this.undoesImport = false;
    const offer = undoable ? ' You can undo this.' : '';
    const loaded = `Loaded "${result.name}".`;
    const { eliminate } = result;
    this.outcome.set({
      ...(eliminate === undefined
        ? { text: loaded + offer }
        : {
            text: `${loaded} Misfortune mode is now ${eliminate ? 'on' : 'off'}.${offer}`,
            mode: { is: eliminate, otherwise: loaded + offer },
          }),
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
    this.undoesImport = false;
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
    const options = this.wheelStore.options();
    const result = this.store.undo();
    if (result === null) return;
    if (!result.ok) {
      if (result.error === 'exists' && this.undoesImport) {
        const text =
          "Your saved wheels have changed since the import, so it can't be undone. Nothing was changed.";
        this.outcome.set({ text, error: true });
      } else this.fail(result.error);
      return;
    }
    if (result.action === 'import-undone') {
      const text = 'Import undone. Your saved wheels are as they were.';
      this.outcome.set({ text, error: false });
      this.focusAfterRender(() => this.importButton());
      return;
    }
    const { eliminate } = result;
    // An undo of the mode alone leaves the options where they are.
    const back = this.wheelStore.options() === options ? '' : 'Your earlier options are back.';
    if (result.action !== 'load-undone') {
      this.outcome.set({ text: `Restored "${result.name}".`, error: false });
    } else if (eliminate === undefined) {
      this.outcome.set({ text: back, error: false });
    } else {
      this.outcome.set({
        text: `${back} Misfortune mode is ${eliminate ? 'on' : 'off'} again.`.trim(),
        error: false,
        mode: { is: eliminate, otherwise: back },
      });
    }
    this.focusAfterRender(() => this.loadButton(result.name));
  }

  /** Hands every saved wheel to the browser as one file. */
  protected exportWheels(event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    this.keepFocus(event);
    const result = this.store.exportText();
    if (!result.ok) {
      this.say(this.exportProblem(result), true);
      return;
    }
    if (!this.platform.saveTextFile(EXPORT_FILE_NAME, result.text)) {
      this.say("This browser couldn't save the file.", true);
      return;
    }
    const wheels = count(this.store.wheels().length);
    const mode = this.store.wheels().some((wheel) => wheel.eliminate)
      ? " Misfortune mode isn't part of the file."
      : '';
    this.say(
      `Saving ${wheels} to "${EXPORT_FILE_NAME}". Anyone who has the file can read it.${mode}`,
      false,
    );
  }

  protected chooseFile(event: MouseEvent, input: HTMLInputElement): void {
    if (isRepeatClick(event)) return;
    this.keepFocus(event);
    input.click();
  }

  /** Reads and checks the chosen file, then shows what it would change. Nothing is changed yet. */
  protected async openFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // So that choosing the same file again is a change again.
    input.value = '';
    if (file === undefined) return;
    const turn = ++this.chosen;
    this.preview.set(null);
    this.say('Reading the file…', false);
    const read = await this.platform.readTextFile(file, MAX_FILE_BYTES);
    if (turn !== this.chosen) return;
    if (!read.ok) {
      this.refuseFile(read.error === 'too-large' ? 'too-large' : 'damaged');
      return;
    }
    const parsed = readFileText(read.text);
    if (!parsed.ok) {
      this.refuseFile(parsed.error);
      return;
    }
    this.say('', false);
    this.showPreview(parsed.wheels);
  }

  protected importWheels({ incoming, replacing }: Preview): void {
    // What it will do now, which another tab may have made different from the preview.
    const now = this.store.planImport(incoming);
    if (now.ok && now.added.length + now.replaced.length === 0) {
      this.showPreview(incoming);
      return;
    }
    const summary = now.ok
      ? `Imported: ${String(now.added.length)} added, ${String(now.replaced.length)} replaced.`
      : '';
    const result = this.store.importWheels(incoming, replacing);
    if (!result.ok) {
      if (result.error === 'exists' || result.error === 'full') {
        this.showPreview(incoming);
        if (this.preview() !== null) {
          this.say(
            'Your saved wheels changed, so nothing was imported. Check this new preview.',
            true,
          );
        }
      } else this.say(WHEELS_ERROR_MESSAGES[result.error], true);
      return;
    }
    this.preview.set(null);
    this.say('', false);
    this.undoesImport = true;
    this.outcome.set({
      text: `${summary} You can undo this.`,
      error: false,
      offersUndo: true,
    });
    this.focusAfterRender(() => this.undoButton());
  }

  protected cancelImport(): void {
    this.preview.set(null);
    this.say('Nothing was imported.', false);
    this.focusAfterRender(() => this.importButton());
  }

  private showPreview(incoming: readonly SavedWheel[]): void {
    const plan = this.store.planImport(incoming);
    if (!plan.ok) {
      this.preview.set(null);
      const text =
        plan.error === 'full'
          ? `That would make more than ${String(MAX_WHEELS)} saved wheels. Delete some first. Nothing was changed.`
          : "Your saved wheels can't be read, so nothing was imported.";
      this.say(text, true);
      this.focusAfterRender(() => this.importButton());
      return;
    }
    if (plan.added.length + plan.replaced.length === 0) {
      this.preview.set(null);
      this.say('Every wheel in that file is already saved. Nothing was changed.', false);
      // A preview that was made again is gone, and focus with it.
      this.focusAfterRender(() => this.importButton());
      return;
    }
    const items: PreviewItem[] = [];
    for (const wheel of incoming) {
      if (plan.added.includes(wheel.name)) items.push({ wheel, action: 'Add' });
      if (plan.replaced.includes(wheel.name)) items.push({ wheel, action: 'Replace' });
    }
    const keys = new Set(plan.replaced.map(foldKey));
    const replacing = this.store.wheels().filter((wheel) => keys.has(foldKey(wheel.name)));
    this.preview.set({ incoming, items, unchanged: plan.unchanged, replacing });
    afterNextRender(() => this.importPreview()?.focus(), { injector: this.injector });
  }

  private refuseFile(error: PortableError): void {
    this.say(`Couldn't import that file. ${PORTABLE_ERROR_MESSAGES[error]}`, true);
  }

  private exportProblem(
    result: Exclude<ReturnType<SavedWheelsStore['exportText']>, { ok: true }>,
  ): string {
    if (result.error === 'hidden-name') {
      // What is hidden can't be seen, so typing the whole name again is the way to be rid of it.
      return `The name of "${result.wheel}" has a hidden character, so nothing was exported. Choose Edit on that wheel, type its name again, save it, then export.`;
    }
    if (result.error === 'hidden-label') {
      return `"${result.wheel}" has an option with a hidden character or nothing to see, so nothing was exported. Load that wheel, edit or remove the option, save it again, then export.`;
    }
    if (result.error === 'missing') return 'Save a wheel first, then export.';
    return "Your saved wheels can't be read, so nothing was exported.";
  }

  private say(text: string, error: boolean): void {
    this.fileStatus.set({ text, error });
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
