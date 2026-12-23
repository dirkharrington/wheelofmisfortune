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
import { ADD_ERROR_MESSAGES, MAX_INPUT_CODE_UNITS, parseOptions } from '../domain/options';
import { ignoreRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';

/** The option bar: type one option or several (comma-separated) and press Enter. */
@Component({
  selector: 'wom-command-bar',
  templateUrl: './command-bar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandBar {
  private readonly store = inject(WheelStore);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly ignoreRepeatClick = ignoreRepeatClick;
  protected readonly maxLength = MAX_INPUT_CODE_UNITS;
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

  protected onEscape(): void {
    this.value.set('');
    this.outcome.set(null);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const result = this.store.add(this.value());
    if (result.ok) {
      this.value.set('');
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
}
