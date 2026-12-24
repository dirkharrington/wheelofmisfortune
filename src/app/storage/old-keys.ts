import { type WheelOption, isRecord, readOptions } from '../domain/options';
import type { SavedWheel } from '../domain/saved-wheel';
import { OLD_STORAGE_KEY, STORAGE_KEY, parseOldState, serializeState } from './persisted-state';
import { MAX_STORED_LENGTH, SETTINGS_KEY, isTheme } from './settings-storage';
import { OLD_WHEELS_KEY, WHEELS_KEY, parseWheels, serializeWheels } from './wheels-storage';

/**
 * Every sample ever released, in every language: the ones a new list started with when the `:v1` keys were written, and
 * those shown since. Written out, so that a later change to the catalogue doesn't change what is kept (ADR 0006). A sample
 * stays here for good, and a new one goes live here one release before it is shown (ADR 0011 point 16): without it, an old
 * list that the samples replaced would be deleted.
 */
const SAMPLE_LABELS: ReadonlySet<string> = new Set([
  'Do the dishes',
  'Take out the trash',
  'Fold the laundry',
  'Walk the dog',
  'Clean the bathroom',
  'Buy the snacks',
  'Lavar los platos',
  'Sacar la basura',
  'Doblar la ropa',
  'Pasear al perro',
  'Limpiar el baño',
  'Comprar los snacks',
]);

/*
 * A stored value is "usable" when its reader keeps all of it. These work on the stored text itself, never on the
 * defaults the readers put in place of what is missing or damaged.
 */

function objectIn(raw: string | null): Record<string, unknown> | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

function usableOptions(raw: string | null): WheelOption[] | null {
  return readOptions(objectIn(raw)?.['options']);
}

/** The old shape held labels. */
function usableOldOptions(raw: string): WheelOption[] | null {
  const labels = objectIn(raw)?.['options'];
  return Array.isArray(labels) ? readOptions(labels.map((label: unknown) => ({ label }))) : null;
}

/** Every entry kept: no damaged wheel, no repeated name, no eleventh. */
function usableWheels(raw: string | null): SavedWheel[] | null {
  const entries = objectIn(raw)?.['wheels'];
  if (!Array.isArray(entries)) return null;
  const wheels = parseWheels(raw);
  return wheels.length === entries.length ? wheels : null;
}

function usableSettings(raw: string | null): boolean {
  return raw !== null && raw.length <= MAX_STORED_LENGTH && objectIn(raw) !== null;
}

/**
 * True when the current list may be the samples stored over the person's own, after a read that failed or a damaged
 * value: it holds a sample the old list didn't, or lacks something the old list had. Labels are compared exactly.
 */
function mayBeSamples(old: readonly WheelOption[], current: readonly WheelOption[]): boolean {
  const samples = current.filter(({ label }) => SAMPLE_LABELS.has(label));
  if (samples.length === 0) return false;
  const had = new Set(old.map(({ label }) => label));
  const has = new Set(current.map(({ label }) => label));
  return samples.some(({ label }) => !had.has(label)) || old.some(({ label }) => !has.has(label));
}

/** Writes a key that was absent. One that doesn't read back is taken out again, so the old key is still what is read. */
function create(storage: Storage, key: string, text: string): void {
  try {
    storage.setItem(key, text);
  } catch {
    return;
  }
  if (storage.getItem(key) !== text) storage.removeItem(key);
}

/** Throws when a read or a removal does. Every read comes before the first change. */
function retire(storage: Storage): void {
  const oldState = storage.getItem(OLD_STORAGE_KEY);
  const oldWheels = storage.getItem(OLD_WHEELS_KEY);
  if (oldState === null && oldWheels === null) return;
  const state = storage.getItem(STORAGE_KEY);
  const settings = storage.getItem(SETTINGS_KEY);
  const wheels = storage.getItem(WHEELS_KEY);

  const missing: [key: string, text: string][] = [];
  if (oldState !== null) {
    // Its options are usable, so no samples are needed in their place.
    if (state === null && usableOldOptions(oldState) !== null) {
      missing.push([STORAGE_KEY, serializeState(parseOldState(oldState, []))]);
    }
    // The theme moves even when the old list is damaged.
    const theme = objectIn(oldState)?.['theme'];
    if (settings === null && isTheme(theme)) {
      missing.push([SETTINGS_KEY, JSON.stringify({ theme })]);
    }
  }
  if (oldWheels !== null && wheels === null) {
    const usable = usableWheels(oldWheels);
    if (usable !== null) missing.push([WHEELS_KEY, serializeWheels(usable)]);
  }
  // A start that had to write a new key deletes nothing: the next one judges what it finds stored.
  if (missing.length > 0) {
    for (const [key, text] of missing) create(storage, key, text);
    return;
  }

  if (oldState !== null) {
    const current = usableOptions(state);
    if (current !== null && usableSettings(settings)) {
      const old = usableOldOptions(oldState);
      if (old === null || !mayBeSamples(old, current)) storage.removeItem(OLD_STORAGE_KEY);
    }
  }
  if (oldWheels !== null && usableWheels(wheels) !== null) storage.removeItem(OLD_WHEELS_KEY);
}

/**
 * Removes what earlier releases stored, once everything in it that is still wanted is safe under the new keys (ADR 0006
 * point 17). Run on every start, before the stores read. Never throws; whenever in doubt, it keeps.
 */
export function retireOldKeys(storage: Storage | null): void {
  if (storage === null) return;
  try {
    retire(storage);
  } catch {
    // Storage that can't be read or changed keeps what it has.
  }
}
