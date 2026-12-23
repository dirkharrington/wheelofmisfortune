# Backlog

Features not built yet, grouped so that each group is one stack of pull requests, one security review and one deploy.
Work on one group at a time, in this order: 3, 4, then 5 and 6 in either order. Groups 1
(safety net) and 2 (design) are done: `docs/plans/groups-3-to-6.md` has the design, files and checks for every row below.

**Size:** S = a few files. M = one area with new tests. L = several areas. Each row is one pull request, stacked in the
order shown. The riskiest is last where possible, so it can be dropped without touching the rest.

## Group 3: Better options

Files: `src/app/domain/options.ts`, `random.ts` and `wheel-geometry.ts`, `src/app/storage/`,
`src/app/wheel/wheel.store.ts`, and the options panel in `src/app/app.html`.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 3.1 | Undo for ×, Clear all and Clear history | M | The last one can be undone, as with saved wheels |
| 3.2a | Options stored as objects under new keys, with settings in their own; nothing changes on screen | M | Existing data still loads; an old tab can't damage the new data |
| 3.2b | Weighted options (`dishes x2`), parsed by the option bar | M | Slice size and odds match the weight; saved wheels keep it |
| 3.3 | Edit an option in place | M | Same rules and messages as adding |
| 3.4 | Pause an option without removing it | S | It leaves the wheel but stays in the list |
| 3.5 | Reorder, shuffle and sort options | M | Works by keyboard and at 360 px |

## Group 4: Lists and sharing

After group 3, because the portable format carries weights. Files: `src/app/saved-wheels/`,
`src/app/domain/saved-wheel.ts`, `src/app/storage/wheels-storage.ts`, `src/app/command-bar/`.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 4.0 | Don't run inside another site's frame; read real globals only in `platform.ts` | S | A page that frames the app gets no wheel and no button; ESLint refuses `window` elsewhere |
| 4.1 | Paste a list with one option per line | S | Lines and commas both work, all or nothing |
| 4.2 | Rename and reorder saved wheels | M | Safe with two tabs open |
| 4.3 | Starter wheels: dinner, chores, yes or no | S | One click to load, with Undo |
| 4.4 | Export and import saved wheels as a file | L | A round trip loses nothing; a file over the size limit is refused before it is parsed; a bad file changes nothing |
| 4.5 | Share a wheel by link | M | The wheel sits after `#`, so it isn't sent to the server; a link over the size limit is refused before it is parsed; labels follow the usual rules; the visitor confirms before it replaces theirs, and the `#` part is cleared either way |
| 4.6 | Remove the old copy of people's data from before 3.2a | S | Deleted only by a start that found the new copy already stored; a failed read or a full storage deletes nothing |

## Group 5: Draws and show

Files: `src/app/wheel/`, `src/app/app.ts` and `app.html`, `src/styles.css`, `src/app/platform/platform.ts`.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 5.1 | Skip the animation, and choose the spin length | S | The winner is still the one already drawn (ADR 0003) |
| 5.2 | Draw several winners, or put every option in order | M | No repeats; the result can be copied |
| 5.3 | Split the options into teams | M | Team sizes differ by at most one |
| 5.4 | Full-screen presenter view | M | The wheel and winner are readable across a room; Esc leaves |
| 5.5 | Sound and confetti: a synthesised tick while spinning and a sting on the result (Web Audio, no audio files) | L | Off until turned on; volume and mute; no confetti with reduced motion |

## Group 6: Look and access

Files: `src/styles.css`, `src/app/app.ts` and `app.html`, and the theme setting in `src/app/storage/persisted-state.ts`.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 6.1 | Keyboard shortcuts help, opened with `?` | S | Lists every shortcut; focus returns on close |
| 6.2 | Update prompt (`SwUpdate.versionUpdates`) so a new version doesn't have to wait for the next visit | M | Never reloads during a spin; dismissing it still updates on the next visit |
| 6.3 | High-contrast support | M | Slices stay distinct in forced-colours mode |
| 6.4 | Extra colour themes | M | Every theme passes the contrast test in light and dark |

## Later

- Translations (L). They touch every string, so they would clash with every other group. Last and alone, with an ADR.
- A QR code for a shared link.
- Longer history with a count per option.
- Saving misfortune mode with a wheel.
- Hash-pinned Chromium download for the e2e jobs, as in chronograph, if the threat model needs it.

**Not planned:** accounts, cloud sync and live shared wheels. The app has no backend by design.

## Keep each group cheap

Most of the cost is reading code again. For scale, saved wheels logged 0.63 M tokens for the design and 1.66 M for the
build, and most reviews logged between 0.09 M and 0.73 M.

- Start each group in a fresh session, from its section here.
- Use at most one builder per stack, committing in slices that match the pull requests.
- Review once per stack, at its top commit, over the full diff against `main`.
- Deploy once and update the wiki once per stack.
- Every pull request passes `npm run check` on its own, so it is a safe place to stop. Resume from `.team/progress.md`.

Groups 5 and 6 both change `app.ts`, `app.html` and `styles.css`, as does group 3 in part, so don't run them at the same
time.

## Stacking rules

1. Each branch starts from the one below it, and its pull request targets that branch. CI runs whatever the target is.
2. Use merge commits, never squash or rebase. Commit IDs stay the same, so nothing above needs a rebase.
3. Fix review findings in a new commit at the top of the stack. If a lower branch has to change, merge it upwards.
4. If `main` has moved, merge it into the top branch before the review, even without a conflict: a clean merge can still
   break. If it moves after the review, merge it, then scan and review the new top commit.
5. To land a stack, first get CI green on every pull request, a devsecops PASS and clean scan on the top commit, and the
   owner's OK. Then point every pull request at `main` and merge the top one with
   `gh pr merge <number> --merge --match-head-commit <sha>`. GitHub should then mark the others as merged, because `main`
   contains their commits.
6. Delete the branches only after every pull request shows as merged.

A blocking finding holds the whole stack. To release the part below it, review and merge at a lower pull request,
with its own PASS and clean scan on that commit. Fixes made at the top aren't in it.
