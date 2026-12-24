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
import { MAX_RESULTS, countResults } from '../domain/results';
import { I18n } from '../i18n/i18n';
import type { Say } from '../i18n/messages';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { PLATFORM } from '../platform/platform';
import { dropRepeatClick, isRepeatClick } from '../repeat-click';
import type { HistoryEntry } from '../storage/persisted-state';
import { WheelStore } from '../wheel/wheel.store';

/** How many results, and how many counts, show until all are asked for. */
const SHOWN = 10;

/** What the panel last did, shown while the list it describes is still the current one. */
interface Status {
  say: Say;
  of: readonly HistoryEntry[];
}

/** The kept results, how often each name is among them, and clearing them. */
@Component({
  selector: 'wom-results',
  templateUrl: './results.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Results {
  protected readonly store = inject(WheelStore);
  private readonly platform = inject(PLATFORM);
  private readonly injector = inject(Injector);
  private readonly historyUndoButton =
    viewChild<ElementRef<HTMLButtonElement>>('historyUndoButton');
  private readonly clearHistoryButton =
    viewChild<ElementRef<HTMLButtonElement>>('clearHistoryButton');
  private readonly historyOutcome = signal<Status | null>(null);
  private readonly i18n = inject(I18n);
  private readonly timeFormat = computed(
    () => new Intl.DateTimeFormat(this.i18n.dateLocale(), { hour: 'numeric', minute: '2-digit' }),
  );
  private readonly dayTimeFormat = computed(
    () =>
      new Intl.DateTimeFormat(this.i18n.dateLocale(), {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }),
  );

  protected readonly t = this.i18n.t;
  protected readonly maxResults = MAX_RESULTS;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  protected readonly showAll = signal(false);
  /** There are never more names than results, so the results alone say whether anything is left out. */
  protected readonly hasMore = computed(() => this.store.history().length > SHOWN);
  private readonly counts = computed(() => countResults(this.store.history()));
  protected readonly shownCounts = computed(() => this.shown(this.counts()));
  protected readonly shownResults = computed(() => this.shown(this.store.history()));
  protected readonly historyStatus = computed(() => {
    const outcome = this.historyOutcome();
    return outcome?.of === this.store.history() ? outcome.say(this.t()) : '';
  });

  private shown<T>(list: readonly T[]): readonly T[] {
    return this.showAll() ? list : list.slice(0, SHOWN);
  }

  protected toggle(event: MouseEvent): void {
    if (!isRepeatClick(event)) this.showAll.update((all) => !all);
  }

  protected clearHistory(event: MouseEvent): void {
    if (dropRepeatClick(event, this.historyUndoButton())) return;
    this.store.clearHistory();
    this.historyOutcome.set({
      say: (t) => t.results.cleared,
      of: this.store.history(),
    });
    this.focusAfterRender(() => this.historyUndoButton());
  }

  protected undoHistory(event: MouseEvent): void {
    if (isRepeatClick(event) || !this.store.undoHistory()) return;
    this.historyOutcome.set({ say: (t) => t.results.back, of: this.store.history() });
    this.focusAfterRender(() => this.clearHistoryButton());
  }

  /** The time alone for a result from today, with the date for an older one. */
  protected timeOf(entry: HistoryEntry): string {
    const today = new Date(this.platform.now()).toDateString();
    const format =
      new Date(entry.atMs).toDateString() === today ? this.timeFormat : this.dayTimeFormat;
    return format().format(entry.atMs);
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
}
