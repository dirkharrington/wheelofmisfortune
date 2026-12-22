# Plan: saved wheels

- Status: approved by the user on 2026-12-22
- Decisions and threat model: `docs/adr/0005-saved-wheels.md`
- Contract: `contracts/modules.md` 1.1.0 (additions, and `normalizeLabel` now composes to NFC last), `contracts/saved-wheels.schema.json`
- Builder: one ux-frontend. There is no backend and there are no new dependencies.

## Goal

Name the current wheel, keep up to 10, and load one with a click, without silently losing a saved wheel or unsaved options.

**Out of scope for the first version:** renaming, reordering, export, import and sharing, weights, saving misfortune mode
with a wheel, showing which wheel is loaded, filling in the loaded name for the next save, live updates between tabs,
more than one step of undo, and new keyboard shortcuts.

## How it fits together

```mermaid
flowchart LR
  UI["SavedWheels component"] -->|save, load, remove, undo| SWS["SavedWheelsStore"]
  SWS -->|checkSave| D["domain/saved-wheel.ts"]
  UI -->|checkSave for the live line| D
  SWS -->|options, spinning, replaceOptions| WS["WheelStore"]
  SWS -->|read, then write| WST["storage/wheels-storage.ts"]
  WST --> K2[("wheelofmisfortune:wheels:v1")]
  WS --> K1[("wheelofmisfortune:v1, unchanged")]
```

`SavedWheelsStore` holds the rules and the undo. The component only shows messages and moves focus. It tells `App` when a
wheel was loaded, with an output, because the Spin button belongs to `App`.

## The panel

A new "Saved wheels" panel (count `n / 10`) sits between Options and Recent results, on desktop and phones. From top to
bottom:

1. A form: the field "Save this wheel as", and a Save button that reads **Replace** when the typed name is already saved.
2. The status line (`role="status"`), then an Undo button beside it, outside the live region, while `canUndo()` is true.
3. The list: name, **Load**, and a × delete button. Empty state: "No saved wheels yet.", or "Saved wheels can't be read:
   this browser's storage is blocked." while `unreadable()` is true.

Long names wrap. Reuse the `command-bar-*`, `button` and `icon-button` classes. Give the list its own classes, not
`.option`, because existing tests count those.

| Control | Accessible name |
|---|---|
| Load | `Load Dinner` |
| × | `Delete saved wheel Dinner` |
| Undo | `Undo` |

### Messages

| When | Text |
|---|---|
| Typing a new name | `Press Enter to save the wheel as "Dinner".` |
| Typing a saved name | `Press Enter to replace the saved wheel "Dinner".` |
| Saved | `Saved "Dinner".` |
| Replaced | `Replaced "Dinner". You can undo this.` |
| Loaded | `Loaded "Dinner".`, plus ` You can undo this.` when `canUndo()` is true |
| Deleted | `Deleted "Dinner". You can undo this.` |
| Load undone | `Your earlier options are back.` |
| Restored | `Restored "Dinner".` |
| `empty-name` | `Type a name first.` |
| `name-too-long` | `A name can be 40 characters at most.` |
| `no-options` | `Add an option to the wheel before saving it.` |
| `full` | `You can keep 10 wheels at most. Delete one first.` |
| `exists` | `A wheel with that name is already saved. Nothing was changed.` |
| `missing` | `That wheel is no longer saved.` |
| `spinning` | `Wait for the wheel to stop.` |
| `storage` | `Nothing was changed: this browser's storage is blocked or full.` |

Typing clears the last outcome, as in the option bar. An outcome that offers Undo also clears when that undo lapses, so the
line never promises an undo that is gone.

### Keyboard and focus

| After | Focus |
|---|---|
| Save or Replace | Stays where it was. The field empties on success and keeps its text on failure |
| Load | Moves to Spin, without scrolling, once the new options are rendered. Stays on that Load button if Spin is disabled (fewer than two options) or the load failed |
| Delete | Moves to Undo, so a second press restores the wheel instead of deleting another |
| Undo | Moves to the Load button of the wheel it concerned, or to the name field if that wheel is gone |
| `missing`, when the row disappears | Moves to the name field |

- Esc in the name field clears it. Space and `/` keep working as they do now: a focused field or button handles its own
  Space, so Space on Load loads and doesn't spin. The next Space is on Spin, so it spins the loaded wheel.
- Load, ×, Undo, Spin and Enter in the name field ignore repeated keydowns (`event.repeat`), so holding a key acts once.
- Focus must never fall back to the page body, where the next Space would spin.
- Load, delete and Undo are disabled while the wheel spins. The form stays usable and answers with the `spinning` message,
  as the option bar does.

## Before building

The user approved the plan on 2026-12-22. The ADR, contract and this plan go to `main` first, which the gate requires.

## Frontend tasks

Tasks 1 and 3 can run in parallel. The rest run in order. After every task, `npm run lint`, `npm run typecheck` and
`npm run test:ci` (with 100% coverage) pass.

| # | Output | Check | Files |
|---|---|---|---|
| 1 | `normalizeLabel` composes to NFC last. Name and save rules: `isValidName`, `checkSave`, messages | `options.spec.ts`: `Cafe` + U+200E + U+0301 is accepted and still valid when read back. `saved-wheel.spec.ts` covers each error, their order, and names that differ only by case | `src/app/domain/options.ts`, `.spec.ts`, `src/app/domain/saved-wheel.ts`, `.spec.ts` |
| 2 | Storage: `parseWheels`, `readWheels`, `writeWheels`; export `isRecord` and `readOptions` | `wheels-storage.spec.ts` asserts the exact JSON written, one damaged wheel among ten, and `null` when the read fails | `src/app/storage/wheels-storage.ts`, `.spec.ts`, `src/app/storage/persisted-state.ts` |
| 3 | `WheelStore.replaceOptions` | `wheel.store.spec.ts`: options replaced and persisted, result cleared, mode, rotation and history kept, refused while spinning | `src/app/wheel/wheel.store.ts`, `.spec.ts` |
| 4 | `SavedWheelsStore`, with undo (needs 1, 2 and 3) | `saved-wheels.store.spec.ts` covers every rule in the contract, with a second tab simulated by writing to the same storage | `src/app/saved-wheels/saved-wheels.store.ts`, `.spec.ts` |
| 5 | The panel, its styles, and its place in the app | `saved-wheels.spec.ts` covers the messages, focus table and disabled states; `app.spec.ts` still passes | `src/app/saved-wheels/saved-wheels.ts`, `.html`, `.spec.ts`, `src/app/app.ts`, `app.html`, `src/styles.css` |
| 6 | End-to-end, axe and layout tests | `npm run e2e` passes on desktop and phone | `e2e/saved-wheels.spec.ts`, `e2e/a11y.spec.ts`, `e2e/layout.spec.ts`, `e2e/fixtures.ts` |
| 7 | User docs: README feature and layout table; the item removed from the backlog | `npx prettier --check README.md BACKLOG.md` | `README.md`, `BACKLOG.md` |

## Backend tasks

None.

## Review

Before the review, the main session widens the framing entry in `docs/security/accepted-risks.md` on the build branch to
"the options, saved wheels, recent results, misfortune mode and theme". The user accepted that wording on 2026-12-22. One
devsecops then reviews the branch against the table in ADR 0005.

## Acceptance criteria

1. A wheel can be saved, loaded with one click and deleted, by mouse, touch and keyboard alone. It survives a reload.
2. The value under `wheelofmisfortune:v1` keeps its shape, and a user with only that key sees their wheel unchanged.
3. Two tabs that each save a wheel end up with both.
4. A failed save shows a message, keeps the typed name and leaves the stored list as it was.
5. Loading over unsaved options, replacing and deleting can each be undone.
6. After misfortune mode removes options, loading the saved wheel brings them back, and the mode stays on.
7. Nothing in the panel changes a wheel or the list during a spin.
8. An 11th wheel, an empty name, a name over 40 characters and an empty wheel are each refused with a message.
9. At 360 px with ten 40-character names, nothing scrolls sideways and every control is at least 44 px.
10. Axe finds nothing in the new states, in both themes.

## Test cases that matter most

- **Stale tab, save:** the tab shows no wheels, storage gains "A", then the tab saves "B". Both are stored.
- **Stale tab, same name:** storage gains "Dinner", then the tab saves "dinner" as new. It gets `exists` and the stored wheel
  is intact. The next submit replaces it.
- **Read fails, write would work:** `failReads` is on and the user saves. The result is `storage`, and once reads work again
  the stored list is unchanged.
- **Write fails:** `failWrites` is on for save, replace, delete and restore. `wheels()` and storage are unchanged, and a
  pending undo is kept.
- **One damaged wheel among ten:** a wrong type, a label over 40 code points, a duplicate label, an empty list and a name
  that isn't normalised each lose only their own wheel.
- **Forward compatibility:** an option with an unknown `weight` property loads as its label.
- **Whatever is accepted reads back:** names and options with bidi characters between a letter and its accent are saved, then
  read again unchanged, under both keys.
- **Undo a replace after another tab replaced it too:** `exists`, and the other tab's version is intact.
- **First read fails:** the panel says storage can't be read, not "No saved wheels yet."
- **Unparseable stored text:** the list is empty and the next save works.
- **Invisible name:** a name of only U+200B is refused as empty. A visible character is one that is neither white
  space, a control character nor `\p{Default_Ignorable_Code_Point}`.
- **Holding Enter in the name field, stale tab:** the first submit gets `exists`; the repeats don't replace the stored wheel.
- **Holding Enter on Load (e2e):** the wheel loads and doesn't spin.
- **Loading twice:** load over unsaved options, then load the same wheel again. Undo still brings back the unsaved options.
- **Undo lapses:** load, then add an option. Undo disappears and the added option stays.
- **Undo a delete after the name is reused in another tab:** `exists`, and the other tab's wheel is intact.
- **Load, then Space:** after a load by mouse or keyboard, Space spins the loaded wheel, and the page hasn't scrolled at
  360 px. After loading a wheel with one option, focus is still on Load.
- **Delete by keyboard:** press Space on ×, then Space again. The wheel is restored and nothing spins.
- **Hostile name:** `<img src=x onerror=alert(1)>` shows as text and causes no CSP report.
- **Two real tabs (e2e):** two pages in one browser context, each saving a wheel, then a reload shows both.
- **Axe:** the panel with wheels and Undo showing, and with an error showing, in light and dark.
