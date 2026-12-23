import { foldKey, isRecord, readOptions, writeOption } from '../domain/options';
import { MAX_WHEELS, type SavedWheel, isValidName } from '../domain/saved-wheel';

export const WHEELS_KEY = 'wheelofmisfortune:wheels:v2';
/** What earlier releases wrote. Read only while WHEELS_KEY is absent, and never written (ADR 0006). */
export const OLD_WHEELS_KEY = 'wheelofmisfortune:wheels:v1';

/** One stored wheel, or null when it breaks a rule. Only known properties are copied. */
function readWheel(value: unknown): SavedWheel | null {
  if (!isRecord(value)) return null;
  const name = value['name'];
  if (typeof name !== 'string' || !isValidName(name)) return null;
  const options = readOptions(value['options']);
  if (options === null || options.length === 0) return null;
  // Anything but true or false counts as absent, and the wheel is kept (ADR 0010).
  const eliminate = value['eliminate'];
  return typeof eliminate === 'boolean' ? { name, options, eliminate } : { name, options };
}

/** Each wheel is checked on its own, so a damaged one doesn't take the others with it (ADR 0005). */
export function parseWheels(raw: string | null): SavedWheel[] {
  if (raw === null) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isRecord(value) || !Array.isArray(value['wheels'])) return [];
  const wheels = new Map<string, SavedWheel>();
  for (const item of value['wheels']) {
    if (wheels.size === MAX_WHEELS) break;
    const wheel = readWheel(item);
    if (wheel !== null && !wheels.has(foldKey(wheel.name))) wheels.set(foldKey(wheel.name), wheel);
  }
  return [...wheels.values()];
}

/** Null when storage can't be read, which must never pass for an empty list. */
export function readWheels(storage: Storage | null): SavedWheel[] | null {
  if (storage === null) return null;
  try {
    return parseWheels(storage.getItem(WHEELS_KEY) ?? storage.getItem(OLD_WHEELS_KEY));
  } catch {
    return null;
  }
}

/** The stored form of the list. */
export function serializeWheels(wheels: readonly SavedWheel[]): string {
  // An absent mode stays absent: JSON.stringify leaves out an undefined property.
  const stored = wheels.map(({ name, options, eliminate }) => ({
    name,
    options: options.map(writeOption),
    eliminate,
  }));
  return JSON.stringify({ wheels: stored });
}

/** Never throws. Returns false when nothing could be stored. */
export function writeWheels(storage: Storage | null, wheels: readonly SavedWheel[]): boolean {
  if (storage === null) return false;
  try {
    storage.setItem(WHEELS_KEY, serializeWheels(wheels));
    return true;
  } catch {
    return false;
  }
}
