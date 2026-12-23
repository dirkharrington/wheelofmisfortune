/** Most options a wheel can hold. */
export const MAX_OPTIONS = 24;
/** Longest label, in code points, after normalisation. */
export const MAX_LABEL_LENGTH = 40;
/** Longest input for a name or the edit field, in UTF-16 code units. Checked first, in O(1). */
export const MAX_INPUT_CODE_UNITS = 400;
/** The same for the option bar, which takes a whole list: 24 of the longest options fit. */
export const MAX_LIST_CODE_UNITS = 2400;
/** What ends a line in pasted text. */
export const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/;
/** Largest weight an option can have (ADR 0006). */
export const MAX_WEIGHT = 10;

export interface WheelOption {
  readonly label: string;
  readonly weight: number;
  /** In the list but not on the wheel. */
  readonly paused: boolean;
}

export type AddError =
  | 'empty'
  | 'input-too-long'
  | 'label-too-long'
  | 'duplicate'
  | 'too-many'
  | 'spinning'
  | 'weight-range'
  // Edit only: more than one option typed, or the option has gone.
  | 'several'
  | 'missing';

export type AddResult =
  { ok: true; options: readonly WheelOption[] } | { ok: false; error: AddError };

export type EditResult = { ok: true; option: WheelOption } | { ok: false; error: AddError };

export const ADD_ERROR_MESSAGES: Readonly<Record<AddError, string>> = {
  empty: 'Type an option first.',
  'input-too-long': `That's too much text at once (${String(MAX_LIST_CODE_UNITS)} characters at most).`,
  'label-too-long': `Each option can be ${String(MAX_LABEL_LENGTH)} characters at most.`,
  duplicate: 'That option is already on the wheel.',
  'too-many': `The wheel holds ${String(MAX_OPTIONS)} options at most.`,
  spinning: 'Wait for the wheel to stop.',
  'weight-range': `A weight goes from 1 to ${String(MAX_WEIGHT)}. To keep the number in the name, add x1 after it.`,
  several: "Change one option at a time: a name can't have a comma.",
  missing: 'That option is no longer on the wheel.',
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

const VISIBLE_CHARACTER = /[^\p{White_Space}\p{Cc}\p{Default_Ignorable_Code_Point}]/u;
/** A typed weight: a final space, a lower-case x or a times sign, and digits. */
const TYPED_WEIGHT = /^(.*) [x\u00d7](\d+)$/u;

export function hasVisibleCharacter(text: string): boolean {
  return VISIBLE_CHARACTER.test(text);
}

/**
 * Characters a reader can't see: everything a font may ignore, control and format characters, line separators and the
 * blank braille pattern. The few format characters that are drawn (Arabic number signs and their like) are not hidden.
 */
const HIDDEN_CHARACTER =
  /(?![\u0600-\u0605\u06DD\u070F\u0890\u0891\u08E2\u{110BD}\u{110CD}])[\u{16FE4}\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800\u{13441}\u{13442}\u{1D159}]/u;
/**
 * An emoji that Unicode lists as such, with exactly the selectors, joiners and tags it is listed with. A stray one would
 * make two texts that look the same differ.
 */
const EMOJI = new RegExp(String.raw`\p{RGI_Emoji}`, 'gv');
/** A letter of a script whose spelling uses joiners. In others one would only be hidden. */
const JOINING_LETTER = String.raw`(?=[\p{sc=Arabic}\p{sc=Syriac}\p{sc=Nko}\p{sc=Mandaic}\p{sc=Devanagari}\p{sc=Bengali}\p{sc=Gurmukhi}\p{sc=Gujarati}\p{sc=Oriya}\p{sc=Tamil}\p{sc=Telugu}\p{sc=Kannada}\p{sc=Malayalam}\p{sc=Sinhala}])\p{L}`;
/**
 * What such spelling needs. A non-joiner before a letter of those scripts, after any letter or digit (Persian adds
 * endings to Latin words too). A joiner after such a letter, before another or a mark (Bengali, Sinhala), or at the end
 * of a word after a Malayalam virama (an older spelling) or an Arabic heh (Hijri dates).
 */
const SPELLING_JOINER = new RegExp(
  String.raw`(?<=[\p{L}\p{Nd}]\p{M}*)\u200C(?=${JOINING_LETTER})|(?<=${JOINING_LETTER}\p{M}*)\u200D(?=${JOINING_LETTER}|\p{M})|(?<=[\u0D4D\u0647])\u200D(?![\p{L}\p{M}\u200C\u200D])`,
  'gu',
);

/**
 * True when nothing in the text is hidden but what ordinary text needs (ADR 0007). Pass only text that has already
 * passed a length check.
 */
export function hidesNothing(text: string): boolean {
  // An emoji is put aside as a symbol, so that a joiner next to it doesn't count as being between letters.
  return !HIDDEN_CHARACTER.test(text.replace(EMOJI, '\u25A1').replace(SPELLING_JOINER, ''));
}

/**
 * For files and links, never for stored labels (ADR 0007): a valid label that shows something and hides nothing but
 * what ordinary text needs.
 */
export function isShareableLabel(label: string): boolean {
  return isValidLabel(label) && hasVisibleCharacter(label) && hidesNothing(label);
}

/** The normalised parts of typed text, without the blank ones. */
function typedParts(input: string): string[] {
  return input
    .split(LINE_BREAK)
    .flatMap((line) => line.split(','))
    .map(normalizeLabel)
    .filter((part) => part.length > 0);
}

/**
 * One typed part as an option that isn't paused, or the rule it breaks. `kept` is the label an edit started from:
 * a stored one with nothing visible stays valid.
 */
function typedOption(part: string, kept?: string): WheelOption | AddError {
  const match = TYPED_WEIGHT.exec(part);
  const label = match?.[1] ?? part;
  const weight = Number(match?.[2] ?? 1);
  if (weight < 1 || weight > MAX_WEIGHT) return 'weight-range';
  if (label !== kept && !hasVisibleCharacter(label)) return 'empty';
  if (codePointLength(label) > MAX_LABEL_LENGTH) return 'label-too-long';
  return { label, weight, paused: false };
}

/**
 * Parses the option bar's input: one option, or several separated by commas or line breaks, each with an optional weight. Blank parts
 * are skipped. Fails as a whole (adds nothing) if any part breaks a rule or the wheel would overflow.
 */
export function parseOptions(input: string, existing: readonly WheelOption[]): AddResult {
  if (input.length > MAX_LIST_CODE_UNITS) return { ok: false, error: 'input-too-long' };
  const parts = typedParts(input);
  if (parts.length === 0) return { ok: false, error: 'empty' };

  const seen = new Set(existing.map((option) => foldKey(option.label)));
  const options: WheelOption[] = [];
  for (const part of parts) {
    const option = typedOption(part);
    if (typeof option === 'string') return { ok: false, error: option };
    const key = foldKey(option.label);
    if (seen.has(key)) return { ok: false, error: 'duplicate' };
    seen.add(key);
    options.push(option);
  }
  if (existing.length + options.length > MAX_OPTIONS) return { ok: false, error: 'too-many' };
  return { ok: true, options };
}

/**
 * Parses the edit field for `current`, one of `existing`. No weight typed means 1, `paused` is kept, and the option's
 * own name, in any case, is no duplicate.
 */
export function parseEdit(
  input: string,
  current: WheelOption,
  existing: readonly WheelOption[],
): EditResult {
  // By exact label, as the store looks it up: "dishes" from a loaded wheel isn't the "Dishes" being edited.
  const others = existing.filter((option) => option.label !== current.label);
  if (others.length === existing.length) return { ok: false, error: 'missing' };
  if (input.length > MAX_INPUT_CODE_UNITS) return { ok: false, error: 'input-too-long' };
  const [part, ...more] = typedParts(input);
  if (part === undefined) return { ok: false, error: 'empty' };
  if (more.length > 0) return { ok: false, error: 'several' };
  const option = typedOption(part, current.label);
  if (typeof option === 'string') return { ok: false, error: option };
  const key = foldKey(option.label);
  if (others.some((other) => foldKey(other.label) === key)) {
    return { ok: false, error: 'duplicate' };
  }
  return { ok: true, option: { ...option, paused: current.paused } };
}

/** What to type to get this option. A label that would read as a weight gets an explicit one. */
export function formatOption({ label, weight }: WheelOption): string {
  return weight === 1 && !TYPED_WEIGHT.test(label) ? label : `${label} x${String(weight)}`;
}

export function activeOptions(options: readonly WheelOption[]): readonly WheelOption[] {
  return options.filter((option) => !option.paused);
}

/** Every field, in order. */
export function sameOptions(a: readonly WheelOption[], b: readonly WheelOption[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (option, i) =>
        option.label === b[i]?.label &&
        option.weight === b[i].weight &&
        option.paused === b[i].paused,
    )
  );
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One stored option (option.schema.json), or null. The label is taken as it is, never parsed for a weight. */
function readOption(value: unknown): WheelOption | null {
  if (!isRecord(value)) return null;
  const { label, weight = 1, paused = false } = value;
  if (typeof label !== 'string' || !isValidLabel(label) || typeof paused !== 'boolean') return null;
  if (typeof weight !== 'number' || !Number.isInteger(weight)) return null;
  return weight >= 1 && weight <= MAX_WEIGHT ? { label, weight, paused } : null;
}

/** Stored options, or null when the list breaks any rule (it is then refused as a whole). */
export function readOptions(value: unknown): WheelOption[] | null {
  if (!Array.isArray(value) || value.length > MAX_OPTIONS) return null;
  const seen = new Set<string>();
  const options: WheelOption[] = [];
  for (const item of value) {
    const option = readOption(item);
    if (option === null || seen.has(foldKey(option.label))) return null;
    seen.add(foldKey(option.label));
    options.push(option);
  }
  return options;
}

/** The stored form: weight 1 and paused false are left out. */
export function writeOption({ label, weight, paused }: WheelOption): {
  label: string;
  weight?: number;
  paused?: true;
} {
  return { label, ...(weight === 1 ? {} : { weight }), ...(paused ? { paused } : {}) };
}
