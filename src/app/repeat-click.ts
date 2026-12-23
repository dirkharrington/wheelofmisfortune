/**
 * True for the second click of a double-click. The first one can move or change what is under the pointer, so the second
 * must not act on whatever is there now. Keyboard presses have detail 0.
 */
export function isRepeatClick(event: MouseEvent): boolean {
  return event.detail > 1;
}

/** For a submit button or a checkbox: stops the second click from submitting the form or changing the box again. */
export function ignoreRepeatClick(event: MouseEvent): void {
  if (isRepeatClick(event)) event.preventDefault();
}

/**
 * For a button that removes something: the second click must not act on what moved under the pointer. Focus goes to the
 * panel's Undo, or leaves the button: kept there, the next Space would press it, not spin.
 */
export function dropRepeatClick(
  event: MouseEvent,
  undoButton: { nativeElement: HTMLButtonElement } | undefined,
): boolean {
  if (!isRepeatClick(event)) return false;
  if (undoButton) undoButton.nativeElement.focus();
  else (event.currentTarget as HTMLElement).blur();
  return true;
}
