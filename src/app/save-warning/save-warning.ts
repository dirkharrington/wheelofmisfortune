import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { WheelStore } from '../wheel/wheel.store';

const WARNINGS = {
  ok: '',
  unreadable:
    "Your saved options can't be read, so changes here aren't kept. Reload the page to try again.",
  failed: "Changes can't be saved: this browser's storage is blocked or full.",
} as const;

/** Says, in a live region of its own, when changes to the wheel aren't being kept (ADR 0006). */
@Component({
  selector: 'wom-save-warning',
  template: '{{ text() }}',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'save-warning',
    role: 'status',
    'aria-live': 'polite',
    '[class.is-empty]': "text() === ''",
  },
})
export class SaveWarning {
  private readonly store = inject(WheelStore);
  /** Filled in after the first render: a live region that starts with its text is not announced. */
  private readonly rendered = signal(false);
  protected readonly text = computed(() => (this.rendered() ? WARNINGS[this.store.saving()] : ''));

  constructor() {
    afterNextRender(() => {
      this.rendered.set(true);
    });
  }
}
