import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { describeOption } from '../describe-option';
import {
  ADD_ERROR_MESSAGES,
  LINE_BREAK,
  MAX_LIST_CODE_UNITS,
  parseOptions,
} from '../domain/options';
import { ignoreRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';

/**
 * Pasted text as it goes into the one-line field: a list of lines becomes a comma-separated one, without the blank lines,
 * and kept apart from what is around it. Null when the browser's own paste does the same.
 */
function asList(pasted: string, before: string, after: string): string | null {
  const lines = pasted.split(LINE_BREAK);
  const filled = lines.map((line) => line.trim()).filter((line) => line !== '');
  if (lines.length === 1 || filled.length === 0) return null;
  const list = filled.join(', ');
  if (filled.length === 1) return list;
  const start = before.trim() === '' || before.trimEnd().endsWith(',') ? '' : ', ';
  const end = after.trim() === '' || after.trimStart().startsWith(',') ? '' : ', ';
  return `${start}${list}${end}`;
}

/** The option bar: type one option or several (comma-separated), or paste a list, and press Enter. */
@Component({
  selector: 'wom-command-bar',
  templateUrl: './command-bar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandBar {
  private readonly store = inject(WheelStore);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly ignoreRepeatClick = ignoreRepeatClick;
  protected readonly value = signal('');
  /** The outcome of the last submit; cleared as soon as the user types. */
  private readonly outcome = signal<{ text: string; error: boolean } | null>(null);

  /** What Enter would do with the current text, or the outcome of the last submit. */
  protected readonly status = computed(() => {
    const outcome = this.outcome();
    if (outcome !== null) return outcome;
    const value = this.value();
    if (value.trim() === '') return { text: '', error: false };
    const result = parseOptions(value, this.store.options());
    return result.ok
      ? {
          text: `Press Enter to add ${result.options.map(describeOption).join(', ')}.`,
          error: false,
        }
      : { text: ADD_ERROR_MESSAGES[result.error], error: true };
  });

  focus(): void {
    this.field().nativeElement.focus();
  }

  protected onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
    this.outcome.set(null);
  }

  /** A list is put in by hand, as a one-line field would run its lines together. A paste that is too long stays out. */
  protected onPaste(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text/plain') ?? '';
    const field = this.field().nativeElement;
    const { value } = field;
    const start = Number(field.selectionStart);
    const end = Number(field.selectionEnd);
    const list = asList(pasted, value.slice(0, start), value.slice(end));
    const length = value.length - (end - start) + (list ?? pasted).length;
    if (length > MAX_LIST_CODE_UNITS) {
      event.preventDefault();
      const text = `${ADD_ERROR_MESSAGES['input-too-long']} Nothing was pasted.`;
      this.outcome.set({ text, error: true });
    } else if (list !== null) {
      event.preventDefault();
      field.setRangeText(list, start, end, 'end');
      this.value.set(field.value);
      this.outcome.set(null);
    }
  }

  protected onEscape(): void {
    this.empty();
    this.outcome.set(null);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const result = this.store.add(this.value());
    if (result.ok) {
      this.empty();
      const count = result.options.length;
      this.outcome.set({
        text:
          count === 1
            ? `Added ${result.options.map(describeOption).join(', ')}.`
            : `Added ${String(count)} options.`,
        error: false,
      });
    } else {
      this.outcome.set({ text: ADD_ERROR_MESSAGES[result.error], error: true });
    }
  }

  /**
   * The field is emptied directly as well: after typing and submitting within one frame, the signal goes from '' to ''
   * between two renders, and the binding would leave the text where it is.
   */
  private empty(): void {
    this.value.set('');
    this.field().nativeElement.value = '';
  }
}
