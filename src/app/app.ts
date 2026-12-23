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
} from '@angular/core';
import { CommandBar } from './command-bar/command-bar';
import { MAX_OPTIONS } from './domain/options';
import { buildSlices } from './domain/wheel-geometry';
import { ignoreKeyRepeat } from './ignore-key-repeat';
import { PLATFORM } from './platform/platform';
import { ignoreRepeatClick, isRepeatClick } from './repeat-click';
import { SavedWheels } from './saved-wheels/saved-wheels';
import { type HistoryEntry, isTheme } from './storage/persisted-state';
import { Wheel } from './wheel/wheel';
import { WheelStore } from './wheel/wheel.store';

/** Elements that handle Space and "/" themselves; the global shortcuts leave them alone. */
const INTERACTIVE = 'input, textarea, select, button, a[href], [contenteditable]';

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
  },
})
export class App {
  protected readonly store = inject(WheelStore);
  private readonly platform = inject(PLATFORM);
  private readonly injector = inject(Injector);
  private readonly commandBar = viewChild.required(CommandBar);
  private readonly spinButton = viewChild.required<ElementRef<HTMLButtonElement>>('spinButton');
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
  protected readonly slices = computed(() => buildSlices(this.store.options()));
  /** The theme in effect: the saved preference, or the system's when that is "system". */
  protected readonly resolvedTheme = computed(() => {
    const theme = this.store.theme();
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
    if (!this.dropRepeatClick(event)) this.store.remove(label);
  }

  protected clear(event: MouseEvent): void {
    if (!this.dropRepeatClick(event)) this.store.clear();
  }

  protected clearHistory(event: MouseEvent): void {
    if (!this.dropRepeatClick(event)) this.store.clearHistory();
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
    if (isTheme(value)) this.store.setTheme(value);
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

  /** There is no undo here. Focus must not stay on the button either: the next Space would press it, not spin. */
  private dropRepeatClick(event: MouseEvent): boolean {
    if (!isRepeatClick(event)) return false;
    (event.currentTarget as HTMLElement).blur();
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
