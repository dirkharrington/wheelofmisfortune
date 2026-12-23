import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  untracked,
  signal,
  viewChild,
} from '@angular/core';
import { CommandBar } from '../command-bar/command-bar';
import { Confetti } from '../confetti/confetti';
import { MAX_OPTIONS } from '../domain/options';
import { Draws } from '../draws/draws';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { ShortcutsHelp } from '../help/shortcuts-help';
import { OptionList } from '../options/option-list';
import { Presenter } from '../presenter/presenter';
import { dropRepeatClick, ignoreRepeatClick, isRepeatClick } from '../repeat-click';
import { SaveWarning } from '../save-warning/save-warning';
import { LinkOffer } from '../sharing/link-offer';
import { ShareLink } from '../sharing/share-link';
import { UpdatePrompt } from '../update-prompt/update-prompt';
import { SavedWheels } from '../saved-wheels/saved-wheels';
import { SettingsStore } from '../settings/settings.store';
import type { HistoryEntry } from '../storage/persisted-state';
import { Wheel } from '../wheel/wheel';
import { WheelStore } from '../wheel/wheel.store';

/** Elements that handle Space themselves; the global shortcut leaves it to them. */
const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable]';

/** Elements where "/" is typed text, or a select's type-ahead. From anything else it goes to the option bar. */
const TYPING =
  'input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=file]), ' +
  'textarea, select, [contenteditable]';

/** What a panel last did, shown while the list it describes is still the current one. */
interface Status {
  text: string;
  of: readonly HistoryEntry[];
}

function isWithin(target: EventTarget | null, selector: string): boolean {
  return target instanceof Element && target.closest(selector) !== null;
}

/** The whole app, when it isn't in another site's frame: the wheel and its panels. */
@Component({
  selector: 'wom-board',
  imports: [
    Wheel,
    CommandBar,
    OptionList,
    SavedWheels,
    SaveWarning,
    LinkOffer,
    ShareLink,
    Draws,
    Confetti,
    ShortcutsHelp,
    UpdatePrompt,
  ],
  templateUrl: './board.html',
  providers: [Presenter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'board',
    '(document:keydown)': 'onKeydown($event)',
    '(document:keyup)': 'onKeyup($event)',
    '(document:mousedown)': 'onMousedown($event)',
    '(document:click)': 'onClick($event)',
  },
})
export class Board {
  protected readonly store = inject(WheelStore);
  protected readonly settingsStore = inject(SettingsStore);
  protected readonly presenter = inject(Presenter);
  private readonly presentButton =
    viewChild.required<ElementRef<HTMLButtonElement>>('presentButton');
  /** What the focus was last moved for. */
  private presented = false;
  private readonly injector = inject(Injector);
  private readonly help = viewChild.required<ShortcutsHelp>('help');
  private readonly helpButton = viewChild.required<ElementRef<HTMLButtonElement>>('helpButton');
  /** Where focus was when the help opened. */
  private beforeHelp: Element | null = null;
  private readonly commandBar = viewChild.required<CommandBar>('commandBar');
  private readonly linkOffer = viewChild.required<LinkOffer>('linkOffer');
  private readonly optionList = viewChild.required<OptionList>('optionList');
  private readonly spinButton = viewChild.required<ElementRef<HTMLButtonElement>>('spinButton');
  private readonly spinExtra = viewChild.required<ElementRef<HTMLElement>>('spinExtra');
  private readonly historyUndoButton =
    viewChild<ElementRef<HTMLButtonElement>>('historyUndoButton');
  private readonly clearHistoryButton =
    viewChild<ElementRef<HTMLButtonElement>>('clearHistoryButton');
  /** How the last link was answered, for the presenter view. */
  protected readonly linkNews = signal('');
  /** Where the Space that is down began. */
  private spaceBegan: EventTarget | null = null;
  private readonly historyOutcome = signal<Status | null>(null);
  private readonly timeFormat = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });

  protected readonly maxOptions = MAX_OPTIONS;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  protected readonly ignoreRepeatClick = ignoreRepeatClick;
  protected readonly themes = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ] as const;
  protected readonly palettes = [
    { value: 'classic', label: 'Classic' },
    { value: 'ocean', label: 'Ocean' },
    { value: 'forest', label: 'Forest' },
  ] as const;
  protected readonly spinLengths = [
    { value: 'none', label: 'None' },
    { value: 'short', label: 'Short' },
    { value: 'normal', label: 'Normal' },
    { value: 'long', label: 'Long' },
  ] as const;
  protected readonly volumes = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
  /** A spin with no animation is over before it could be skipped. */
  protected readonly skippable = computed(
    () => this.store.spinning() && this.store.spinDurationMs() > 0,
  );
  protected readonly historyStatus = computed(() => {
    const outcome = this.historyOutcome();
    return outcome?.of === this.store.history() ? outcome.text : '';
  });
  /** Once the wheel has stopped, focus held during the spin goes back to Spin, unless that can't be pressed. */
  protected readonly returnFocus = afterRenderEffect(() => {
    if (this.store.spinning()) return;
    const held = this.spinExtra().nativeElement;
    const button = this.spinButton().nativeElement;
    if (held.contains(held.ownerDocument.activeElement) && !button.disabled) this.focusStage();
  });

  /** Into the view, focus goes to Spin; out of it, however that happened, back to the button that opened it. */
  protected readonly viewFocus = afterRenderEffect(() => {
    const on = this.presenter.on();
    if (on === this.presented) return;
    this.presented = on;
    if (on && !this.spinButton().nativeElement.disabled) this.focusStage();
    else this.presentButton().nativeElement.focus();
  });

  /** The browser's exit from full screen is for the help when that is open. */
  protected readonly helpTakesExit = this.presenter.coverWith(() => this.help().close());
  /** A link's question is never covered: the help gives way to one that arrives. */
  protected readonly yieldToLink = effect(() => {
    if (this.linkOffer().open()) untracked(() => this.help().close());
  });

  /** To Spin, or to a link's question while one is open: from there Space doesn't spin (ADR 0007). */
  private focusStage(): void {
    if (this.linkOffer().open()) this.linkOffer().focus();
    else this.spinButton().nativeElement.focus({ preventScroll: true });
  }

  /** The line about a link stays until the wheel is spun. */
  private startSpin(): boolean {
    const started = this.store.spin();
    if (started) this.linkNews.set('');
    return started;
  }

  protected openHelpFrom(event: MouseEvent): void {
    // Safari doesn't focus a clicked button, so the button is named rather than whatever has focus.
    if (!isRepeatClick(event)) this.openHelp(this.helpButton().nativeElement);
  }

  private openHelp(from: Element): void {
    if (this.linkOffer().open()) return;
    this.beforeHelp = from;
    this.help().open();
  }

  /** Back to where focus was. If that is gone, to the button that opens the help, or the view's own in the view. */
  protected onHelpClosed(): void {
    const before = this.beforeHelp as HTMLElement;
    if (this.linkOffer().open()) this.linkOffer().focus();
    else if (before === this.spinExtra().nativeElement && !this.store.spinning()) this.focusStage();
    else if (before.isConnected && !before.matches(':disabled') && !before.closest('[hidden]')) {
      // The page itself can't be given focus, only what has it can lose it.
      if (before === before.ownerDocument.body) this.help().dropFocus();
      else before.focus();
    } else {
      (this.presenter.on() ? this.presentButton() : this.helpButton()).nativeElement.focus();
    }
  }

  protected togglePresenter(event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    if (this.presenter.on()) this.presenter.leave();
    else {
      this.linkNews.set('');
      this.presenter.enter();
    }
  }

  /** With reduced motion a spin ends at once, so the button is ready again before the second click. */
  protected spin(event: MouseEvent): void {
    if (!isRepeatClick(event) && this.startSpin()) this.holdFocus();
  }

  protected skip(event: MouseEvent): void {
    if (!isRepeatClick(event) && this.store.skipSpin()) this.holdFocus();
  }

  /**
   * Spin is disabled while the wheel turns, and Skip goes away when it stops; either would drop focus onto the page. It
   * waits beside Skip, not on it, so that pressing the same key again doesn't skip.
   */
  private holdFocus(): void {
    this.spinExtra().nativeElement.focus({ preventScroll: true });
  }

  protected clearHistory(event: MouseEvent): void {
    if (dropRepeatClick(event, this.historyUndoButton())) return;
    this.store.clearHistory();
    this.historyOutcome.set({
      text: 'Cleared recent results. You can undo this.',
      of: this.store.history(),
    });
    this.focusAfterRender(() => this.historyUndoButton());
  }

  protected undoHistory(event: MouseEvent): void {
    if (isRepeatClick(event) || !this.store.undoHistory()) return;
    this.historyOutcome.set({ text: 'Your recent results are back.', of: this.store.history() });
    this.focusAfterRender(() => this.clearHistoryButton());
  }

  /**
   * The second press of a double-click can land where nothing takes focus, which would leave it on the page, where
   * Space spins. So a button or an edit field that has focus keeps it. Inside the field itself the press selects a word.
   */
  protected onMousedown(event: MouseEvent): void {
    const focused = (event.target as Element).ownerDocument.activeElement;
    if (
      isRepeatClick(event) &&
      focused !== event.target &&
      focused?.matches('button, .option-edit input, .spin-extra')
    ) {
      event.preventDefault();
    }
  }

  /** A label hands focus to its field on the click, not the press, so a second click on one is stopped here. */
  protected onClick(event: MouseEvent): void {
    const target = event.target as Element;
    if (
      isRepeatClick(event) &&
      target.closest('label') &&
      target.ownerDocument.activeElement?.matches('button')
    ) {
      event.preventDefault();
    }
  }

  /** After a load, so that the next Space spins the new wheel. Focus stays put when Spin is disabled. */
  protected focusSpin(): void {
    afterNextRender(
      () => {
        if (!this.spinButton().nativeElement.disabled) this.focusStage();
      },
      { injector: this.injector },
    );
  }

  /** Focus moves on from the question: to Spin, or to the option bar when the wheel can't spin. */
  protected onLinkAnswered(used: boolean): void {
    const text = used
      ? 'Now using the wheel from the link. You can undo this.'
      : 'Kept your wheel.';
    this.optionList().announce(text);
    this.linkNews.set(text);
    afterNextRender(
      () => {
        const button = this.spinButton().nativeElement;
        if (!button.disabled) button.focus({ preventScroll: true });
        else if (this.presenter.on()) this.presentButton().nativeElement.focus();
        else this.commandBar().focus();
      },
      { injector: this.injector },
    );
  }

  /** After the update prompt is put off: it had the focus, which mustn't fall to the page. */
  protected onUpdatePutOff(): void {
    afterNextRender(
      () => {
        if (!this.spinButton().nativeElement.disabled) this.focusStage();
        else this.commandBar().focus();
      },
      { injector: this.injector },
    );
  }

  protected focusBar(): void {
    this.commandBar().focus();
  }

  protected onThemeChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const theme = this.themes.find((choice) => choice.value === value)?.value;
    if (theme) this.settingsStore.set({ theme });
  }

  protected onPaletteChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const palette = this.palettes.find((choice) => choice.value === value)?.value;
    if (palette) this.settingsStore.set({ palette });
  }

  protected onSpinLengthChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const spinLength = this.spinLengths.find((choice) => choice.value === value)?.value;
    if (spinLength) this.settingsStore.set({ spinLength });
  }

  protected onSoundChange(event: Event): void {
    this.settingsStore.set({ sound: (event.target as HTMLInputElement).checked });
  }

  protected onVolumeChange(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    const volume = this.volumes.find((choice) => choice === value);
    if (volume) this.settingsStore.set({ volume });
  }

  protected onConfettiChange(event: Event): void {
    this.settingsStore.set({ confetti: (event.target as HTMLInputElement).checked });
  }

  protected onEliminateChange(event: Event): void {
    this.store.setEliminate((event.target as HTMLInputElement).checked);
  }

  protected timeOf(entry: HistoryEntry): string {
    return this.timeFormat.format(entry.atMs);
  }

  protected isoOf(entry: HistoryEntry): string {
    return new Date(entry.atMs).toISOString();
  }

  private focusAfterRender(target: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(
      () => {
        target()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * Space spins, unless a field, button or link has focus. "/" focuses the option bar, unless it would be typed
   * somewhere; "?" opens the shortcuts help on the same terms. A held Space spins once: with no animation it would empty
   * the wheel in misfortune mode. None of them does anything with a modifier held. Esc leaves the presenter view, and has
   * no other meaning here. While the help is open nothing behind it reacts.
   */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === ' ' && !event.repeat) this.spaceBegan = event.target;
    if (this.help().isOpen()) {
      // Not even a scroll of the page behind it.
      if (event.key === ' ' && !isWithin(event.target, 'button')) event.preventDefault();
      return;
    }
    if (event.key === 'Escape') this.presenter.leave();
    // The option bar is hidden while presenting.
    if (event.key !== ' ' && event.key !== '?' && (event.key !== '/' || this.presenter.on()))
      return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isWithin(event.target, event.key === ' ' ? INTERACTIVE : TYPING)) return;
    // With a link's question open, Space only scrolls: what it would spin may be about to change (ADR 0007).
    if (event.key === ' ' && this.linkOffer().open()) return;
    event.preventDefault();
    if (event.key === ' ') {
      if (!event.repeat) this.startSpin();
    } else if (event.key === '/') {
      this.commandBar().focus();
    } else if (!event.repeat) {
      this.openHelp(event.target as Element);
    }
  }

  /**
   * A button is pressed when Space is released on it. Focus can move to one while Space is down, as to Spin when the
   * wheel stops, and a press that began elsewhere must not count: it would spin again.
   */
  protected onKeyup(event: KeyboardEvent): void {
    if (event.key !== ' ') return;
    if (event.target !== this.spaceBegan) event.preventDefault();
    this.spaceBegan = null;
  }
}
