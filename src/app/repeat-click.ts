/**
 * True for the second click of a double-click. The first one can move or change what is under the pointer, so the second
 * must not act on whatever is there now. Keyboard presses have detail 0.
 */
export function isRepeatClick(event: MouseEvent): boolean {
  return event.detail > 1;
}

/** For a submit button: stops the second click from submitting the form again. */
export function ignoreRepeatClick(event: MouseEvent): void {
  if (isRepeatClick(event)) event.preventDefault();
}
