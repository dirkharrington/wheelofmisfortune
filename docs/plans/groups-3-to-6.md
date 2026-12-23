# Plan: groups 3 to 6

- Status: **Approved** by the user on 2026-12-22, with the decisions at the end
- Decisions: ADR 0006 (options, storage, settings), 0007 (files, links, privacy), 0008 (framing), 0009 (browser features)
- Contract: `contracts/modules.md` 3.0.0 and the schemas it lists
- Builder: at most one ux-frontend for each group. No backend, no new dependencies, no change to the security policy

## Goal

Settle once what groups 3 to 6 share, so that each group builds without another design pass.

**Not here:** screen layouts beyond what a rule needs, and everything under "Later" in the backlog.

## How it fits together

```mermaid
flowchart LR
  UI["App, panels, command bar"] --> WS["WheelStore: options, draw, undo"]
  UI --> SWS["SavedWheelsStore: list, undo"]
  UI --> SET["SettingsStore"]
  SWS -->|replaceOptions| WS
  WS --> K1[("wheelofmisfortune:v2")]
  SWS --> K2[("wheelofmisfortune:wheels:v2")]
  SET --> K3[("wheelofmisfortune:settings:v1")]
  OLD[(":v1 keys, read only")] -.->|when a new key is absent| WS & SWS & SET
  FILE["File"] -->|size check| PF["Platform"]
  LINK["Address after #"] --> PF
  PF --> P["domain/portable.ts: length, decode, parse, rules"]
  P -->|preview, then a click| UI
  UI -->|copy, save| PF
```

Everything that comes in from a file, a link or storage passes a validator before a store sees it.

## Undo

| | Options | Results | Saved wheels (exists) |
|---|---|---|---|
| Covers | ×, Clear all, sort, shuffle, a starter wheel, a link | Clear history | Load, replace, delete, import |
| Kept | The list before, one step, in memory | The results before, one step, in memory | As in ADR 0005 |
| Ends | At the next change to the options, or a reload | At the next result, or a reload | As in ADR 0005 |
| Button | In the options panel | In the results panel | In its own panel |

- At most one of "undo a load" and "undo an options change" can be live, because each ends when the options change again.
  The two stores need no link between them.
- Edit, pause and move by one have no undo of their own: the same control reverses them.
- After ×, Clear all or Clear history, focus moves to that panel's Undo button, as in saved wheels. Focus must not fall to
  the page, where the next Space would spin.
- Clear history becomes disabled during a spin. Otherwise the result that lands a moment later would end its undo.
- Rejected: one undo for the whole app (clearing the results would throw away the way back for the options), several steps
  (more to explain than it is worth), and keeping undo in storage (cleared words would stay on the device).

## Frontend tasks

Each row is one pull request, stacked in this order. Every one passes `npm run check` (lint, types, 100% coverage, policy
tests, build) and `npm run e2e`; the check column names what proves that row. Each `.ts` file brings its `.spec.ts`. Nothing
inside a group runs in parallel: the rows share files.

### Group 3: Better options

| PR | Output | Check that proves it | Files |
|---|---|---|---|
| 3.1 | Undo for ×, Clear all and Clear history | `wheel.store.spec.ts`: undo restores the order, lapses as in the table, and doesn't revive a load's undo. `app.spec.ts`: focus after each | `src/app/wheel/wheel.store.ts`, `src/app/app.ts`, `app.html`, `src/styles.css`, `e2e/wheel.spec.ts` |
| 3.2a | Options as objects, the three keys, `SettingsStore` with the theme. Nothing changes on screen | `persisted-state.spec.ts`, `wheels-storage.spec.ts`, `settings-storage.spec.ts`: the exact JSON; `:v1` loads when the new key is absent and is never written; a damaged `:v2` doesn't fall back; unknown settings survive a write; the old theme survives the first write of another setting; a stored `dishes x2` stays a label. `e2e/upgrade.spec.ts`: start with `:v1` data, change something, then write `:v1` as an old tab would; the new data is unharmed | `src/app/domain/options.ts`, `saved-wheel.ts`, `settings.ts`, `wheel-geometry.ts`, `src/app/storage/*`, `src/app/settings/settings.store.ts`, `src/app/wheel/*`, `src/app/saved-wheels/*`, `src/app/command-bar/command-bar.ts`, `src/app/app.ts`, `app.html`, `e2e/fixtures.ts`, `e2e/upgrade.spec.ts` |
| 3.2b | Weights: typing, draw, slices, and where they are shown | `random.spec.ts`: over every draw below the total, each option wins exactly its weight. `wheel-geometry.spec.ts`: the pointer lands on the winner at both ends of the jitter, for mixed weights and 2 to 24 options; a slice over 180 degrees draws the long way round. `options.spec.ts`: the round trip of `formatOption`, `x0`, `x11`, `X2`, `boxx2`, `Model x2 x1`; a label with nothing visible is refused when typed and still loads when stored. `e2e/layout.spec.ts`: one x10 among 24 | `src/app/domain/options.ts`, `random.ts`, `wheel-geometry.ts`, `src/app/wheel/wheel.ts`, `wheel.html`, `label-fit.ts`, `wheel.store.ts`, `src/app/command-bar/*`, `src/app/app.html`, `src/styles.css`, `README.md`, `e2e/*` |
| 3.3 | Edit an option in place | `options.spec.ts`: same errors as adding, plus `several` and `missing`; its own name in another case is allowed. `app.spec.ts`: Enter saves, Esc cancels, focus returns to the row | `src/app/domain/options.ts`, `src/app/wheel/wheel.store.ts`, a new `src/app/options/` component taken out of `app.html`, `src/styles.css` |
| 3.4 | Pause an option | `wheel.store.spec.ts`: never drawn, counts for duplicates and the 24, Spin needs two active. Axe with a paused row | `src/app/wheel/wheel.store.ts`, `src/app/options/*`, `src/styles.css` |
| 3.5 | Move, shuffle, sort | `random.spec.ts`: every order of three comes up equally often. `e2e/layout.spec.ts` at 360 px: no sideways scroll, 44 px targets | `src/app/domain/random.ts`, `src/app/wheel/wheel.store.ts`, `src/app/options/*`, `src/styles.css` |

- At rest a row shows two buttons at most, Edit and ×. Pause and the move buttons show while the row is open for editing:
  five 44 px buttons don't fit beside a label at 360 px.
- The list shows a weight as `×2` and the wheel's description includes it, so it isn't told by slice size alone.
- The preview line under the bar says what will happen: `Press Enter to add dishes (weight 2).`

### Group 4: Lists and sharing

| PR | Output | Check that proves it | Files |
|---|---|---|---|
| 4.0 (new) | The app doesn't run in a frame; real globals only in `platform.ts` | `e2e/framing.spec.ts`: a page that frames the app sees no wheel, no button, and Space does nothing. ESLint's `no-restricted-globals` refuses `window`, `document`, `navigator`, `location`, `history`, `localStorage`, `sessionStorage`, `globalThis`, `self`, `top`, `parent`, `crypto`, `fetch` and `matchMedia` outside `platform.ts`. | `src/app/platform/platform.ts`, `src/app/app.config.ts`, `src/app/app.ts`, `app.html`, `src/app/testing/fake-platform.ts`, `eslint.config.mjs`. In the main session: `CLAUDE.md` and `docs/security/csp.md` |
| 4.1 | Paste a list, one option per line | `options.spec.ts`: lines, commas and both. `command-bar.spec.ts`: a paste over the limit is refused whole, not cut | `src/app/domain/options.ts`, `src/app/command-bar/*`, `e2e/wheel.spec.ts` |
| 4.2 | Rename and move saved wheels | `saved-wheels.store.spec.ts`: with another tab's change in storage first, both changes survive; `exists`, `missing` | `src/app/saved-wheels/*`, `src/styles.css`, `e2e/saved-wheels.spec.ts` |
| 4.3 | Starter wheels | `starters.spec.ts`: every one passes the option rules. `app.spec.ts`: one click, then Undo | `src/app/domain/starters.ts`, `src/app/options/*` or `src/app/saved-wheels/*` |
| 4.3b (new) | Nothing is saved over a list that couldn't be read, and the page says when changes aren't kept (ADR 0006) | `persisted-state.spec.ts`: null on a throwing read of either key, the defaults without storage; `atMs` at and above the maximum. `wheel.store.spec.ts`: after a failed read no change is written, even once reads work again; `saving` follows each write. `app.spec.ts`: both messages, and the message goes after a write that works | `src/app/storage/persisted-state.ts`, `src/app/wheel/wheel.store.ts`, `src/app/app.ts`, `app.html` or `src/app/options/*`, `src/styles.css` |
| 4.4 | Export and import a file; the new privacy wording | `portable.spec.ts`: the round trip of ten full wheels with the longest labels fits the limit and loses nothing; each rule broken once; a stored invisible label makes export refuse and name the wheel; unknown field, higher version, `__proto__`. `platform.spec.ts`: a file over the limit is never read. `saved-wheels.store.spec.ts`: a refused import writes nothing. `e2e/sharing.spec.ts`: save and open a file under the real policy, in all three browsers | `src/app/domain/portable.ts`, `saved-wheel.ts`, `options.ts`, `src/app/platform/platform.ts`, `src/app/testing/fake-platform.ts`, `src/app/saved-wheels/*`, `src/app/app.html` (footer), `README.md`, `e2e/sharing.spec.ts` |
| 4.5 | Share by link | `portable.spec.ts`: the length is checked before decoding; the largest wheel fits; paused options are left out, and a link that has one is refused; a long `#` part that isn't ours is left alone. `app.spec.ts`: nothing changes before the click, the `#` part goes after either answer and at once when refused, other `#` parts stay. `e2e/sharing.spec.ts`: a full link, a cut link, a hostile label, a changed `#` in an open tab, the clipboard refused; axe on the offer | `src/app/domain/portable.ts`, `src/app/platform/platform.ts`, `src/app/testing/fake-platform.ts`, a new `src/app/sharing/`, `src/app/app.ts`, `app.html`, `src/styles.css`, `e2e/sharing.spec.ts` |
| 4.6 (new) | The `:v1` keys are removed (ADR 0006, points 16 to 18) | `old-keys.spec.ts`: a start that wrote a new key deletes nothing; the next one does; a read that throws, a full storage and a write that doesn't read back all leave everything; a missing old key writes nothing; a damaged new key keeps the old one, and for `:v2` also after the next change; with a sample option in `:v2`, the old wheel is kept if it lacks that sample or has a label that `:v2` lacks, compared exactly, and goes otherwise; each old key on its own; a settings value over 4,096 characters, a repeated wheel name and an eleventh wheel aren't usable; the theme moves even when the old list is damaged; a damaged old key never stores the defaults; the old theme survives. `e2e/upgrade.spec.ts`: two starts from `:v1` data, and one with an old tab writing in between | `src/app/storage/old-keys.ts`, the stores' start, `e2e/upgrade.spec.ts` |

- The option bar is an `<input>`, which joins pasted lines, and its `maxlength` cuts a long paste without a word. 4.1 handles
  the paste event itself, turns line breaks into commas, and drops `maxlength` in favour of the message.
- 4.1 also fixes two small leftovers: the bar can keep its text when an option is typed and submitted within one frame, and an
  open edit keeps saying "no longer on the wheel" after Undo has brought the option back.
- The file field needs its value reset after each choice, or choosing the same file again does nothing.

### Group 5: Draws and show

| PR | Output | Check that proves it | Files |
|---|---|---|---|
| 5.1 | Spin length, and a way to skip a running spin | `wheel.store.spec.ts`: the winner after a skip is the one drawn. `e2e/animation.spec.ts`: after a skip the wheel stands still on the winner | `src/app/domain/settings.ts`, `src/app/storage/settings-storage.ts`, `src/app/wheel/*`, `src/app/app.ts`, `app.html`, `src/styles.css` |
| 5.2 | Draw several, or all in order; copy the result | `random.spec.ts`: no repeats, and the odds of the first two places are exact for small weights | `src/app/domain/random.ts`, a new `src/app/draws/`, `src/app/app.html`, `src/styles.css` |
| 5.3 | Teams | `random.spec.ts`: for 2 to 24 options and every team count, sizes differ by at most one and nobody is left out | `src/app/domain/random.ts`, `src/app/draws/*` |
| 5.4 | Presenter view | `app.spec.ts`: works when full screen is refused, and leaves on Esc and on the browser's own exit. `e2e/layout.spec.ts`: result size at 1280 px | `src/app/platform/platform.ts`, `src/app/testing/fake-platform.ts`, `src/app/app.ts`, `app.html`, `src/styles.css` |
| 5.5 | Sound and confetti | `sound.spec.ts`: one tick for each border crossed, all within the spin. `app.spec.ts`: silent by default, silent when off, stopped by a skip, no confetti with reduced motion | `src/app/domain/sound.ts`, `settings.ts`, `src/app/storage/settings-storage.ts`, `src/app/platform/platform.ts`, `src/app/testing/fake-platform.ts`, `src/app/wheel/*`, `src/app/app.ts`, `app.html`, `src/styles.css` |

- Setting a CSS transition time to 0 doesn't stop a transition that is already running. A skip has to set
  `transition-property: none` through a class.
- Several winners, orders and teams leave paused options out. They aren't added to Recent results, and misfortune mode
  doesn't apply to them. Teams ignore weights, and the screen says so.

### Group 6: Look and access

| PR | Output | Check that proves it | Files |
|---|---|---|---|
| 6.1 | Shortcuts help on `?` | `app.spec.ts`: opens, lists every shortcut, returns focus; `?` typed in a field stays text | `src/app/app.ts`, `app.html`, `src/styles.css`, `README.md` |
| 6.2 | Update prompt | `platform.spec.ts`: only `VERSION_READY` counts. `app.spec.ts`: no reload without a click, or during a spin. `e2e/offline.spec.ts`: two builds served in turn; after Later, the next load is the new one | `src/app/platform/platform.ts`, `src/app/testing/fake-platform.ts`, `src/app/app.ts`, `app.html`, `src/styles.css`, `e2e/offline.spec.ts`, `scripts/serve-dist.mjs` |
| 6.3 | High contrast | An end-to-end run with forced colours: slices have visible borders and labels, and each row ties to its slice without colour | `src/styles.css`, `src/app/options/*`, `e2e/a11y.spec.ts` |
| 6.4 | More colour themes | `tests/policy.test.mjs` checks label contrast for every theme, light and dark. Axe in each | `src/styles.css`, `src/app/domain/settings.ts`, `src/app/storage/settings-storage.ts`, `src/app/app.ts`, `app.html`, `tests/policy.test.mjs` |

- Today's contrast test fails if a slice colour is defined more than once, so 6.4 has to rewrite it to check each theme.

## Backend tasks

None.

## Review and release

- One devsecops review at the top of each stack. Group 3: ADR 0006. Group 4: the threat model in ADR 0007, ADR 0008, and points 16 to 18 of
  ADR 0006 with its section on failing storage.
  Groups 5 and 6: ADR 0009.
- Before group 4's review, the main session changes `docs/security/accepted-risks.md` to the wording in ADR 0008.
- A release that contains 3.2a is fixed forward, not rolled back (ADR 0006).
- Group 3's release note says to close or reload other open tabs (ADR 0006). The new keys are written from 3.2a on, so the
  note goes with whichever release first contains it.

## Order and size, compared with the backlog

- The order of groups and rows stays.
- 3.2 (L) becomes 3.2a (M: model and storage) and 3.2b (M: weights). Only 3.2a can affect stored data, so it deserves a
  review of its own size.
- 3.4 drops to S, because 3.2a brings the model. 4.4 grows to L, because it builds the format that 4.5 (then M) reuses.
- 4.3b is new (S), from group 3's review. It has to ship before or with 4.6.
- 4.0 is new (S), at the bottom of group 4. 4.6 is new (S), at the top: it is the only step that deletes data, so it can be
  dropped alone.

## Decided by the owner on 2026-12-22

1. The app refuses to run in a frame (ADR 0008, option B). Nobody can embed the wheel in another page.
2. Changes made in a tab still running the old version, after the new one has saved something, don't reach the new version.
3. Weights go from 1 to 10.
4. Paused options stay out of links. Files keep them.
5. The privacy wording in ADR 0007 and the footer.
6. The two new colour themes are `ocean` and `forest`.
7. Group 4 removes the old copy of people's data, once the new one is safely stored.
