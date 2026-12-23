import { foldKey, isRecord, isShareableLabel, readOptions, writeOption } from './options';
import { MAX_WHEELS, type SavedWheel, isShareableName } from './saved-wheel';

/** The only reader and writer of portable-wheels.schema.json. Everything it reads is untrusted (ADR 0007). */

export const MAX_FILE_BYTES = 131_072;
export const EXPORT_FILE_NAME = 'wheels.json';
const FORMAT = 'wheelofmisfortune';
const VERSION = 1;

export type PortableError =
  'too-large' | 'damaged' | 'not-a-wheel' | 'newer-version' | 'broken-rule';

export const PORTABLE_ERROR_MESSAGES: Readonly<Record<PortableError, string>> = {
  'too-large': 'Too big to be a wheel. Nothing was changed.',
  damaged: "Damaged or cut short, so it can't be read. Nothing was changed.",
  'not-a-wheel': "This isn't a Wheel of Misfortune wheel. Nothing was changed.",
  'newer-version':
    'Made by a newer version of the app. Reload this page, then try again. Nothing was changed.',
  'broken-rule':
    'A wheel in it breaks a rule, such as a repeated name, too many options or a hidden character. Nothing was changed.',
};

/** Wheel is the name of the wheel that can't be shared; '' for a link. */
export type ShareError =
  { error: 'hidden-label' | 'hidden-name'; wheel: string } | { error: 'no-options' };

/** Refuses a name or label that the reader would refuse, so that whatever is written can be read back. */
export function writeFileText(
  wheels: readonly SavedWheel[],
): { ok: true; text: string } | ({ ok: false } & ShareError) {
  const misnamed = wheels.find((wheel) => !isShareableName(wheel.name));
  if (misnamed !== undefined) return { ok: false, error: 'hidden-name', wheel: misnamed.name };
  const hidden = wheels.find((wheel) =>
    wheel.options.some((option) => !isShareableLabel(option.label)),
  );
  if (hidden !== undefined) return { ok: false, error: 'hidden-label', wheel: hidden.name };
  const stored = wheels.map(({ name, options }) => ({ name, options: options.map(writeOption) }));
  return { ok: true, text: JSON.stringify({ format: FORMAT, version: VERSION, wheels: stored }) };
}

/** One wheel, or null when it breaks a rule. Only known properties are copied. */
function readWheel(value: unknown): SavedWheel | null {
  if (!isRecord(value)) return null;
  const name = value['name'];
  if (typeof name !== 'string' || !isShareableName(name)) return null;
  const options = readOptions(value['options']);
  if (options === null || options.length === 0) return null;
  return options.every((option) => isShareableLabel(option.label)) ? { name, options } : null;
}

/** All or nothing: one broken rule refuses the whole file. Unknown properties are ignored and never copied. */
export function readFileText(
  text: string,
): { ok: true; wheels: readonly SavedWheel[] } | { ok: false; error: PortableError } {
  const refused = (error: PortableError) => ({ ok: false, error }) as const;
  // A text is never longer in code units than its file is in bytes.
  if (text.length > MAX_FILE_BYTES) return refused('too-large');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return refused('damaged');
  }
  if (!isRecord(value) || value['format'] !== FORMAT) return refused('not-a-wheel');
  const version = value['version'];
  if (typeof version === 'number' && version > VERSION) return refused('newer-version');
  if (version !== VERSION) return refused('not-a-wheel');
  const list = value['wheels'];
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_WHEELS) {
    return refused('broken-rule');
  }
  const names = new Set<string>();
  const wheels: SavedWheel[] = [];
  for (const item of list) {
    const wheel = readWheel(item);
    if (wheel === null || names.has(foldKey(wheel.name))) return refused('broken-rule');
    names.add(foldKey(wheel.name));
    wheels.push(wheel);
  }
  return { ok: true, wheels };
}
