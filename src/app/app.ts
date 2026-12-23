import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { CommandBar } from './command-bar/command-bar';
import { MAX_OPTIONS } from './domain/options';
import { buildSlices } from './domain/wheel-geometry';
import { ignoreKeyRepeat } from './ignore-key-repeat';
import { PLATFORM } from './platform/platform';
import { ignoreRepeatClick, isRepeatClick } from './repeat-click';
import { SavedWheels } from './saved-wheels/saved-wheels';
import { SettingsStore } from './settings/settings.store';
import type { HistoryEntry } from './storage/persisted-state';
import { Wheel } from './wheel/wheel';
import { WheelStore } from './wheel/wheel.store';

/** Elements that handle Space and "/" themselves; the global shortcuts leave them alone. */
const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable]';

/** What a panel last did, shown while the list it describes is still the current one. */
interface Status {
  text: string;
  of: readonly unknown[];
}

function isInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERACTIVE) !== null;
}

@Component({
  selector: 'wom-root',
  imports: [Wheel, CommandBar, SavedWheels],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app',
    '[attr.data-theme]': 'resolvedTheme()',
    '(document:keydown)': 'onKeydown($event)',
    '(document:mousedown)': 'onMousedown($event)',
  },
})
export class App {
  protected readonly store = inject(WheelStore);
  protected readonly settingsStore = inject(SettingsStore);
  private readonly platform = inject(PLATFORM);
  private readonly injector = inject(Injector);
  private readonly commandBar = viewChild.required(CommandBar);
  private readonly spinButton = viewChild.required<ElementRef<HTMLButtonElement>>('spinButton');
  private readonly optionsUndoButton =
    viewChild<ElementRef<HTMLButtonElement>>('optionsUndoButton');
  private readonly historyUndoButton =
    viewChild<ElementRef<HTMLButtonElement>>('historyUndoButton');
  private readonly removeButtons = viewChildren<ElementRef<HTMLButtonElement>>('removeButton');
  private readonly clearButton = viewChild<ElementRef<HTMLButtonElement>>('clearButton');
  private readonly clearHistoryButton =
    viewChild<ElementRef<HTMLButtonElement>>('clearHistoryButton');
  private readonly optionsOutcome = signal<Status | null>(null);
  private readonly historyOutcome = signal<Status | null>(null);
  private readonly systemDark = signal(this.platform.prefersDark());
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
  /** The list, each option with its slice's colour. A paused one has no slice. */
  protected readonly rows = computed(() => {
    const colors = new Map(
      buildSlices(this.store.active()).map((slice) => [slice.label, slice.colorIndex]),
    );
    return this.store
      .options()
      .map(({ label, weight }) => ({ label, weight, colorIndex: colors.get(label) ?? null }));
  });
  protected readonly optionsStatus = computed(() => {
    const outcome = this.optionsOutcome();
    return outcome?.of === this.store.options() ? outcome.text : '';
  });
  protected readonly historyStatus = computed(() => {
    const outcome = this.historyOutcome();
    return outcome?.of === this.store.history() ? outcome.text : '';
  });
  /** The theme in effect: the saved preference, or the system's when that is "system". */
  protected readonly resolvedTheme = computed(() => {
    const { theme } = this.settingsStore.settings();
    if (theme !== 'system') return theme;
    return this.systemDark() ? 'dark' : 'light';
  });

  constructor() {
    const unsubscribe = this.platform.onColorSchemeChange(() => {
      this.systemDark.set(this.platform.prefersDark());
    });
    inject(DestroyRef).onDestroy(unsubscribe);
  }

  /** With reduced motion a spin ends at once, so the button is ready again before the second click. */
  protected spin(event: MouseEvent): void {
    if (!isRepeatClick(event)) this.store.spin();
  }

  protected remove(label: string, event: MouseEvent): void {
    if (this.dropRepeatClick(event, this.optionsUndoButton())) return;
    this.store.remove(label);
    this.offerOptionsUndo(`Removed "${label}".`);
  }

  protected clear(event: MouseEvent): void {
    if (this.dropRepeatClick(event, this.optionsUndoButton())) return;
    this.store.clear();
    this.offerOptionsUndo('Cleared all options.');
  }

  protected clearHistory(event: MouseEvent): void {
    if (this.dropRepeatClick(event, this.historyUndoButton())) return;
    this.store.clearHistory();
    this.historyOutcome.set({
      text: 'Cleared recent results. You can undo this.',
      of: this.store.history(),
    });
    this.focusAfterRender(() => this.historyUndoButton());
  }

  /** Focus then goes back to what was removed: the row's button, or "Clear all". */
  protected undoOptions(event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    const before = this.store.options();
    if (!this.store.undoOptions()) return;
    const options = this.store.options();
    const restored =
      before.length === 0 ? -1 : options.findIndex((option) => !before.includes(option));
    this.optionsOutcome.set({ text: 'Your earlier options are back.', of: options });
    this.focusAfterRender(() => this.removeButtons()[restored] ?? this.clearButton());
  }

  protected undoHistory(event: MouseEvent): void {
    if (isRepeatClick(event) || !this.store.undoHistory()) return;
    this.historyOutcome.set({ text: 'Your recent results are back.', of: this.store.history() });
    this.focusAfterRender(() => this.clearHistoryButton());
  }

  /**
   * The second press of a double-click can land where nothing takes focus, which would leave it on the page, where
   * Space spins. So a button that has focus keeps it.
   */
  protected onMousedown(event: MouseEvent): void {
    if (isRepeatClick(event) && document.activeElement instanceof HTMLButtonElement) {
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

  private offerOptionsUndo(done: string): void {
    this.optionsOutcome.set({ text: `${done} You can undo this.`, of: this.store.options() });
    this.focusAfterRender(() => this.optionsUndoButton());
  }

  private focusAfterRender(target: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(
      () => {
        target()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /** The second click must not act on what moved under the pointer. Focus must not stay there either. */
  private dropRepeatClick(
    event: MouseEvent,
    undoButton: ElementRef<HTMLButtonElement> | undefined,
  ): boolean {
    if (!isRepeatClick(event)) return false;
    if (undoButton) undoButton.nativeElement.focus();
    else (event.currentTarget as HTMLElement).blur();
    return true;
  }

  /** Space spins and "/" focuses the option bar, unless a field or button has focus or a modifier is held. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== ' ' && event.key !== '/') return;
    if (event.ctrlKey || event.metaKey || event.altKey || isInteractive(event.target)) return;
    event.preventDefault();
    if (event.key === ' ') {
      this.store.spin();
    } else {
      this.commandBar().focus();
    }
  }
}
