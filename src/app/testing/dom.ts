/** The text inside a node, with whitespace collapsed and trimmed. */
export function textOf(node: Node): string {
  return [...node.childNodes]
    .map((child) => (child.nodeType === Node.TEXT_NODE ? child.nodeValue : textOf(child)))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The value, or a test failure when it is null (as from querySelector). */
export function required<T>(value: T | null, what = 'element'): T {
  if (value === null) throw new Error(`Expected ${what} to exist`);
  return value;
}
