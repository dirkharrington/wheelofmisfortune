# Wheel of Misfortune module contract

- Contract version: **4.1.0**
- Scope: the public TypeScript surface that components depend on. Anything not listed is private to its module.
  Changing a signature here is a contract change: bump the version and note it in the PR.
- Shapes: one file per `localStorage` key, one for files and links, and one option shape that they share.

| File | What |
|---|---|
| `contracts/option.schema.json` | One option, stored or shared |
| `contracts/storage-v2.schema.json` | `wheelofmisfortune:v2` |
| `contracts/results.schema.json` | `wheelofmisfortune:results:v1` (7.1) |
| `contracts/saved-wheels-v2.schema.json` | `wheelofmisfortune:wheels:v2` |
| `contracts/settings.schema.json` | `wheelofmisfortune:settings:v1` |
| `contracts/portable-wheels.schema.json` | A file or a link |
| `contracts/storage.schema.json`, `contracts/saved-wheels.schema.json` | The `:v1` keys. Read only; deleted from 4.6 |

Changes
- 4.1.0 (8.3): `Limits` is written out. Nothing a caller passes or reads changes.
- 4.0.0: group 8 (ADR 0011). **Breaking for callers:** `ADD_ERROR_MESSAGES`, `WHEELS_ERROR_MESSAGES` and
  `PORTABLE_ERROR_MESSAGES` move into the catalogue; `STARTER_WHEELS` becomes `starterWheels`; and `defaultState`, `parseState`,
  `parseOldState` and `readState` take the sample labels. Additions: `domain/language.ts`, `i18n/`, `Settings.language`,
  `Platform.languages` and `Platform.setPageLanguage`. Nothing stored, exported or linked breaks.
- 3.3.0: group 7 (ADR 0010). Additions only: the results key, `domain/results.ts`, `domain/qr.ts`, `dropStaleResults`,
  `sameWheel`, an optional `eliminate` on `SavedWheel` and `WheelsResult`, and a third, optional argument of `replaceOptions`.
  Nothing a caller passes or reads changes type. Three things behave differently: `history` holds up to 100 results instead of
  10, a load can change misfortune mode, and `writeState` is also false when only the results key failed.
- 3.2.0 (4.4, 4.5): `isShareableLabel` and `isShareableName` list what may be hidden in ADR 0007 point 5 instead of here, and
  every offer from a link pauses its buttons for a second, not only a second one.
- 3.1.0 (4.4): `isShareableName` and the export error `'hidden-name'` are new, and `isShareableLabel` refuses joiners between
  Latin, Greek or Cyrillic letters.
- 3.0.0 (4.3b): `readState` returns null when storage can't be read, `WheelStore.saving` is new, and a stored `atMs` has a
  lower maximum. Everything else is as in 2.1.0.
- 2.1.0: `retireOldKeys` (4.6) is new, and `isShareableLabel` (4.4) allows the invisible characters that ordinary text needs.
  Nothing built so far changes.
- 2.0.0: groups 3 to 6 (ADRs 0006 to 0009). **Breaking:** options are `WheelOption` objects in every signature that had
  strings; `buildSlices`, `labelFontSize`, `targetRotation` and `indexAtPointer` take weights or angles; the theme moves
  from `WheelStore` to `SettingsStore`; `SPIN_MS` becomes `SPIN_LENGTHS_MS`; `clearHistory` is ignored while spinning; and
  there are new storage keys. Everything else is an addition.
- 1.1.0: saved wheels (ADR 0005). Additions only: `domain/saved-wheel.ts`, `storage/wheels-storage.ts`,
  `SavedWheelsStore`, `WheelStore.replaceOptions`, and the exports `isRecord` and `readOptions`. One fix:
  `normalizeLabel` composes to NFC last, so a label it returns is always valid when read back. `Platform` and the shape
  under `wheelofmisfortune:v1` are unchanged.

Every entry is built. A number such as (7.1) names the pull request that builds it: `docs/plans/groups-3-to-6.md` for 3.1 to
6.4, `docs/plans/group-7.md` for 7.1 to 7.3, `docs/plans/group-8.md` for 8.1 to 8.3.

Conventions
- `...Ms` = milliseconds; `...AtMs` = epoch milliseconds from `Platform.now()`.
- Every browser API is reached through `Platform` (injected with the `PLATFORM` token).
- No module throws for expected conditions, and no promise rejects.

## Domain (pure)

```ts
// src/app/domain/options.ts
export const MAX_OPTIONS = 24;           // paused options count
export const MAX_LABEL_LENGTH = 40;      // code points, after normalisation
export const MAX_WEIGHT = 10;            // (3.2b)
export const MAX_INPUT_CODE_UNITS = 400; // a name or the edit field
export const MAX_LIST_CODE_UNITS = 2400; // (4.1) the option bar's whole input; 24 of the longest options fit
export interface WheelOption { readonly label: string; readonly weight: number; readonly paused: boolean } // (3.2a)
export type AddError = 'empty' | 'input-too-long' | 'label-too-long' | 'duplicate' | 'too-many' | 'spinning'
  | 'weight-range'                       // (3.2b)
  | 'several' | 'missing';               // (3.3) edit only: more than one option typed; the option is gone
export type AddResult = { ok: true; options: readonly WheelOption[] } | { ok: false; error: AddError }; // (3.2a)
export type EditResult = { ok: true; option: WheelOption } | { ok: false; error: AddError };            // (3.3)
  // The texts for AddError, WheelsError and PortableError are in the catalogue (8.1)
export function normalizeLabel(raw: string): string;  // drops control and bidi characters, collapses spaces, trims, then NFC;
  // normalizeLabel(normalizeLabel(x)) === normalizeLabel(x) for every x
export function codePointLength(text: string): number;
export function foldKey(label: string): string;       // duplicate key (lower case)
export function isValidLabel(label: string): boolean; // already normalised, 1..40 code points, no comma
export function hasVisibleCharacter(text: string): boolean;                                   // (3.2b) moved from saved-wheel.ts
export function isShareableLabel(label: string): boolean;                                     // (4.4) isValidLabel, a visible character, and no hidden
  // one but what emoji and the spelling of some scripts need (ADR 0007 point 5). For files and links, never for stored labels
export function parseOptions(input: string, existing: readonly WheelOption[]): AddResult;
  // Comma-separated, and one per line from 4.1. New options aren't paused. A label with nothing visible is 'empty' (3.2b).
export function parseEdit(input: string, current: WheelOption, existing: readonly WheelOption[]): EditResult; // (3.3)
  // Keeps `paused`. No weight typed means 1. `current` itself is no duplicate.
export function formatOption(option: WheelOption): string;                                    // (3.2b)
  // What to type to get this option: 'pizza', 'dishes x2', 'Model x2 x1'. parseEdit(formatOption(o), o, ...) gives o back.
export function activeOptions(options: readonly WheelOption[]): readonly WheelOption[];       // (3.2a) without the paused ones
export function sameOptions(a: readonly WheelOption[], b: readonly WheelOption[]): boolean;   // (3.2a) every field, in order
export function isRecord(value: unknown): value is Record<string, unknown>;                   // (3.2a) moved from persisted-state.ts
export function readOptions(value: unknown): WheelOption[] | null; // (3.2a) moved; from option objects; null when any rule is broken
export function writeOption(option: WheelOption): { label: string; weight?: number; paused?: true }; // (3.2a) option.schema.json

// src/app/domain/saved-wheel.ts
export const MAX_WHEELS = 10;
export const MAX_NAME_LENGTH = MAX_LABEL_LENGTH;       // code points, after normalizeLabel
export interface SavedWheel { readonly name: string; readonly options: readonly WheelOption[]; // (3.2a)
  readonly eliminate?: boolean }                       // (7.2) misfortune mode; absent = loading leaves the mode alone
export function sameWheel(a: SavedWheel, b: SavedWheel): boolean; // (7.2) name, options and eliminate; absent isn't false
export type SaveRuleError = 'empty-name' | 'name-too-long' | 'no-options' | 'full';
export type WheelsError = SaveRuleError | 'exists' | 'missing' | 'spinning' | 'storage';
export type SaveCheck = { ok: true; name: string; replaces: SavedWheel | null } | { ok: false; error: SaveRuleError };
export function isValidName(name: string): boolean;    // already normalised, 1..40 code points, one visible; commas allowed
export function isShareableName(name: string): boolean; // (4.4) isValidName, and hides nothing, by the rule of isShareableLabel. For files only
export function checkSave(input: string, options: readonly WheelOption[], wheels: readonly SavedWheel[]): SaveCheck;
  // Errors in the order of SaveRuleError. Input over MAX_INPUT_CODE_UNITS is 'name-too-long' before it is normalised.
  // A name with no visible character is 'empty-name'. Names are compared by foldKey. 'full' applies only to a new name.
export type ImportPlan = { ok: true; wheels: readonly SavedWheel[]; added: readonly string[]; replaced: readonly string[];
  unchanged: readonly string[] } | { ok: false; error: 'full' };                              // (4.4) wheels = the list afterwards
export function planImport(incoming: readonly SavedWheel[], stored: readonly SavedWheel[]): ImportPlan; // (4.4)
  // (7.2) A replaced wheel keeps the stored eliminate. Same name and options is unchanged, whatever its eliminate.

// src/app/domain/results.ts (7.1)
export const MAX_RESULTS = 100;
export interface ResultCount { readonly label: string; readonly count: number }
export function countResults(results: readonly { readonly label: string }[]): readonly ResultCount[];
  // By foldKey, with the newest spelling. Highest count first; equal counts by the newest result. Pass them newest first.

// src/app/domain/qr.ts (7.3)
export const MAX_QR_BYTES = 1273;                       // version 25, error correction L, byte mode
export const QUIET_ZONE = 4;                            // modules on each side
export type QrMask = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export interface QrCode { readonly size: number;        // modules on a side, without the quiet zone
  readonly dark: readonly (readonly boolean[])[] }      // rows from the top, each from the left
export function encodeQr(text: string, mask?: QrMask): QrCode | null;
  // UTF-8 in byte mode, level L, the smallest version that fits. null over MAX_QR_BYTES. No mask: the standard's penalty
  // rules choose; the argument is for the tests.
export function qrPath(code: QrCode): string;           // SVG path data of the dark modules, moved in by QUIET_ZONE

// src/app/domain/starters.ts (4.3; ids, and texts from the catalogue, from 8.1)
export type StarterId = 'dinner' | 'chores' | 'yes-no';
export interface StarterWheel { readonly id: StarterId; readonly name: string; readonly options: readonly WheelOption[] }
export type StarterTexts = Readonly<Record<StarterId, { readonly name: string; readonly options: readonly string[] }>>;
export function starterWheels(texts: StarterTexts): readonly StarterWheel[]; // in the order of StarterId

// src/app/domain/language.ts (8.2)
export const LANGUAGES: readonly ['en', 'es'];          // only what the app has; 'es' from 8.3
export type Language = (typeof LANGUAGES)[number];
export type LanguagePreference = 'system' | Language;
export function chooseLanguage<L extends string>(preference: 'system' | L, preferred: readonly string[], offered: readonly L[], fallback: L): L;
  // 'system': the first of preferred whose main part is offered, in any case; fallback when there is none
export function dateLocale(language: string, preferred: readonly string[]): string;
  // The first of preferred with that main part, otherwise language itself
export function sortLocale(preference: string, language: string, preferred: readonly string[]): string | undefined;
  // 'system': undefined, the browser's default, as before 8.3. Otherwise dateLocale(language, preferred)

// src/app/domain/portable.ts (4.4, links in 4.5): the only reader and writer of portable-wheels.schema.json
export const MAX_FILE_BYTES = 131_072;
export const MAX_LINK_CODE_UNITS = 10_000;              // the whole fragment, '#wheel=' included
export const LINK_PREFIX = '#wheel=';
export const EXPORT_FILE_NAME = 'wheels.json';
export type PortableError = 'too-large' | 'damaged' | 'not-a-wheel' | 'newer-version' | 'broken-rule';
export type ShareError = { error: 'hidden-label' | 'hidden-name'; wheel: string } | { error: 'no-options' };  // wheel = its name, '' for a link
export function writeFileText(wheels: readonly SavedWheel[]): { ok: true; text: string } | ({ ok: false } & ShareError);
export function readFileText(text: string): { ok: true; wheels: readonly SavedWheel[] } | { ok: false; error: PortableError };
export function writeLink(options: readonly WheelOption[]): { ok: true; fragment: string } | ({ ok: false } & ShareError);
  // Leaves out paused options; 'no-options' when none is left. Whatever the writers return, the readers accept.
export function readLink(fragment: string): { ok: true; options: readonly WheelOption[] } | { ok: false; error: PortableError } | null;
  // null = no LINK_PREFIX, so not ours: leave the address alone. Then the length, then decoding. A paused option is 'broken-rule'.

// src/app/domain/random.ts
export type FillRandom = (array: Uint32Array) => Uint32Array;
export function randomIndex(n: number, fill: FillRandom): number;    // uniform in [0, n); 0 when n < 2
export function randomFraction(fill: FillRandom): number;            // uniform in [0, 1), 1/1000 steps
export function drawWeighted(weights: readonly number[], fill: FillRandom): number;           // (3.2b) index; one randomIndex(total) draw
export function shuffled(n: number, fill: FillRandom): number[];                              // (3.5) 0..n-1, every order equally likely
export function drawMany(weights: readonly number[], count: number, fill: FillRandom): number[];
  // (5.2) indexes in the order drawn, none twice; each draw is drawWeighted over those left
export function splitTeams(n: number, teams: number, fill: FillRandom): number[][];           // (5.3) ignores weights; sizes differ by at most 1

// src/app/domain/wheel-geometry.ts
export const WHEEL_RADIUS = 96;
export const SEGMENT_COLORS = 8;
export interface Slice { index: number; label: string; shortLabel: string; path: string;
  labelX: number; labelY: number; labelRotation: number; colorIndex: number;
  sweepDeg: number }                                                                          // (3.2b)
export function buildSlices(options: readonly WheelOption[]): Slice[];                        // (3.2a) pass active options only; (3.2b) angle by weight
export function labelFontSize(sweepDeg: number): number; // (3.2b) as today from 15 degrees up, smaller below, 0 (no label) under 10
export function shortLabel(label: string, max?: number): string;
export function mod(value: number, modulus: number): number;
export function targetRotation(currentDeg: number, winner: number, weights: readonly number[], jitter: number, turns: number): number; // (3.2b)
export function indexAtPointer(rotationDeg: number, weights: readonly number[]): number;      // (3.2b)

// src/app/domain/settings.ts (3.2a)
export type ThemePreference = 'system' | 'light' | 'dark';                                    // moved from persisted-state.ts
export type Palette = 'classic' | 'ocean' | 'forest';                                         // (6.4)
export type SpinLength = 'none' | 'short' | 'normal' | 'long';                                // (5.1)
export const SPIN_LENGTHS_MS: Readonly<Record<SpinLength, number>>;                           // (5.1) 0, 2000, 4200, 8000
export interface Settings { readonly theme: ThemePreference;
  readonly spinLength: SpinLength;                                                            // (5.1)
  readonly sound: boolean; readonly volume: number; readonly confetti: boolean;               // (5.5)
  readonly palette: Palette;                                                                  // (6.4)
  readonly language: LanguagePreference }                                                     // (8.2) default 'system'
export const DEFAULT_SETTINGS: Settings;

// src/app/domain/sound.ts (5.5)
export function spinTones(fromDeg: number, toDeg: number, weights: readonly number[], durationMs: number, volume: number): Tone[];
export function resultTones(volume: number): Tone[];
```

## Texts (ADR 0011)

```ts
// src/app/i18n/en.ts (8.1): imports types only, so that node --test can load it
export const EN: { /* every text, or a function that returns one whole sentence */ };
export interface Limits { readonly list: number; readonly label: number; readonly options: number; readonly weight: number;
  readonly name: number; readonly wheels: number }      // the numbers the error texts name: characters in list, label and name
export type Messages = typeof EN;                       // the samples, the starter wheels and a text for each error included

// src/app/i18n/es.ts (8.3)
export const ES: Messages;

// src/app/i18n/messages.ts
export type Say = (t: Messages) => string;              // (8.1) what a signal holds in place of a message
export const LIMITS: Limits;                             // (8.1) the limits the error messages name
export function sayAddError(error: AddError): Say;       // (8.1)
export function sayWheelsError(error: WheelsError): Say; // (8.1)
export const MESSAGES: Readonly<Record<Language, Messages>>;                                  // (8.2)

// src/app/i18n/i18n.ts
export class I18n {
  readonly t: Signal<Messages>;                         // (8.1)
  readonly language: Signal<Language>;                  // (8.2) what is shown, never 'system'
  readonly dateLocale: Signal<string>;                  // (8.3)
  readonly sortLocale: Signal<string | undefined>;      // (8.3) undefined = the browser's default
}
```

- `I18n` reads `Platform.languages()` once. When `isFramed()` is true it never creates `SettingsStore`, which reads storage.
- `App` creates it only after `retireOldKeys` and `dropStaleResults`, because it creates `SettingsStore`.
- No text that a person can see or hear is written outside `src/app/i18n/`. `tests/texts.test.mjs` enforces it.

## Storage

```ts
// src/app/storage/persisted-state.ts
export const STORAGE_KEY = 'wheelofmisfortune:v2';                 // (3.2a)
export const OLD_STORAGE_KEY = 'wheelofmisfortune:v1';             // (3.2a) read only when STORAGE_KEY is absent
export const MAX_HISTORY = 10;                                     // what STORAGE_KEY holds; the app keeps MAX_RESULTS (7.1)
export interface HistoryEntry { label: string; atMs: number }
export interface PersistedState { options: WheelOption[]; eliminate: boolean; history: HistoryEntry[] } // (3.2a)
export function defaultState(samples: readonly string[]): PersistedState; // (8.1) samples = the catalogue's
export function parseState(raw: string | null, samples: readonly string[]): PersistedState;   // (8.1)
export function parseOldState(raw: string | null, samples: readonly string[]): PersistedState; // (3.2a) option strings become weight 1, not paused, never parsed; (8.1)
export function readState(storage: Storage | null, samples: readonly string[]): PersistedState | null; // (4.3b) null = a read threw; the defaults when storage is null; (8.1)
  // old-keys.ts and dropStaleResults pass []: they never use the options they would get back
  // (7.1) history joins both keys by ADR 0010 point 3. parseState and parseOldState still read one value.
export function writeState(storage: Storage | null, state: PersistedState): boolean; // false = nothing stored, until 7.1
  // (7.1) STORAGE_KEY with the newest 10, then RESULTS_KEY, which is removed for 10 or fewer. Both are always tried; false =
  // at least one failed.
export function dropStaleResults(storage: Storage | null): void;   // (7.1) ADR 0010 point 5; on every start, after retireOldKeys
  // and before the stores read. Removes RESULTS_KEY when it adds nothing to a readable history. Never throws.

// src/app/storage/results-storage.ts (7.1)
export const RESULTS_KEY = 'wheelofmisfortune:results:v1';
export function parseResults(raw: string | null): HistoryEntry[];  // first 100 valid entries, skips the rest; [] when raw isn't a list of results; never throws
export function joinResults(recent: readonly HistoryEntry[] | null, stored: readonly HistoryEntry[]): HistoryEntry[];
  // Joins after the last occurrence in stored of the oldest recent entry found there.
  // recent = the history in the value readState reads (STORAGE_KEY, or OLD_STORAGE_KEY while that is absent), null when missing
  // or damaged

// src/app/storage/wheels-storage.ts
export const WHEELS_KEY = 'wheelofmisfortune:wheels:v2';           // (3.2a)
export const OLD_WHEELS_KEY = 'wheelofmisfortune:wheels:v1';       // (3.2a) read only when WHEELS_KEY is absent; the same reader fits both
export function parseWheels(raw: string | null): SavedWheel[];              // first 10 valid wheels, skips the rest and repeated names; [] when raw isn't a list of wheels; never throws
export function readWheels(storage: Storage | null): SavedWheel[] | null;   // null = storage can't be read; [] = none saved
export function writeWheels(storage: Storage | null, wheels: readonly SavedWheel[]): boolean; // false = nothing stored

// src/app/storage/old-keys.ts (4.6)
export function retireOldKeys(storage: Storage | null): void;      // ADR 0006 point 17; on every start, before the stores read
  // (8.2) Knows every sample ever released, in every language, written out in this file

// src/app/storage/settings-storage.ts (3.2a)
export const SETTINGS_KEY = 'wheelofmisfortune:settings:v1';
export function readSettings(storage: Storage | null): Settings;   // the theme from OLD_STORAGE_KEY when the key is absent
export function writeSetting(storage: Storage | null, change: Partial<Settings>): boolean;
  // Reads, changes those fields, writes the rest back untouched. Writes nothing after a failed read.
  // The first write also stores the theme from OLD_STORAGE_KEY, unless the change sets one; it would be lost otherwise.
```

## Platform

```ts
// src/app/platform/platform.ts
export interface Tone { atMs: number; durationMs: number; frequencyHz: number; gain: number }  // (5.5) atMs from now, gain 0..1
export type FileText = { ok: true; text: string } | { ok: false; error: 'too-large' | 'unreadable' }; // (4.4)
export interface Platform {
  storage: Storage | null;
  fillRandom: FillRandom;
  now(): number;
  setTimer(callback: () => void, delayMs: number): () => void; // returns cancel
  prefersReducedMotion(): boolean;
  prefersDark(): boolean;
  onColorSchemeChange(listener: () => void): () => void;       // returns unsubscribe
  isFramed(): boolean;                                         // (4.0) window.top is another window
  saveTextFile(name: string, text: string): boolean;           // (4.4) true = handed to the browser
  readTextFile(file: Blob, maxBytes: number): Promise<FileText>; // (4.4) size first, then strict UTF-8; 'unreadable' covers bad UTF-8
  copyText(text: string): Promise<boolean>;                    // (4.5) call from a click or key handler
  pageAddress(): string;                                       // (4.5) origin and path, no query or fragment
  readFragment(): string;                                      // (4.5) with its '#'; '' when there is none
  clearFragment(): boolean;                                    // (4.5) adds no history entry, reloads nothing
  onFragmentChange(listener: () => void): () => void;          // (4.5) returns unsubscribe; clearFragment doesn't trigger it
  setFullScreen(on: boolean): Promise<boolean>;                // (5.4) false = not supported or refused
  onFullScreenChange(listener: (on: boolean) => void): () => void; // (5.4) returns unsubscribe
  playTones(tones: readonly Tone[]): (() => void) | null;      // (5.5) returns stop; null = no sound here
  onUpdateReady(listener: () => void): () => void;             // (6.2) a new version is installed; returns unsubscribe
  reload(): boolean;                                           // (6.2)
  languages(): readonly string[];                              // (8.2) most preferred first, without tags that Intl refuses; may be empty
  setPageLanguage(language: string): void;                     // (8.2) lang on the root element
}
export const PLATFORM: InjectionToken<Platform>;               // root factory: createBrowserPlatform(window, SwUpdate or null)
export function createBrowserPlatform(win: Window, updates?: Pick<SwUpdate, 'versionUpdates'> | null): Platform; // second argument (6.2)
export function browserServiceWorkerScript(): string;          // (4.0) for app.config.ts, which runs before injection
```

## Stores

```ts
// src/app/settings/settings.store.ts (3.2a)
export class SettingsStore {
  readonly settings: Signal<Settings>;
  set(change: Partial<Settings>): void;                  // shown at once, and stored when storage allows
}

// src/app/wheel/wheel.store.ts
export const EXTRA_TURNS = 5;
export class WheelStore {
  readonly options: Signal<readonly WheelOption[]>;      // (3.2a) the whole list
  readonly active: Signal<readonly WheelOption[]>;       // (3.2a) what is on the wheel
  readonly eliminate: Signal<boolean>;
  readonly history: Signal<readonly HistoryEntry[]>;     // newest first; up to MAX_RESULTS (7.1)
  readonly rotation: Signal<number>;
  readonly spinDurationMs: Signal<number>;
  readonly spinning: Signal<boolean>;
  readonly result: Signal<string | null>;
  readonly canSpin: Signal<boolean>;                     // not spinning and at least 2 active options
  readonly canUndoOptions: Signal<boolean>;              // (3.1)
  readonly canUndoHistory: Signal<boolean>;              // (3.1)
  readonly saving: Signal<'ok' | 'unreadable' | 'failed'>; // (4.3b)
  add(input: string): AddResult;
  edit(label: string, input: string): EditResult;        // (3.3) keeps its place
  remove(label: string): void;
  setPaused(label: string, paused: boolean): void;       // (3.4)
  move(label: string, by: -1 | 1): void;                 // (3.5)
  sort(): void;                                          // (3.5) by label, in I18n.sortLocale (8.3)
  shuffle(): void;                                       // (3.5)
  clear(): void;
  clearHistory(): void;
  replaceOptions(options: readonly WheelOption[], undoable?: boolean, eliminate?: boolean): boolean; // clears the result; false
                                                         // (no change) while spinning; (3.1) undoable, default false, fills the
                                                         // options undo; (7.2) eliminate is set in the same write, absent = as it is
  undoOptions(): boolean;                                // (3.1) false when there is nothing to undo or the wheel spins
  undoHistory(): boolean;                                // (3.1) the same
  setEliminate(value: boolean): void;
  spin(): boolean;                                       // false when canSpin() is false
  skipSpin(): boolean;                                   // (5.1) shows the winner already drawn; false when not spinning
}

// src/app/saved-wheels/saved-wheels.store.ts
export type WheelsAction = 'saved' | 'replaced' | 'loaded' | 'deleted' | 'load-undone' | 'restored'
  | 'renamed' | 'moved'                                  // (4.2)
  | 'imported' | 'import-undone';                        // (4.4) name is ''
export type WheelsResult = { ok: true; action: WheelsAction; name: string;
  eliminate?: boolean }                                  // (7.2) only on 'loaded' and 'load-undone' that changed the mode: what it is now
  | { ok: false; error: WheelsError };
export class SavedWheelsStore {
  readonly wheels: Signal<readonly SavedWheel[]>;
  readonly canUndo: Signal<boolean>;
  readonly unreadable: Signal<boolean>;                  // the last read failed, so wheels() may not be what is stored
  save(input: string, replace: boolean): WheelsResult;   // the current options; 'exists' if the name is taken and !replace
  load(name: string): WheelsResult;
  remove(name: string): WheelsResult;
  rename(name: string, input: string): WheelsResult;     // (4.2)
  move(name: string, by: -1 | 1): WheelsResult;          // (4.2)
  exportText(): { ok: true; text: string } | { ok: false; error: WheelsError } | ({ ok: false } & ShareError); // (4.4) reads storage first; 'missing' when none is saved
  planImport(incoming: readonly SavedWheel[]): ImportPlan | { ok: false; error: 'storage' }; // (4.4) for the preview; reads storage first
  importWheels(incoming: readonly SavedWheel[], mayReplace: readonly SavedWheel[]): WheelsResult; // (4.4) mayReplace = the stored wheels the preview showed as replaced
  undo(): WheelsResult | null;                           // null when canUndo() is false
}
```

`WheelStore` rules
- Every change to the options or the history is ignored, or refused with `'spinning'`, while the wheel spins.
- The winner is `drawWeighted` over the weights of `active()`. Misfortune mode removes the winning option whatever its weight.
- `remove`, `clear`, `sort`, `shuffle` and an undoable `replaceOptions` keep the list from before, in memory, as the one
  options undo. It lapses as soon as the options change in any other way, a load or misfortune mode included, and with a
  reload. `undoOptions` puts that list back as a new array, so an older undo never comes back to life.
- `clearHistory` keeps the old results as the one history undo. It lapses with the next result and with a reload.
- (7.1) Clearing and undoing go through `writeState`, so both change both keys.
- (4.3b) When `readState` returns null at start, the store holds `defaultState()`, `saving` is `'unreadable'` until the page
  is reloaded, and the store never calls `writeState`. Without storage it is `'failed'` from the start.
  Otherwise it says how the last write went.
- An undo doesn't bring back the shown result, and doesn't touch storage any other way than a normal change.
- (8.1) The samples are those of the language at start. A later change of language never changes the options.

`SavedWheelsStore` rules
- `save`, `load`, `remove` and `undo` return `'spinning'` and change nothing while the wheel spins. So do `rename`, `move`
  and `importWheels`.
- `save`, `load`, `remove`, `rename`, `move`, `importWheels`, and an `undo` that restores a saved wheel, read storage first
  and work on what they read, never on `wheels()`. `wheels()` then shows the stored list, even when the action is refused.
- When storage can't be read or written they return `'storage'`, change nothing and never write after a failed read.
- Names are looked up by `foldKey`. `'missing'` means the wheel is no longer stored.
- `load` changes the options and clears the result. It leaves `rotation`, `history` and the settings alone, and until 7.2
  `eliminate` too. If
  the wheel already holds exactly those options in that order (`sameOptions`), it succeeds and changes nothing: a pending
  undo of a load is kept, and any other pending undo is dropped.
- (7.2) `save` stores `WheelStore.eliminate()` with the wheel. `load` also sets `eliminate`, if the wheel has one:
  - Options and mode both the same, or the options the same and no stored mode: nothing changes, as above.
  - Only the mode differs: `setEliminate` alone. The options stay the same array and the result stays. If the pending
    undo is of a load that changed the options, it is kept and now covers both loads: it puts back those options, and the mode
    from before the first of the two that changed it. Any other pending undo is replaced by the undo of this load.
  - The undo puts back the options, and the mode only if a load it covers changed it and it is still what the last load set. When the mode
    was all that changed, the undo lapses as soon as the mode does.
- (7.2) `rename`, `move`, and the undos of a delete and a replace keep `eliminate`. The undos of a replace and an import compare
  with `sameWheel`; `mayReplace` is still compared by name and options only.
- A new wheel goes at the end of the list; a replaced one keeps its place and takes the name as typed.
- `rename` follows the name rules of `save` and keeps the place and options. A name that another wheel has is `'exists'`;
  changing only the case of its own name is fine.
- `move` shifts the wheel by one place in the stored list. At either end it succeeds and changes nothing.
- `importWheels` runs `planImport` again on the stored list. It returns `'exists'` if that would replace a wheel whose name and
  options (`sameOptions`) aren't in `mayReplace`, and `'full'` if the list would pass 10.
- Undoing a replace puts the old name and options back over that wheel, but only if the stored wheel still has the name and
  options this tab wrote. If another tab changed it, the answer is `'exists'`; if it is gone, `'missing'`. Undoing a delete
  saves the wheel again as a new one, at the end, so it can be refused with `'exists'` or `'full'`. Undoing an import puts
  the whole earlier list back, but only while the stored list is exactly what the import wrote; otherwise `'exists'`.
- One undo is kept, in memory, for the last load, replace, delete or import. Another successful change replaces or drops it
  (a rename or a move drops it), a failed action keeps it, and the undo of a load lapses as soon as the options change.

Links (4.5)
- The app calls `readLink(readFragment())` on start and in `onFragmentChange`. `null`: nothing happens. An error: the message
  is shown and `clearFragment()` runs at once. A wheel: it is offered, and `clearFragment()` runs after either answer.
- Accepting calls `replaceOptions(options, true)`. While the wheel spins the accept button is disabled.
- An offer's buttons are off for its first second, and focus goes to its heading. A second link that arrives while one is
  offered takes its place, and the second starts again.
- When `isFramed()` is true, none of this runs.
