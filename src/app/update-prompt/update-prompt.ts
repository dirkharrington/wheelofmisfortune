import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  DestroyRef,
} from '@angular/core';
import { ignoreKeyRepeat } from '../ignore-key-repeat';
import { PLATFORM } from '../platform/platform';
import { isRepeatClick } from '../repeat-click';
import { SWAP_PAUSE_MS } from '../sharing/link-offer';
import { WheelStore } from '../wheel/wheel.store';

/**
 * Says that a new version is installed, and loads it only on a click (ADR 0009). It lies over the page, so nothing moves
 * when it arrives, and its buttons are off for a moment, so that a click already on its way does nothing.
 */
@Component({
  selector: 'wom-update-prompt',
  templateUrl: './update-prompt.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'update-slot' },
})
export class UpdatePrompt {
  /**
   * The prompt waits while something else has the page: the presenter view, whose full screen a reload would end; a link's
   * question, which on a phone it would cover (ADR 0007); the shortcuts help, behind which its pause would run out unseen.
   */
  readonly held = input(false);
  /** Later was chosen and focus would fall to the page: the parent says where it goes. */
  readonly dismissed = output();

  private readonly platform = inject(PLATFORM);
  private readonly store = inject(WheelStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly ready = signal(false);

  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;
  protected readonly shown = computed(() => this.ready() && !this.held());
  protected readonly spinning = this.store.spinning;
  protected readonly paused = signal(true);
  protected readonly failed = signal(false);
  /** Set once, when the prompt first shows, so that it is read out once. */
  protected readonly news = signal('');
  /** What a reload would cost, which depends on whether this browser is keeping anything. */
  protected readonly warning = computed(() =>
    this.store.saving() === 'ok'
      ? 'Reloading loses Undo, anything typed or open, and any draw or teams on screen. What this browser has saved stays.'
      : "Your changes aren't being saved, so reloading loses them, along with Undo and anything typed or open.",
  );

  /** Listens for as long as the prompt exists. A field, so that there is no constructor (coverage counts its metadata). */
  protected readonly listening = inject(DestroyRef).onDestroy(
    this.platform.onUpdateReady(() => {
      this.ready.set(true);
    }),
  );
  /** Each time it shows, the buttons start off; the first time, it is read out. */
  protected readonly onShow = effect((onCleanup) => {
    if (!this.shown()) return;
    untracked(() => {
      if (this.news() === '') {
        this.news.set(`A new version of Wheel of Misfortune is ready. ${this.warning()}`);
      }
      this.paused.set(true);
      onCleanup(
        this.platform.setTimer(() => {
          this.paused.set(false);
        }, SWAP_PAUSE_MS),
      );
    });
  });

  protected reload(event: MouseEvent): void {
    if (isRepeatClick(event) || this.spinning()) return;
    this.failed.set(!this.platform.reload());
  }

  /** Hidden until the next new version. The next visit gets this one anyway. */
  protected later(event: MouseEvent): void {
    if (isRepeatClick(event)) return;
    const focused = this.host.ownerDocument.activeElement;
    const lost = focused === this.host.ownerDocument.body || this.host.contains(focused);
    this.ready.set(false);
    this.failed.set(false);
    this.news.set('');
    if (lost) this.dismissed.emit();
  }
}
