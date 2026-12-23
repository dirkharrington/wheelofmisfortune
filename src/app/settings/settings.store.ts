import { Injectable, inject, signal } from '@angular/core';
import type { Settings } from '../domain/settings';
import { PLATFORM } from '../platform/platform';
import { readSettings, writeSetting } from '../storage/settings-storage';

/** The person's settings, apart from the wheel so that one doesn't overwrite the other (ADR 0006). */
@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly platform = inject(PLATFORM);
  private readonly settingsState = signal(readSettings(this.platform.storage));

  readonly settings = this.settingsState.asReadonly();

  set(change: Partial<Settings>): void {
    this.settingsState.update((settings) => ({ ...settings, ...change }));
    writeSetting(this.platform.storage, change);
  }
}
