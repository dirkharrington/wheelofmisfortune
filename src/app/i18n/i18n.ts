import { Injectable, computed, inject } from '@angular/core';
import { LANGUAGES, type Language, chooseLanguage } from '../domain/language';
import { PLATFORM } from '../platform/platform';
import { SettingsStore } from '../settings/settings.store';
import { MESSAGES } from './messages';

/** The language shown, and its texts (ADR 0011). */
@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly platform = inject(PLATFORM);
  /** Read once: another order in the browser counts from the next start. */
  private readonly preferred = this.platform.languages();
  /** Null in another site's frame: the choice is in storage, which a framed page leaves alone (ADR 0008). */
  private readonly settingsStore = this.platform.isFramed() ? null : inject(SettingsStore);

  /** What is shown, never 'system'. */
  readonly language = computed<Language>(() =>
    chooseLanguage(
      this.settingsStore?.settings().language ?? 'system',
      this.preferred,
      LANGUAGES,
      'en',
    ),
  );
  readonly t = computed(() => MESSAGES[this.language()]);
}
