import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { type WheelOption, sameOptions } from '../domain/options';
import { drawMany } from '../domain/random';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { PLATFORM } from '../platform/platform';
import { isRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';

/** One draw, as it came out. Kept in memory only, and apart from the spins. */
interface Drawn {
  /** Counts up, so that drawing the same again is still told apart. */
  number: number;
  /** What was on the wheel when it was drawn. */
  of: readonly WheelOption[];
  labels: readonly string[];
}

interface Copy {
  of: Drawn;
  text: string;
  error: boolean;
  /** The text to copy by hand, when the browser refused. */
  byHand: string;
}

/** Draws several options at once from what is on the wheel. */
@Component({
  selector: 'wom-draws',
  templateUrl: './draws.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Draws {
  protected readonly store = inject(WheelStore);
  private readonly platform = inject(PLATFORM);
  private readonly injector = inject(Injector);
  private readonly field = viewChild<ElementRef<HTMLTextAreaElement>>('field');
  /** How many to draw; null for all of them. Kept when there are fewer for a while. */
  private readonly chosen = signal<number | null>(null);
  private readonly copied = signal<Copy | null>(null);
  protected readonly drawn = signal<Drawn | null>(null);

  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  protected readonly total = computed(() => this.store.active().length);
  /** The counts short of all of them. */
  protected readonly counts = computed(() =>
    Array.from({ length: Math.max(this.total() - 1, 0) }, (_, i) => i + 1),
  );
  protected readonly count = computed(() => Math.min(this.chosen() ?? this.total(), this.total()));
  /** More were asked for than there are now. */
  protected readonly short = computed(() => (this.chosen() ?? 0) > this.total());
  protected readonly ready = computed(() => !this.store.spinning() && this.total() >= 2);
  protected readonly outdated = computed(() => {
    const drawn = this.drawn();
    return drawn !== null && !sameOptions(drawn.of, this.store.active());
  });
  protected readonly copy = computed(() => {
    const copy = this.copied();
    return copy?.of === this.drawn() ? copy : null;
  });

  protected onCountChange(event: Event): void {
    const count = Number((event.target as HTMLSelectElement).value);
    this.chosen.set(count > 0 ? count : null);
  }

  protected draw(event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    this.focus(event);
    const of = this.store.active();
    const order = drawMany(
      of.map((option) => option.weight),
      this.count(),
      this.platform.fillRandom,
    );
    this.drawn.set({
      number: (this.drawn()?.number ?? 0) + 1,
      of,
      labels: order.flatMap((i) => of.slice(i, i + 1)).map((option) => option.label),
    });
  }

  protected async copyResult(event: MouseEvent, drawn: Drawn): Promise<void> {
    if (isRepeatClick(event)) return;
    this.focus(event);
    const text = drawn.labels.map((label, i) => `${String(i + 1)}. ${label}`).join('\n');
    if (await this.platform.copyText(text)) {
      this.copied.set({ of: drawn, text: 'Result copied.', error: false, byHand: '' });
      return;
    }
    this.copied.set({
      of: drawn,
      text: "This browser didn't allow copying. Copy the text below.",
      error: true,
      byHand: text,
    });
    afterNextRender(
      () => {
        const field = this.field()?.nativeElement;
        field?.focus();
        field?.select();
      },
      { injector: this.injector },
    );
  }

  /** Safari doesn't focus a clicked button, and focus left on the page body would let Space spin. */
  private focus(event: MouseEvent): void {
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
  }
}
