import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommandBar } from '../command-bar/command-bar';
import { MAX_OPTIONS } from '../domain/options';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { OptionList } from '../options/option-list';
import { dropRepeatClick, ignoreRepeatClick, isRepeatClick } from '../repeat-click';
import { SaveWarning } from '../save-warning/save-warning';
import { LinkOffer } from '../sharing/link-offer';
import { ShareLink } from '../sharing/share-link';
import { SavedWheels } from '../saved-wheels/saved-wheels';
import { SettingsStore } from '../settings/settings.store';
import type { HistoryEntry } from '../storage/persisted-state';
import { Wheel } from '../wheel/wheel';
import { WheelStore } from '../wheel/wheel.store';

/** Elements that handle Space and "/" themselves; the global shortcuts leave them alone. */
const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable]';

/** What a panel last did, shown while the list it describes is still the current one. */
interface Status {
  text: string;
  of: readonly HistoryEntry[];
}

function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERACTIVE) !== null;
}

/** The whole app, when it isn't in another site's frame: the wheel and its panels. */
@Component({
  selector: 'wom-board',
  imports: [Wheel, CommandBar, OptionList, SavedWheels, SaveWarning, LinkOffer, ShareLink],
  templateUrl: './board.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'board',
    '(document:keydown)': 'onKeydown($event)',
    '(document:mousedown)': 'onMousedown($event)',
    '(document:click)': 'onClick($event)',
  },
})
export class Board {
  protected readonly store = inject(WheelStore);
  protected readonly settingsStore = inject(SettingsStore);
  private readonly injector = inject(Injector);
  private readonly commandBar = viewChild.required<CommandBar>('commandBar');
  private readonly linkOffer = viewChild.required<LinkOffer>('linkOffer');
  private readonly optionList = viewChild.required<OptionList>('optionList');
  private readonly spinButton = viewChild.required<ElementRef<HTMLButtonElement>>('spinButton');
  private readonly historyUndoButton =
    viewChild<ElementRef<HTMLButtonElement>>('historyUndoButton');
  private readonly clearHistoryButton =
    viewChild<ElementRef<HTMLButtonElement>>('clearHistoryButton');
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
  protected readonly historyStatus = computed(() => {
    const outcome = this.historyOutcome();
    return outcome?.of === this.store.history() ? outcome.text : '';
  });
  /** With reduced motion a spin ends at once, so the button is ready again before the second click. */
  protected spin(event: MouseEvent): void {
    if (!isRepeatClick(event)) this.store.spin();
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
      focused?.matches('button, .option-edit input')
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
        const button = this.spinButton().nativeElement;
        if (!button.disabled) button.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Focus moves on from the question: to Spin, or to the option bar when the wheel can't spin. */
  protected onLinkAnswered(used: boolean): void {
    this.optionList().announce(
      used ? 'Now using the wheel from the link. You can undo this.' : 'Kept your wheel.',
    );
    afterNextRender(
      () => {
        const button = this.spinButton().nativeElement;
        if (button.disabled) this.commandBar().focus();
        else button.focus({ preventScroll: true });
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

  /** Space spins and "/" focuses the option bar, unless a field or button has focus or a modifier is held. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== ' ' && event.key !== '/') return;
    if (event.ctrlKey || event.metaKey || event.altKey || isInteractive(event.target)) return;
    // With a link's question open, Space only scrolls: what it would spin may be about to change (ADR 0007).
    if (event.key === ' ' && this.linkOffer().open()) return;
    event.preventDefault();
    if (event.key === ' ') {
      this.store.spin();
    } else {
      this.commandBar().focus();
    }
  }
}
