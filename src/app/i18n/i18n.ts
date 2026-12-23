import { Injectable, signal } from '@angular/core';
import { EN } from './en';
import type { Messages } from './messages';

/** The texts in the language shown (ADR 0011). */
@Injectable({ providedIn: 'root' })
export class I18n {
  readonly t = signal<Messages>(EN).asReadonly();
}
