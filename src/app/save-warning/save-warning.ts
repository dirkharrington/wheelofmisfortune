import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { I18n } from '../i18n/i18n';
import { WheelStore } from '../wheel/wheel.store';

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
  private readonly t = inject(I18n).t;
  /** Filled in after the first render: a live region that starts with its text is not announced. */
  private readonly rendered = signal(false);
  protected readonly text = computed(() => {
    const saving = this.store.saving();
    return !this.rendered() || saving === 'ok' ? '' : this.t().saveWarning[saving];
  });

  constructor() {
    afterNextRender(() => {
      this.rendered.set(true);
    });
  }
}
