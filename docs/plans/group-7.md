# Plan: group 7, results and sharing

- Status: **Approved** by the user on 2026-12-23, with the decisions at the end
- Decisions and threat model: `docs/adr/0010-results-saved-mode-and-qr-code.md`
- Contract: `contracts/modules.md` 3.3.0, `contracts/results.schema.json` (new), `contracts/saved-wheels-v2.schema.json`
- Builder: one ux-frontend. No backend, no new runtime dependency, no change to the security policy

## Goal

Keep the last 100 results with a count for each name, save misfortune mode with a wheel, and show a shared link as a QR code.

**Not here:** results per wheel, charts, exporting results, misfortune mode in files or links, a QR code in the presenter view,
reading QR codes, saving the code as a picture, and live updates between tabs.

## How it fits together

```mermaid
flowchart LR
  R["results/ panel"] -->|countResults| DR["domain/results.ts"]
  R --> WS["WheelStore"]
  SW["saved-wheels/ panel"] --> SWS["SavedWheelsStore"]
  SWS -->|options and mode in one step| WS
  WS -->|writeState| K1[("wheelofmisfortune:v2, newest 10")]
  WS -->|writeState, over 10 results| K2[("wheelofmisfortune:results:v1, up to 100")]
  SWS --> K3[("wheelofmisfortune:wheels:v2, with eliminate")]
  SL["sharing/share-link"] -->|writeLink, pageAddress| A["The link's address"]
  A -->|encodeQr| Q["domain/qr.ts"]
  Q -->|qrPath| SL
```

## Stored data

| Key | Change | Moving over |
|---|---|---|
| `wheelofmisfortune:v2` | None. `history` stays at 10 | - |
| `wheelofmisfortune:results:v1` | New, only while there are over 10 results | None. The first 10 come from `:v2`; the key appears with the 11th |
| `wheelofmisfortune:wheels:v2` | Optional `eliminate` on each wheel | None. Absent means "leave the mode alone" |

All of it can be rolled back: an older version still finds 10 results and every wheel. What it changes meanwhile is covered in
ADR 0010. A rollback that is meant to stay must also remove `wheelofmisfortune:results:v1`, because Clear history in the older
version doesn't.

## Frontend tasks

Each row is one pull request, stacked in this order. Every one passes `npm run check` (100% coverage included) and `npm run e2e`
alone. Each `.ts` file brings its `.spec.ts`. Nothing runs in parallel: one builder, and the rows share files.

| PR | Output | Check that proves it | Files |
|---|---|---|---|
| 7.1 | The last 100 results, with counts | See "Checks for 7.1" | `src/app/domain/results.ts`, `src/app/storage/results-storage.ts`, `src/app/storage/persisted-state.ts`, `src/app/wheel/wheel.store.ts`, `src/app/app.ts`, a new `src/app/results/` taken out of `src/app/board/*`, `src/app/app.spec.ts`, `src/styles.css`, `README.md`, `e2e/wheel.spec.ts`, `e2e/layout.spec.ts`, `e2e/a11y.spec.ts`, `e2e/upgrade.spec.ts` |
| 7.2 | Misfortune mode saved with a wheel | See "Checks for 7.2" | `src/app/domain/saved-wheel.ts`, `src/app/storage/wheels-storage.ts`, `src/app/wheel/wheel.store.ts`, `src/app/saved-wheels/*`, `src/styles.css`, `README.md`, `e2e/saved-wheels.spec.ts`, `e2e/sharing.spec.ts` |
| 7.3 | QR code for the shared link | See "Checks for 7.3" | `src/app/domain/qr.ts`, `src/app/sharing/share-link.ts`, `share-link.html`, `src/styles.css`, `tests/policy.test.mjs`, `package.json`, `package-lock.json`, `README.md`, `e2e/sharing.spec.ts`, `e2e/contrast.spec.ts`, `e2e/offline.spec.ts`. In the main session: the new package in `docs/adr/0001-stack.md` |

### Checks for 7.1

| Test | Proves |
|---|---|
| `results-storage.spec.ts` | Every row of the table in ADR 0010 point 3. When the entry that matches the last of the 10 is damaged, the 90 behind it are still joined. With two equal entries at the join, joining again adds nothing. A damaged entry is skipped, the 101st is cut, and text that isn't a list gives none |
| `persisted-state.spec.ts` | The exact JSON of both keys at 10, 11 and 100 results, and that `:v2` never has more than 10. Each key failing alone gives false, and the other is still written. A throw on either read gives null. `dropStaleResults` removes a key that adds nothing, and keeps one when `:v2`'s history is damaged |
| `wheel.store.spec.ts` | 101 spins keep 100. Clear removes the results key and empties `:v2`; Undo brings all 100 back to both; the next result ends the undo |
| `results.spec.ts` in `domain/` | `Dishes` and `dishes` count together under the newer spelling; the order of equal counts |
| `results.spec.ts` in `results/` | The button shows and hides everything and keeps focus; it is absent at 10 results. A result from another day shows its date |
| `e2e/upgrade.spec.ts` | 100 results; the list as an older version would write it after one more spin; reload: all are there. The same after a Clear: none, and the key is gone |
| `e2e/layout.spec.ts`, `a11y.spec.ts` | 100 results with the longest names at 360 px: no sideways scroll, 44 px button, axe clean, both open and closed |

- Tests need a clock that moves: two results with the same name and time count as one entry when the keys are joined.
- Entry type and check move to `results-storage.ts`, so that the two storage files don't import each other.
  `persisted-state.ts` still exports `HistoryEntry`.
- Keep the class names and ids of the history section: many tests use them.

### Checks for 7.2

| Test | Proves |
|---|---|
| `wheels-storage.spec.ts` | `eliminate` true and false survive the round trip; absent stays absent; `"yes"` reads as absent and keeps the wheel |
| `saved-wheel.spec.ts` | `planImport` keeps the mode of a replaced wheel, and calls a wheel that differs only in mode unchanged. `sameWheel` tells absent from false |
| `saved-wheels.store.spec.ts` | A load sets both with one write. Only the mode differs: the result and the options undo stay, and Undo turns it back. A mode set by hand after a load survives its Undo. After a load that changed only the options and one that changed only the mode, one Undo puts back both. After two that changed only the mode, Undo puts back the mode between them. Loading the same wheel twice keeps the way back to the first options. Rename, move, delete and replace, and their undos, keep the mode. A mode changed in another tab stops the undo of a replace and of an import |
| `saved-wheels.spec.ts` | Each message below, with and without a change of mode |
| `portable.spec.ts` | A wheel with a mode exports the same text as one without |
| `option-list.spec.ts`, `app.spec.ts` | A starter wheel and a link leave the mode alone |
| `e2e/saved-wheels.spec.ts` | Save with the mode on, turn it off, load by keyboard: the checkbox is on and the line says so; Undo. Axe, and 360 px with the longest name |

- `rename` builds a new object from name and options today, which would drop the mode.

### Checks for 7.3

| Test | Proves |
|---|---|
| `qr.spec.ts`, against the standard | The error correction codewords of its worked example, and its examples of format and version bits |
| `qr.spec.ts`, against the `qr` package | The same modules for the shortest and longest text of every version from 1 to 25, and for all 8 masks at versions 1, 7 and 25. 1,273 bytes give version 25; 1,274 give null |
| `share-link.spec.ts` | The code holds exactly the address that Copy link copies. Too long, nothing to share and hidden characters each give their message. It goes when the options change. Paused options are mentioned |
| `e2e/sharing.spec.ts` | A screenshot of the code, decoded in Node, is the link. Smallest and version 25, desktop and 360 px. Then the link opens the same wheel. An open code isn't visible in the presenter view. By keyboard, and axe |
| `e2e/contrast.spec.ts` | It decodes in all six themes, in forced colours and with more contrast |
| `e2e/offline.spec.ts` | It shows offline |
| `tests/policy.test.mjs` | The ink is darker than the ground by at least 7:1 in every theme. Only specs and `e2e/` import `qr` |
| By hand, by the owner | A phone reads a version 25 code from a desktop screen and from another phone at 360 px, before 7.3 is merged |

- The two colour tokens go in `:root`, `[data-palette='ocean']` and `[data-palette='forest']`: the policy test wants every colour
  token in each.
- To get pixels from the screenshot without another package, open it on a blank page and read it back through a canvas.
- `npm run build` must stay under the 400 kB error. Record the new size in the pull request.

## What the person sees

### Results panel

From top to bottom: title with `37 / 100`, status and Undo, "How often", the note, "Newest first", Clear history. The button
"Show all results" / "Show fewer results" (`aria-expanded`) stands above both lists, so that it doesn't move when they grow.

| Part | Text |
|---|---|
| A count | `Pizza` and `12`, read as "Pizza, 12 times" |
| Note | "Counted over the 37 spins kept here, 100 at most." With one: "Counted over the 1 spin kept here, 100 at most." |
| Time | Hour and minute as today; with the date when it isn't today |

Both lists are ordinary lists with a heading of their own. The counts aren't a live region: the result is already read out.

### Saved wheels

| When | Text |
|---|---|
| In the list, saved with the mode on | "Misfortune mode on" under the name, and as the description of Load |
| Saved or replaced with the mode on | `Saved "Dinner", with misfortune mode on.` |
| Loaded, mode changed | `Loaded "Dinner". Misfortune mode is now on. You can undo this.` (or `off`) |
| Loaded, mode the same or not stored | As today |
| Load undone, mode changed back | `Your earlier options are back. Misfortune mode is off again.` (or `on`) |
| Undone when only the mode had changed | `Misfortune mode is off again.` (or `on`) |
| Exported, a wheel has the mode on | As today, then "Misfortune mode isn't part of the file." |

### QR code

| Part | Text |
|---|---|
| Button | "Show QR code" / "Hide QR code", with `aria-expanded` |
| Under the code | "Scan it with another device to open this wheel." Then "Paused options are left out." when there are some |
| Note for both buttons | "Anyone with the link or the code can read the options." |
| Too long | "This wheel is too big for a QR code. Copy the link instead." |

## Backend tasks

None.

## Review and release

- One devsecops review at the top of the stack, over ADR 0010 and its threat model. If 7.3 is dropped, at 7.2.
- Release note: "Close or reload other open tabs", because an older tab removes misfortune mode from saved wheels.

## Decisions by the owner

All five were approved as recommended on 2026-12-23.

| # | Question | Decision |
|---|---|---|
| 1 | The QR encoder on demand, as first planned, or in the main bundle? On demand can't work with the current policy and integrity hashes together | **Main bundle.** An estimated 5 to 8 kB more. On demand means turning the integrity hashes off, and it saves no download |
| 2 | Add the dev-only package `qr` 0.7.2 to check the encoder? | **Yes.** Without it, nothing automatic reads the code as a phone would |
| 3 | When an older version has added 10 or more results or cleared them, are the older ones dropped? | **Yes.** The app can't tell the two apart, and cleared results must not come back |
| 4 | Does importing over a saved wheel keep that wheel's misfortune mode? | **Yes.** The file says nothing about it |
| 5 | Is version 25 the limit? | **Yes, if the scan by hand works.** If not, lower it before the merge; only the two limits change |
