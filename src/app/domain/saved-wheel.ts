import {
  MAX_INPUT_CODE_UNITS,
  MAX_LABEL_CODE_UNITS,
  MAX_LABEL_LENGTH,
  type WheelOption,
  codePointLength,
  foldKey,
  hasVisibleCharacter,
  hidesNothing,
  normalizeLabel,
  sameOptions,
} from './options';

/** Most wheels that can be saved. */
export const MAX_WHEELS = 10;
/** Longest wheel name, in code points, after normalisation. */
export const MAX_NAME_LENGTH = MAX_LABEL_LENGTH;

export interface SavedWheel {
  readonly name: string;
  readonly options: readonly WheelOption[];
  /** Misfortune mode. Absent isn't false: loading such a wheel leaves the mode alone (ADR 0010). */
  readonly eliminate?: boolean;
}

/** Every field the same, an absent mode and a mode that is off not being the same. */
export function sameWheel(a: SavedWheel, b: SavedWheel): boolean {
  return a.name === b.name && a.eliminate === b.eliminate && sameOptions(a.options, b.options);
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

/** True for an already-normalised name of 1 to MAX_NAME_LENGTH code points that shows something. */
export function isValidName(name: string): boolean {
  return (
    name.length <= MAX_LABEL_CODE_UNITS &&
    hasVisibleCharacter(name) &&
    name === normalizeLabel(name) &&
    codePointLength(name) <= MAX_NAME_LENGTH
  );
}

/** For files only (ADR 0007): a valid name that hides nothing, so that it can't pass for another. */
export function isShareableName(name: string): boolean {
  return isValidName(name) && hidesNothing(name);
}

/** What saving the options under this name would do, or the first rule it breaks. */
export function checkSave(
  input: string,
  options: readonly WheelOption[],
  wheels: readonly SavedWheel[],
): SaveCheck {
  if (input.length > MAX_INPUT_CODE_UNITS) return { ok: false, error: 'name-too-long' };
  const name = normalizeLabel(input);
  if (!hasVisibleCharacter(name)) return { ok: false, error: 'empty-name' };
  if (codePointLength(name) > MAX_NAME_LENGTH) return { ok: false, error: 'name-too-long' };
  if (options.length === 0) return { ok: false, error: 'no-options' };
  const key = foldKey(name);
  const replaces = wheels.find((wheel) => foldKey(wheel.name) === key) ?? null;
  if (replaces === null && wheels.length >= MAX_WHEELS) return { ok: false, error: 'full' };
  return { ok: true, name, replaces };
}

export type ImportPlan =
  | {
      ok: true;
      /** The list afterwards. */
      wheels: readonly SavedWheel[];
      added: readonly string[];
      replaced: readonly string[];
      unchanged: readonly string[];
    }
  | { ok: false; error: 'full' };

/**
 * What importing would do (ADR 0007): a new name goes at the end, a taken one replaces that wheel in place, and an
 * wheel with the same name and options is left alone. A file says nothing about misfortune mode, so a replaced wheel
 * keeps the one stored. Refused as a whole when the list would pass MAX_WHEELS.
 */
export function planImport(
  incoming: readonly SavedWheel[],
  stored: readonly SavedWheel[],
): ImportPlan {
  const wheels = [...stored];
  const added: string[] = [];
  const replaced: string[] = [];
  const unchanged: string[] = [];
  for (const { name, options } of incoming) {
    const wheel: SavedWheel = { name, options };
    const key = foldKey(wheel.name);
    const at = wheels.findIndex((other) => foldKey(other.name) === key);
    const current = wheels[at];
    if (current === undefined) {
      wheels.push(wheel);
      added.push(wheel.name);
    } else if (current.name === wheel.name && sameOptions(current.options, wheel.options)) {
      unchanged.push(wheel.name);
    } else {
      const { eliminate } = current;
      wheels[at] = eliminate === undefined ? wheel : { ...wheel, eliminate };
      replaced.push(wheel.name);
    }
  }
  if (wheels.length > MAX_WHEELS) return { ok: false, error: 'full' };
  return { ok: true, wheels, added, replaced, unchanged };
}
