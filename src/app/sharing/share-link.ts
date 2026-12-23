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
import type { WheelOption } from '../domain/options';
import { writeLink } from '../domain/portable';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { PLATFORM } from '../platform/platform';
import { isRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';

interface Outcome {
  text: string;
  error: boolean;
  /** The link to copy by hand, when the browser refused. */
  address: string;
  /** The options it was said about. */
  of: readonly WheelOption[];
}

/** Copies a link to the wheel on screen. The clipboard is only ever written, and only on a click. */
@Component({
  selector: 'wom-share-link',
  templateUrl: './share-link.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShareLink {
  private readonly platform = inject(PLATFORM);
  private readonly injector = inject(Injector);
  private readonly store = inject(WheelStore);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly outcome = signal<Outcome | null>(null);

  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  /** What the last copy said, while the options are still the ones it was about. */
  protected readonly shown = computed(() => {
    const outcome = this.outcome();
    return outcome?.of === this.store.options() ? outcome : null;
  });

  protected async copy(event: MouseEvent): Promise<void> {
    if (isRepeatClick(event)) return;
    // Safari doesn't focus a clicked button, and focus left on the page body would let Space spin.
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    const of = this.store.options();
    const say = (text: string, error: boolean, address = '') => {
      this.outcome.set({ text, error, address, of });
    };
    const link = writeLink(of);
    if (!link.ok) {
      say(
        link.error === 'no-options'
          ? "Add an option that isn't paused, then copy the link."
          : 'An option has a hidden character or nothing to see, so no link was made. Edit or remove it, then try again.',
        true,
      );
      return;
    }
    const address = `${this.platform.pageAddress()}${link.fragment}`;
    if (await this.platform.copyText(address)) {
      const left = of.some((option) => option.paused) ? ' Paused options are left out.' : '';
      say(`Link copied.${left}`, false);
      return;
    }
    say("This browser didn't allow copying. Copy the link below.", true, address);
    afterNextRender(
      () => {
        const field = this.field()?.nativeElement;
        field?.focus();
        field?.select();
      },
      { injector: this.injector },
    );
  }
}
