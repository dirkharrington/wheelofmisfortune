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
import { LINE_BREAK, MAX_LIST_CODE_UNITS, parseOptions } from '../domain/options';
import { I18n } from '../i18n/i18n';
import { LIMITS, type Say, sayAddError } from '../i18n/messages';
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

  protected readonly t = inject(I18n).t;
  protected readonly ignoreRepeatClick = ignoreRepeatClick;
  protected readonly value = signal('');
  /** The outcome of the last submit; cleared as soon as the user types. */
  private readonly outcome = signal<{ say: Say; error: boolean } | null>(null);

  /** What Enter would do with the current text, or the outcome of the last submit. */
  protected readonly status = computed(() => {
    const t = this.t();
    const outcome = this.outcome();
    if (outcome !== null) return { text: outcome.say(t), error: outcome.error };
    const value = this.value();
    if (value.trim() === '') return { text: '', error: false };
    const result = parseOptions(value, this.store.options());
    return result.ok
      ? {
          text: t.bar.willAdd(result.options.map((option) => describeOption(t, option))),
          error: false,
        }
      : { text: sayAddError(result.error)(t), error: true };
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
      this.outcome.set({ say: (t) => t.bar.pasteTooLong(LIMITS), error: true });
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
      const [first, ...more] = result.options;
      this.outcome.set({
        say: (t) =>
          first !== undefined && more.length === 0
            ? t.bar.addedOne(describeOption(t, first))
            : t.bar.addedSeveral(result.options.length),
        error: false,
      });
    } else {
      this.outcome.set({ say: sayAddError(result.error), error: true });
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
