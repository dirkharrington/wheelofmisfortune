import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommandBar } from './command-bar/command-bar';
import { MAX_OPTIONS } from './domain/options';
import { buildSlices } from './domain/wheel-geometry';
import { PLATFORM } from './platform/platform';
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
  imports: [Wheel, CommandBar],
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
  private readonly commandBar = viewChild.required(CommandBar);
  private readonly systemDark = signal(this.platform.prefersDark());
  private readonly timeFormat = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });

  protected readonly maxOptions = MAX_OPTIONS;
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

  protected spin(): void {
    this.store.spin();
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
