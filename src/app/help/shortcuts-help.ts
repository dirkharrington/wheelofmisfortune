import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../i18n/i18n';
import { ignoreKeyRepeat } from '../ignore-key-repeat';

/**
 * The list of shortcuts, in a modal dialog: the browser makes everything behind it inert. Where focus goes afterwards
 * belongs to the parent.
 */
@Component({
  selector: 'wom-shortcuts-help',
  templateUrl: './shortcuts-help.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShortcutsHelp {
  readonly closed = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');
  private readonly state = signal(false);
  readonly isOpen = this.state.asReadonly();

  protected readonly t = inject(I18n).t;
  protected readonly shortcuts = computed(() => Object.values(this.t().help.shortcuts));
  protected readonly ignoreKeyRepeat = ignoreKeyRepeat;

  open(): void {
    this.state.set(true);
    this.dialog().nativeElement.showModal();
    this.closeButton().nativeElement.focus();
  }

  /** False when it wasn't open. */
  close(): boolean {
    if (!this.state()) return false;
    this.state.set(false);
    this.dialog().nativeElement.close();
    this.closed.emit();
    return true;
  }

  /** For when nothing gets the focus next: Safari leaves it on the hidden button, where Space does nothing. */
  dropFocus(): void {
    this.closeButton().nativeElement.blur();
  }

  /** The browser closed it by itself. The news can come after it has been opened again. */
  protected onClose(): void {
    if (!this.dialog().nativeElement.open) this.close();
  }

  /**
   * Esc closes this and nothing else: without stopPropagation it would also leave the presenter view. Close is the only
   * control, so Tab stays on it.
   */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      this.closeButton().nativeElement.focus();
    }
  }
}
