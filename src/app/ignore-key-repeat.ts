/** A held Enter would go on to press whatever takes focus next, so only its first keydown counts (ADR 0005). */
export function ignoreKeyRepeat(event: KeyboardEvent): void {
  if (event.repeat && event.key === 'Enter') event.preventDefault();
}
