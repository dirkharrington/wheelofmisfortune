import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { PLATFORM } from '../platform/platform';

/**
 * Whether the presenter view is on. It is a state of the app, and full screen is an extra that follows it (ADR 0009):
 * the browser may refuse, answer late, or leave full screen by itself.
 */
@Injectable()
export class Presenter {
  private readonly platform = inject(PLATFORM);
  private readonly state = signal(false);
  /** Our own requests to leave full screen that the browser hasn't answered yet. */
  private leaving = 0;

  readonly on = this.state.asReadonly();
  private takesExit: (() => boolean) | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(
      this.platform.onFullScreenChange((full) => {
        this.changed(full);
      }),
    );
  }

  /**
   * Something on top of the view can take the browser's exit from full screen for itself, and the view then stays: the
   * Esc was meant for it. `takes` answers true when it did.
   */
  coverWith(takes: () => boolean): () => boolean {
    this.takesExit = takes;
    return takes;
  }

  /** Call from a click or key handler, or the browser refuses full screen. */
  enter(): void {
    this.state.set(true);
    void this.platform.setFullScreen(true).then((entered) => {
      // The person left while the browser was still making up its mind.
      if (entered && !this.state()) this.exit();
    });
  }

  leave(): void {
    if (!this.state()) return;
    this.state.set(false);
    this.exit();
  }

  private exit(): void {
    this.leaving += 1;
    void this.platform.setFullScreen(false).then(() => {
      this.leaving -= 1;
    });
  }

  private changed(full: boolean): void {
    if (full) {
      if (!this.state()) this.exit();
    } else if (this.leaving === 0 && this.takesExit?.() !== true) {
      // Out of full screen without being asked, as after Esc: the view goes too. While a request of ours is open, the
      // news is about that one, even if the view is on again by now.
      this.leave();
    }
  }
}
