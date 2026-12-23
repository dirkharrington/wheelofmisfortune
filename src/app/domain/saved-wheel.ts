import {
  MAX_INPUT_CODE_UNITS,
  MAX_LABEL_CODE_UNITS,
  MAX_LABEL_LENGTH,
  type WheelOption,
  codePointLength,
  foldKey,
  normalizeLabel,
} from './options';

/** Most wheels that can be saved. */
export const MAX_WHEELS = 10;
/** Longest wheel name, in code points, after normalisation. */
export const MAX_NAME_LENGTH = MAX_LABEL_LENGTH;

export interface SavedWheel {
  readonly name: string;
  readonly options: readonly WheelOption[];
}

export type SaveRuleError = 'empty-name' | 'name-too-long' | 'no-options' | 'full';
export type WheelsError = SaveRuleError | 'exists' | 'missing' | 'spinning' | 'storage';

export const WHEELS_ERROR_MESSAGES: Readonly<Record<WheelsError, string>> = {
  'empty-name': 'Type a name first.',
  'name-too-long': `A name can be ${String(MAX_NAME_LENGTH)} characters at most.`,
  'no-options': 'Add an option to the wheel before saving it.',
  full: `You can keep ${String(MAX_WHEELS)} wheels at most. Delete one first.`,
  exists: 'A wheel with that name is already saved. Nothing was changed.',
  missing: 'That wheel is no longer saved.',
  spinning: 'Wait for the wheel to stop.',
  storage: "Nothing was changed: this browser's storage is blocked or full.",
};

export type SaveCheck =
  { ok: true; name: string; replaces: SavedWheel | null } | { ok: false; error: SaveRuleError };

const VISIBLE_CHARACTER = /[^\p{White_Space}\p{Cc}\p{Default_Ignorable_Code_Point}]/u;

/** True for an already-normalised name of 1 to MAX_NAME_LENGTH code points that shows something. */
export function isValidName(name: string): boolean {
  return (
    name.length <= MAX_LABEL_CODE_UNITS &&
    VISIBLE_CHARACTER.test(name) &&
    name === normalizeLabel(name) &&
    codePointLength(name) <= MAX_NAME_LENGTH
  );
}

/** What saving the options under this name would do, or the first rule it breaks. */
export function checkSave(
  input: string,
  options: readonly WheelOption[],
  wheels: readonly SavedWheel[],
): SaveCheck {
  if (input.length > MAX_INPUT_CODE_UNITS) return { ok: false, error: 'name-too-long' };
  const name = normalizeLabel(input);
  if (!VISIBLE_CHARACTER.test(name)) return { ok: false, error: 'empty-name' };
  if (codePointLength(name) > MAX_NAME_LENGTH) return { ok: false, error: 'name-too-long' };
  if (options.length === 0) return { ok: false, error: 'no-options' };
  const key = foldKey(name);
  const replaces = wheels.find((wheel) => foldKey(wheel.name) === key) ?? null;
  if (replaces === null && wheels.length >= MAX_WHEELS) return { ok: false, error: 'full' };
  return { ok: true, name, replaces };
}
