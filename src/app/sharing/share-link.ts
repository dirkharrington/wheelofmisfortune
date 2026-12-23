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
import { type WheelOption, activeOptions } from '../domain/options';
import { writeLink } from '../domain/portable';
import { QUIET_ZONE, encodeQr, qrPath } from '../domain/qr';
import { I18n } from '../i18n/i18n';
import type { Say } from '../i18n/messages';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { PLATFORM } from '../platform/platform';
import { isRepeatClick } from '../repeat-click';
import { WheelStore } from '../wheel/wheel.store';

/** The widest the code is drawn, and the narrowest a module may be, in CSS pixels (ADR 0010). */
const MAX_DRAWING_PX = 272;
const MIN_MODULE_PX = 2;

interface Outcome {
  say: Say;
  error: boolean;
  /** The link to copy by hand, when the browser refused. */
  address: string;
  /** Only read out: what it says can be seen. */
  quiet: boolean;
  /** The options it was said about. */
  of: readonly WheelOption[];
}

interface Drawing {
  path: string;
  /** Modules on a side, the quiet zone included, and the same in CSS pixels. */
  modules: number;
  width: number;
  leftOut: boolean;
  /** The options it was made of. */
  of: readonly WheelOption[];
}

/**
 * Gives the wheel on screen away, as a link to copy or a QR code of it. The clipboard is only ever written, and only on a
 * click.
 */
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
  private readonly drawing = signal<Drawing | null>(null);

  protected readonly t = inject(I18n).t;
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  /** What was last said, while the options are still the ones it was about. */
  protected readonly shown = computed(() => {
    const outcome = this.outcome();
    return outcome?.of === this.store.options()
      ? { ...outcome, text: outcome.say(this.t()) }
      : null;
  });
  /** The code, only while it is of the options on screen, so that a stale one is never there to scan. */
  protected readonly code = computed(() => {
    const drawing = this.drawing();
    return drawing?.of === this.store.options() ? drawing : null;
  });

  protected async copy(event: MouseEvent): Promise<void> {
    if (!this.press(event)) return;
    const of = this.store.options();
    const address = this.addressOf(of);
    if (address === null) return;
    if (await this.platform.copyText(address)) {
      const leftOut = activeOptions(of).length < of.length;
      this.say(of, (t) => t.share.copied(leftOut));
      return;
    }
    this.say(of, (t) => t.share.copyRefused, {
      error: true,
      address,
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

  protected toggleCode(event: MouseEvent): void {
    if (!this.press(event)) return;
    if (this.code() !== null) {
      this.drawing.set(null);
      if (this.shown()?.quiet) this.outcome.set(null);
      return;
    }
    const of = this.store.options();
    const address = this.addressOf(of);
    if (address === null) return;
    const code = encodeQr(address);
    if (code === null) {
      this.say(of, (t) => t.share.codeTooBig, { error: true });
      return;
    }
    const modules = code.size + 2 * QUIET_ZONE;
    // A whole number of pixels for each module, so that no edge falls within one.
    const width = modules * Math.max(MIN_MODULE_PX, Math.floor(MAX_DRAWING_PX / modules));
    const leftOut = activeOptions(of).length < of.length;
    this.drawing.set({ path: qrPath(code), modules, width, leftOut, of });
    this.say(of, (t) => t.share.codeShown(leftOut), {
      quiet: true,
    });
  }

  /** False for the second click of a double-click. */
  private press(event: MouseEvent): boolean {
    if (isRepeatClick(event)) return false;
    // Safari doesn't focus a clicked button, and focus left on the page body would let Space spin.
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    return true;
  }

  /** The address that is copied and drawn. Null when there is none to give, which is then said. */
  private addressOf(of: readonly WheelOption[]): string | null {
    const link = writeLink(of);
    if (link.ok) return `${this.platform.pageAddress()}${link.fragment}`;
    this.say(of, (t) => (link.error === 'no-options' ? t.share.noOptions : t.share.hidden), {
      error: true,
    });
    return null;
  }

  private say(
    of: readonly WheelOption[],
    say: Say,
    { error = false, address = '', quiet = false } = {},
  ): void {
    this.outcome.set({ say, error, address, quiet, of });
  }
}
