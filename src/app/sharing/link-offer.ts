import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  type OnDestroy,
  type OnInit,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { WheelOption } from '../domain/options';
import { LINK_PREFIX, readLink } from '../domain/portable';
import { I18n } from '../i18n/i18n';
import type { Say } from '../i18n/messages';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { PLATFORM } from '../platform/platform';
import { isRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';

/** How long the buttons stay off after an offer appears (ADR 0007). */
export const SWAP_PAUSE_MS = 1000;

/**
 * A wheel from a link, shown as plain text until the person says which to keep. A link is written by anyone, so nothing
 * changes before a click.
 */
@Component({
  selector: 'wom-link-offer',
  templateUrl: './link-offer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'link-offer-slot', '[class.is-empty]': '!open() && refusal() === null' },
})
export class LinkOffer implements OnInit, OnDestroy {
  /** The person answered: true to use the wheel from the link. */
  readonly answered = output<boolean>();

  private readonly platform = inject(PLATFORM);
  private readonly injector = inject(Injector);
  private readonly store = inject(WheelStore);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private cancelPause: (() => void) | null = null;
  private unsubscribe: (() => void) | null = null;

  private readonly offered = signal<readonly WheelOption[] | null>(null);
  /** True while a question is open. */
  readonly open = computed(() => this.offered() !== null);
  protected readonly t = inject(I18n).t;
  protected readonly refusal = signal<Say | null>(null);
  protected readonly paused = signal(false);
  protected readonly spinning = this.store.spinning;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;

  /** Each option with its weight and its share of the wheel, in per cent. */
  protected readonly rows = computed(() => {
    const options = this.offered();
    if (options === null) return null;
    const total = options.reduce((sum, option) => sum + option.weight, 0);
    return options.map(({ label, weight }) => ({
      label,
      weight,
      // 0 only for less than one, which the text then says.
      percent: weight * 100 < total ? 0 : Math.round((weight / total) * 100),
    }));
  });

  ngOnInit(): void {
    this.unsubscribe = this.platform.onFragmentChange(() => {
      this.read();
    });
    // After the first render, so that the live region exists before a refusal is put into it.
    afterNextRender(
      () => {
        this.read();
      },
      { injector: this.injector },
    );
  }

  /** Gives focus to the question. */
  focus(): void {
    this.heading()?.nativeElement.focus();
  }

  ngOnDestroy(): void {
    this.unsubscribe?.();
    this.cancelPause?.();
  }

  protected use(event: MouseEvent): void {
    const options = this.offered();
    if (isRepeatClick(event) || options === null) return;
    // False while the wheel spins: the offer stays.
    if (!this.store.replaceOptions(options, true)) return;
    this.close(true);
  }

  protected keep(event: MouseEvent): void {
    if (!isRepeatClick(event)) this.close(false);
  }

  private close(used: boolean): void {
    this.offered.set(null);
    this.refusal.set(null);
    this.clear();
    this.answered.emit(used);
  }

  /** Only ever our own: another `#` part may have come since, and is left alone. */
  private clear(): void {
    if (this.platform.readFragment().startsWith(LINK_PREFIX)) this.platform.clearFragment();
  }

  private read(): void {
    const result = readLink(this.platform.readFragment());
    if (result === null) return;
    if (!result.ok) {
      const { error } = result;
      this.refusal.set((t) => t.offer.refused(t.portableErrors[error]));
      this.clear();
      return;
    }
    this.refusal.set(null);
    this.offered.set(result.options);
    this.pause();
    afterNextRender(
      () => {
        this.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * A page that opened this one can put another offer under the pointer just before a click, by changing the `#` part or
   * by loading the page again. After a load nothing tells the two apart, so no offer takes a click for a moment.
   */
  private pause(): void {
    this.cancelPause?.();
    this.paused.set(true);
    this.cancelPause = this.platform.setTimer(() => {
      this.paused.set(false);
    }, SWAP_PAUSE_MS);
  }
}
