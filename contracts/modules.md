# Wheel of Misfortune module contract

- Contract version: **1.1.0**
- Scope: the public TypeScript surface that components depend on. Anything not listed is private to its module.
  Changing a signature here is a contract change: bump the version and note it in the PR.
- Persisted shapes, one file per `localStorage` key: `contracts/storage.schema.json` (`wheelofmisfortune:v1`) and
  `contracts/saved-wheels.schema.json` (`wheelofmisfortune:wheels:v1`).

Changes
- 1.1.0: saved wheels (ADR 0005). Additions only: `domain/saved-wheel.ts`, `storage/wheels-storage.ts`,
  `SavedWheelsStore`, `WheelStore.replaceOptions`, and the exports `isRecord` and `readOptions`. One fix:
  `normalizeLabel` composes to NFC last, so a label it returns is always valid when read back. `Platform` and the shape
  under `wheelofmisfortune:v1` are unchanged.

Conventions
- `...Ms` = milliseconds; `...AtMs` = epoch milliseconds from `Platform.now()`.
- Every browser API is reached through `Platform` (injected with the `PLATFORM` token).
- No module throws for expected conditions.

```ts
// src/app/domain/options.ts (pure)
export const MAX_OPTIONS = 24;
export const MAX_LABEL_LENGTH = 40;      // code points, after normalisation
export const MAX_INPUT_CODE_UNITS = 400; // the option bar's whole input
export type AddError = 'empty' | 'input-too-long' | 'label-too-long' | 'duplicate' | 'too-many' | 'spinning';
export type AddResult = { ok: true; labels: readonly string[] } | { ok: false; error: AddError };
export const ADD_ERROR_MESSAGES: Readonly<Record<AddError, string>>;
export function normalizeLabel(raw: string): string;  // drops control and bidi characters, collapses spaces, trims, then NFC;
  // normalizeLabel(normalizeLabel(x)) === normalizeLabel(x) for every x
export function codePointLength(text: string): number;
export function foldKey(label: string): string;       // duplicate key (lower case)
export function isValidLabel(label: string): boolean; // already normalised, 1..40 code points, no comma
export function parseOptions(input: string, existing: readonly string[]): AddResult; // comma-separated

// src/app/domain/saved-wheel.ts (pure)
export const MAX_WHEELS = 10;
export const MAX_NAME_LENGTH = MAX_LABEL_LENGTH;       // code points, after normalizeLabel
export interface SavedWheel { readonly name: string; readonly options: readonly string[] }
export type SaveRuleError = 'empty-name' | 'name-too-long' | 'no-options' | 'full';
export type WheelsError = SaveRuleError | 'exists' | 'missing' | 'spinning' | 'storage';
export const WHEELS_ERROR_MESSAGES: Readonly<Record<WheelsError, string>>;
export type SaveCheck = { ok: true; name: string; replaces: SavedWheel | null } | { ok: false; error: SaveRuleError };
export function isValidName(name: string): boolean;    // already normalised, 1..40 code points, one visible; commas allowed
export function checkSave(input: string, options: readonly string[], wheels: readonly SavedWheel[]): SaveCheck;
  // Errors in the order of SaveRuleError. Input over MAX_INPUT_CODE_UNITS is 'name-too-long' before it is normalised.
  // A name with no visible character is 'empty-name'. Names are compared by foldKey. 'full' applies only to a new name.

// src/app/domain/random.ts (pure)
export type FillRandom = (array: Uint32Array) => Uint32Array;
export function randomIndex(n: number, fill: FillRandom): number;    // uniform in [0, n); 0 when n < 2
export function randomFraction(fill: FillRandom): number;            // uniform in [0, 1), 1/1000 steps

// src/app/domain/wheel-geometry.ts (pure)
export const WHEEL_RADIUS = 96;
export const SEGMENT_COLORS = 8;
export interface Slice { index: number; label: string; shortLabel: string; path: string;
  labelX: number; labelY: number; labelRotation: number; colorIndex: number }
export function buildSlices(options: readonly string[]): Slice[];
export function labelFontSize(count: number): number;
export function shortLabel(label: string, max?: number): string;
export function mod(value: number, modulus: number): number;
export function targetRotation(currentDeg: number, winner: number, count: number, jitter: number, turns: number): number;
export function indexAtPointer(rotationDeg: number, count: number): number;

// src/app/storage/persisted-state.ts
export const STORAGE_KEY = 'wheelofmisfortune:v1';
export const MAX_HISTORY = 10;
export type ThemePreference = 'system' | 'light' | 'dark';
export interface HistoryEntry { label: string; atMs: number }
export interface PersistedState { options: string[]; eliminate: boolean; history: HistoryEntry[]; theme: ThemePreference }
export function defaultState(): PersistedState;
export function parseState(raw: string | null): PersistedState;
export function readState(storage: Storage | null): PersistedState;
export function writeState(storage: Storage | null, state: PersistedState): boolean;
export function isRecord(value: unknown): value is Record<string, unknown>;
export function readOptions(value: unknown): string[] | null; // valid labels, or null when the list breaks any rule

// src/app/storage/wheels-storage.ts
export const WHEELS_KEY = 'wheelofmisfortune:wheels:v1';
export function parseWheels(raw: string | null): SavedWheel[];              // first 10 valid wheels, skips the rest and repeated names; [] when raw isn't a list of wheels; never throws
export function readWheels(storage: Storage | null): SavedWheel[] | null;   // null = storage can't be read; [] = none saved
export function writeWheels(storage: Storage | null, wheels: readonly SavedWheel[]): boolean; // false = nothing stored

// src/app/platform/platform.ts
export interface Platform {
  storage: Storage | null;
  fillRandom: FillRandom;
  now(): number;
  setTimer(callback: () => void, delayMs: number): () => void; // returns cancel
  prefersReducedMotion(): boolean;
  prefersDark(): boolean;
  onColorSchemeChange(listener: () => void): () => void;       // returns unsubscribe
}
export const PLATFORM: InjectionToken<Platform>;               // root factory: createBrowserPlatform(window)
export function createBrowserPlatform(win: Window): Platform;

// src/app/wheel/wheel.store.ts
export const SPIN_MS = 4200;
export const EXTRA_TURNS = 5;
export class WheelStore {
  readonly options: Signal<readonly string[]>;
  readonly eliminate: Signal<boolean>;
  readonly history: Signal<readonly HistoryEntry[]>;
  readonly theme: Signal<ThemePreference>;
  readonly rotation: Signal<number>;
  readonly spinDurationMs: Signal<number>;
  readonly spinning: Signal<boolean>;
  readonly result: Signal<string | null>;
  readonly canSpin: Signal<boolean>;                     // not spinning and at least 2 options
  add(input: string): AddResult;
  remove(label: string): void;                           // ignored while spinning
  clear(): void;                                         // ignored while spinning
  clearHistory(): void;
  replaceOptions(options: readonly string[]): boolean;   // clears the result; false (no change) while spinning
  setEliminate(value: boolean): void;
  setTheme(theme: ThemePreference): void;
  spin(): boolean;                                       // false when canSpin() is false
}

// src/app/saved-wheels/saved-wheels.store.ts
export type WheelsAction = 'saved' | 'replaced' | 'loaded' | 'deleted' | 'load-undone' | 'restored';
export type WheelsResult = { ok: true; action: WheelsAction; name: string } | { ok: false; error: WheelsError };
export class SavedWheelsStore {
  readonly wheels: Signal<readonly SavedWheel[]>;
  readonly canUndo: Signal<boolean>;
  readonly unreadable: Signal<boolean>;                  // the last read failed, so wheels() may not be what is stored
  save(input: string, replace: boolean): WheelsResult;   // the current options; 'exists' if the name is taken and !replace
  load(name: string): WheelsResult;
  remove(name: string): WheelsResult;
  undo(): WheelsResult | null;                           // null when canUndo() is false
}
```

`SavedWheelsStore` rules
- `save`, `load`, `remove` and `undo` return `'spinning'` and change nothing while the wheel spins.
- `save`, `load`, `remove`, and an `undo` that restores a saved wheel, read storage first and work on what they read, never
  on `wheels()`. `wheels()` then shows the stored list, even when the action is refused.
- When storage can't be read or written they return `'storage'`, change nothing and never write after a failed read.
- Names are looked up by `foldKey`. `'missing'` means the wheel is no longer stored.
- `load` changes the options and clears the result. It leaves `eliminate`, `rotation`, `history` and `theme` alone. If the
  wheel already holds exactly those options in that order, it succeeds and changes nothing: a pending undo of a load is
  kept, and any other pending undo is dropped.
- A new wheel goes at the end of the list; a replaced one keeps its place and takes the name as typed.
- Undoing a replace puts the old name and options back over that wheel, but only if the stored wheel still has the name and
  options this tab wrote. If another tab changed it, the answer is `'exists'`; if it is gone, `'missing'`. Undoing a delete saves the wheel again as a new one,
  at the end, so it can be refused with `'exists'` or `'full'`.
- One undo is kept, in memory, for the last load, replace or delete. Another successful change replaces or drops it, a
  failed action keeps it, and the undo of a load lapses as soon as the options change.
