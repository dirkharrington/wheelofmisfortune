import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Board } from './board/board';
import { I18n } from './i18n/i18n';
import { PLATFORM } from './platform/platform';
import { SettingsStore } from './settings/settings.store';
import { retireOldKeys } from './storage/old-keys';
import { dropStaleResults } from './storage/persisted-state';

/**
 * The root. Inside another site's frame it shows only the name and a way out, and creates nothing that reads storage or
 * listens for keys (ADR 0008).
 */
@Component({
  selector: 'wom-root',
  imports: [Board],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app',
    '[attr.data-theme]': 'resolvedTheme()',
    '[attr.data-palette]': 'palette()',
  },
})
export class App {
  private readonly platform = inject(PLATFORM);
  protected readonly framed = this.platform.isFramed();
  /** Null when framed: the saved theme is in storage, which a framed page leaves alone. */
  private readonly settingsStore = this.framed ? null : this.start();
  /** Created after start(), as it reads the settings. */
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  private readonly systemDark = signal(this.platform.prefersDark());

  /** The theme in effect: the saved preference, or the system's when that is "system". */
  protected readonly resolvedTheme = computed(() => {
    const theme = this.settingsStore?.settings().theme ?? 'system';
    if (theme !== 'system') return theme;
    return this.systemDark() ? 'dark' : 'light';
  });

  protected readonly palette = computed(() => this.settingsStore?.settings().palette ?? 'classic');

  protected readonly pageLanguage = effect(() => {
    this.platform.setPageLanguage(this.i18n.language());
  });

  /** The old keys and stale results are dealt with before anything reads storage (ADR 0006, 0010). */
  private start(): SettingsStore {
    retireOldKeys(this.platform.storage);
    dropStaleResults(this.platform.storage);
    return inject(SettingsStore);
  }

  constructor() {
    const unsubscribe = this.platform.onColorSchemeChange(() => {
      this.systemDark.set(this.platform.prefersDark());
    });
    inject(DestroyRef).onDestroy(unsubscribe);
  }
}
