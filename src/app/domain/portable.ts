import {
  type WheelOption,
  activeOptions,
  foldKey,
  isRecord,
  isShareableLabel,
  readOptions,
  writeOption,
} from './options';
import { MAX_WHEELS, type SavedWheel, isShareableName } from './saved-wheel';

/** The only reader and writer of portable-wheels.schema.json. Everything it reads is untrusted (ADR 0007). */

export const MAX_FILE_BYTES = 131_072;
/** The whole `#` part, LINK_PREFIX included. */
export const MAX_LINK_CODE_UNITS = 10_000;
export const LINK_PREFIX = '#wheel=';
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

interface Refused {
  ok: false;
  error: PortableError;
}

function refused(error: PortableError): Refused {
  return { ok: false, error };
}

/** The list of wheels, still unchecked, from text that says it is ours and of a version this app reads. */
function readEnvelope(text: string): { ok: true; list: readonly unknown[] } | Refused {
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
  return { ok: true, list };
}

/** All or nothing: one broken rule refuses the whole file. Unknown properties are ignored and never copied. */
export function readFileText(text: string): { ok: true; wheels: readonly SavedWheel[] } | Refused {
  // A text is never longer in code units than its file is in bytes.
  if (text.length > MAX_FILE_BYTES) return refused('too-large');
  const envelope = readEnvelope(text);
  if (!envelope.ok) return envelope;
  const names = new Set<string>();
  const wheels: SavedWheel[] = [];
  for (const item of envelope.list) {
    const wheel = readWheel(item);
    if (wheel === null || names.has(foldKey(wheel.name))) return refused('broken-rule');
    names.add(foldKey(wheel.name));
    wheels.push(wheel);
  }
  return { ok: true, wheels };
}

/** UTF-8 in base64url without padding. */
function encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** The text, or null for anything that isn't base64url of UTF-8. A cut link must not read as another wheel. */
function decode(encoded: string): string | null {
  // atob would take padding and white space, and base64's own two characters.
  if (!/^[\w-]*$/.test(encoded)) return null;
  try {
    const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * The `#` part for the wheel on screen: paused options stay out, as the sender can't see on the wheel that they would
 * go along, and there is no name.
 */
export function writeLink(
  options: readonly WheelOption[],
): { ok: true; fragment: string } | ({ ok: false } & ShareError) {
  const shown = activeOptions(options);
  if (shown.length === 0) return { ok: false, error: 'no-options' };
  if (!shown.every((option) => isShareableLabel(option.label))) {
    return { ok: false, error: 'hidden-label', wheel: '' };
  }
  const wheels = [{ options: shown.map(writeOption) }];
  const text = JSON.stringify({ format: FORMAT, version: VERSION, wheels });
  return { ok: true, fragment: LINK_PREFIX + encode(text) };
}

/**
 * Null when the `#` part isn't ours. Otherwise the prefix, then the length, and only then is anything decoded. A link is
 * one wheel of options to show as they are: any name is ignored, and a paused option breaks the rules.
 */
export function readLink(
  fragment: string,
): { ok: true; options: readonly WheelOption[] } | Refused | null {
  if (!fragment.startsWith(LINK_PREFIX)) return null;
  if (fragment.length > MAX_LINK_CODE_UNITS) return refused('too-large');
  const text = decode(fragment.slice(LINK_PREFIX.length));
  if (text === null) return refused('damaged');
  const envelope = readEnvelope(text);
  if (!envelope.ok) return envelope;
  const [wheel, ...more] = envelope.list;
  const options = isRecord(wheel) && more.length === 0 ? readOptions(wheel['options']) : null;
  const valid =
    options !== null &&
    options.length > 0 &&
    options.every((option) => !option.paused && isShareableLabel(option.label));
  return valid ? { ok: true, options } : refused('broken-rule');
}
