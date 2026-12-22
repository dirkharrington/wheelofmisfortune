import { foldKey } from '../domain/options';
import { MAX_WHEELS, type SavedWheel, isValidName } from '../domain/saved-wheel';
import { isRecord, readOptions } from './persisted-state';

export const WHEELS_KEY = 'wheelofmisfortune:wheels:v1';

/** One stored wheel, or null when it breaks a rule. Only known properties are copied. */
function readWheel(value: unknown): SavedWheel | null {
  if (!isRecord(value)) return null;
  const name = value['name'];
  const items = value['options'];
  if (typeof name !== 'string' || !isValidName(name) || !Array.isArray(items)) return null;
  const options = readOptions(
    items.map((item: unknown) => (isRecord(item) ? item['label'] : null)),
  );
  return options === null || options.length === 0 ? null : { name, options };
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
    return parseWheels(storage.getItem(WHEELS_KEY));
  } catch {
    return null;
  }
}

/** Never throws. Returns false when nothing could be stored. */
export function writeWheels(storage: Storage | null, wheels: readonly SavedWheel[]): boolean {
  if (storage === null) return false;
  const stored = wheels.map(({ name, options }) => ({
    name,
    options: options.map((label) => ({ label })),
  }));
  try {
    storage.setItem(WHEELS_KEY, JSON.stringify({ wheels: stored }));
    return true;
  } catch {
    return false;
  }
}
