# Wheel of Misfortune module contract

- Contract version: **1.0.0**
- Scope: the public TypeScript surface that components depend on. Anything not listed is private to its module.
  Changing a signature here is a contract change: bump the version and note it in the PR.
- Persisted shape: `contracts/storage.schema.json`.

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
export function normalizeLabel(raw: string): string;  // NFC, drops control and bidi characters, collapses spaces, trims
export function codePointLength(text: string): number;
export function foldKey(label: string): string;       // duplicate key (lower case)
export function isValidLabel(label: string): boolean; // already normalised, 1..40 code points, no comma
export function parseOptions(input: string, existing: readonly string[]): AddResult; // comma-separated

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
  setEliminate(value: boolean): void;
  setTheme(theme: ThemePreference): void;
  spin(): boolean;                                       // false when canSpin() is false
}
```
