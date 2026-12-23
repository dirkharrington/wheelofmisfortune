import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { SavedWheel } from '../domain/saved-wheel';
import { I18n } from '../i18n/i18n';
import { isRepeatClick } from '../repeat-click';
import { ignoreKeyRepeat } from '../ignore-key-repeat';

export interface PreviewItem {
  wheel: SavedWheel;
  action: 'add' | 'replace';
}

/** What a file would change, every option and weight included, before the person says yes (ADR 0007). */
@Component({
  selector: 'wom-import-preview',
  templateUrl: './import-preview.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportPreview {
  readonly items = input.required<readonly PreviewItem[]>();
  /** Names of wheels in the file that are already saved just as they are. */
  readonly unchanged = input.required<readonly string[]>();
  readonly busy = input.required<boolean>();
  readonly confirmed = output();
  readonly cancelled = output();

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly t = inject(I18n).t;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;

  /** Focus goes to the question, never to a button. */
  focus(): void {
    this.heading().nativeElement.focus();
  }

  protected confirm(event: MouseEvent): void {
    if (!isRepeatClick(event)) this.confirmed.emit();
  }

  protected cancel(event: Event): void {
    if (event instanceof MouseEvent && isRepeatClick(event)) return;
    this.cancelled.emit();
  }
}
