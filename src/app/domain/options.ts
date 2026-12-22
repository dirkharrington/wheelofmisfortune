/** Most options a wheel can hold. */
export const MAX_OPTIONS = 24;
/** Longest label, in code points, after normalisation. */
export const MAX_LABEL_LENGTH = 40;
/** Longest input the option bar accepts, in UTF-16 code units. Checked first, in O(1). */
export const MAX_INPUT_CODE_UNITS = 400;

export type AddError =
  'empty' | 'input-too-long' | 'label-too-long' | 'duplicate' | 'too-many' | 'spinning';

export type AddResult = { ok: true; labels: readonly string[] } | { ok: false; error: AddError };

export const ADD_ERROR_MESSAGES: Readonly<Record<AddError, string>> = {
  empty: 'Type an option first.',
  'input-too-long': `That's too much text at once (${String(MAX_INPUT_CODE_UNITS)} characters at most).`,
  'label-too-long': `Each option can be ${String(MAX_LABEL_LENGTH)} characters at most.`,
  duplicate: 'That option is already on the wheel.',
  'too-many': `The wheel holds ${String(MAX_OPTIONS)} options at most.`,
  spinning: 'Wait for the wheel to stop.',
};

/** Most UTF-16 code units a valid label or name can have. Checked first: normalising a huge string is slow. */
export const MAX_LABEL_CODE_UNITS = 2 * MAX_LABEL_LENGTH;

const CONTROL_CHARACTERS = /\p{Cc}/gu;
const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069\u200E\u200F]/gu;
const WHITESPACE_RUNS = /\s+/gu;

/** Without control or bidi characters, inner whitespace collapsed to one space, trimmed, then NFC. */
export function normalizeLabel(raw: string): string {
  // NFC goes last: dropping a character can leave a letter and its accent next to each other.
  return raw
    .replace(CONTROL_CHARACTERS, ' ')
    .replace(BIDI_CONTROLS, '')
    .replace(WHITESPACE_RUNS, ' ')
    .trim()
    .normalize('NFC');
}

export function codePointLength(text: string): number {
  return Array.from(text).length;
}

/** The key two labels are compared by: "Dishes" and "dishes" are duplicates. */
export function foldKey(label: string): string {
  return label.toLowerCase();
}

/** True for an already-normalised label of 1 to MAX_LABEL_LENGTH code points with no comma. */
export function isValidLabel(label: string): boolean {
  return (
    label.length > 0 &&
    label.length <= MAX_LABEL_CODE_UNITS &&
    label === normalizeLabel(label) &&
    !label.includes(',') &&
    codePointLength(label) <= MAX_LABEL_LENGTH
  );
}

/**
 * Parses the option bar's input: one option, or several separated by commas. Blank parts are skipped.
 * Fails as a whole (adds nothing) if any part is too long or a duplicate, or the wheel would overflow.
 */
export function parseOptions(input: string, existing: readonly string[]): AddResult {
  if (input.length > MAX_INPUT_CODE_UNITS) return { ok: false, error: 'input-too-long' };
  const parts = input
    .split(',')
    .map(normalizeLabel)
    .filter((part) => part.length > 0);
  if (parts.length === 0) return { ok: false, error: 'empty' };

  const seen = new Set(existing.map(foldKey));
  for (const part of parts) {
    if (codePointLength(part) > MAX_LABEL_LENGTH) return { ok: false, error: 'label-too-long' };
    const key = foldKey(part);
    if (seen.has(key)) return { ok: false, error: 'duplicate' };
    seen.add(key);
  }
  if (existing.length + parts.length > MAX_OPTIONS) return { ok: false, error: 'too-many' };
  return { ok: true, labels: parts };
}
