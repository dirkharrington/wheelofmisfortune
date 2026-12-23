# Backlog

Features not built yet, grouped so that each group is one stack of pull requests, one security review and one deploy.
Work on one group at a time, in this order: 1, 2, 3, 4, then 5 and 6 in either order.

**Size:** S = a few files. M = one area with new tests. L = several areas. Each row is one pull request, stacked in the
order shown. The riskiest is last where possible, so it can be dropped without touching the rest.

## Group 1: Safety net

No contract change, so no builder agent. Files: `.github/workflows/`, `tests/`, `scripts/`, `docs/security/`,
`src/app/app.ts` and `src/app/app.html`.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 1.1 | Test fonts survive a slow package mirror. All four download attempts in `ci.yml` (10, 15, 30 and 60 s) can run out, which blocked a deploy on 2026-12-22 | S | A slow mirror no longer fails the browser jobs, a hung one still ends in a clear error, and a normal run takes no longer than before |
| 1.2 | Double-click leftovers: Spin (with reduced motion it spins twice) and the misfortune mode box (a double-click on × can land on it) | S | A double-click on either acts once; e2e covers both |
| 1.3 | Trojan Source scan: hidden text-direction characters in the source, as in chronograph | S | A check fails on a planted one |
| 1.4 | Live-site check after each deploy, as in chronograph's `check-pages.sh`: compare the deployed index, manifest and `ngsw-worker.js` with the build | S | The deploy run fails if they differ |
| 1.5 | Firefox and WebKit e2e on a schedule | M | A weekly run covers both; pull request checks take no longer than before |
| 1.6 | Trusted Types (`require-trusted-types-for 'script'`) | M | The app and Angular's service-worker registration work under it; if they can't, drop it and record why |

## Group 2: Design pass

One architect, one pull request, for every contract and storage decision that groups 3 to 6 need. Builders can't start
until the contract is on `main`, so one pass replaces several.

- **Option model:** weights and paused options, and whether they need a new storage key. Today's reader resets the whole
  list if an option isn't plain text. Saved wheels already store options as objects, but an older open tab would drop the
  weights (ADR 0005).
- **Portable wheel format:** one format for export, import and links, treated as untrusted input.
- **Risks and promises that sharing changes:** links, files and the clipboard act outside the browser, so the accepted
  framing risk (`docs/security/accepted-risks.md`) needs the owner's decision again, and ADR 0004's "never leave the
  device" needs new wording.
- **New `Platform` methods:** sound, clipboard, files, full screen and app updates.

## Group 3: Better options

Files: `src/app/domain/options.ts`, `random.ts` and `wheel-geometry.ts`, `src/app/storage/`,
`src/app/wheel/wheel.store.ts`, and the options panel in `src/app/app.html`.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 3.1 | Undo for ×, Clear all and Clear history | M | The last one can be undone, as with saved wheels |
| 3.2 | Weighted options (`dishes x2`), parsed by the option bar | L | Slice size and odds match the weight; saved wheels keep it; existing data still loads |
| 3.3 | Edit an option in place | M | Same rules and messages as adding |
| 3.4 | Pause an option without removing it | M | It leaves the wheel but stays in the list |
| 3.5 | Reorder, shuffle and sort options | M | Works by keyboard and at 360 px |

## Group 4: Lists and sharing

After group 3, because the portable format carries weights. Files: `src/app/saved-wheels/`,
`src/app/domain/saved-wheel.ts`, `src/app/storage/wheels-storage.ts`, `src/app/command-bar/`.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 4.1 | Paste a list with one option per line | S | Lines and commas both work, all or nothing |
| 4.2 | Rename and reorder saved wheels | M | Safe with two tabs open |
| 4.3 | Starter wheels: dinner, chores, yes or no | S | One click to load, with Undo |
| 4.4 | Export and import saved wheels as a file | M | A round trip loses nothing; a file over the size limit is refused before it is parsed; a bad file changes nothing |
| 4.5 | Share a wheel by link | L | The wheel sits after `#`, so it isn't sent to the server; a link over the size limit is refused before it is parsed; labels follow the usual rules; the visitor confirms before it replaces theirs, and the `#` part is cleared either way |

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
   contains their commits. This is untested here, so check it on group 1.
6. Delete the branches only after every pull request shows as merged.

A blocking finding holds the whole stack. To release the part below it, review and merge at a lower pull request,
with its own PASS and clean scan on that commit. Fixes made at the top aren't in it.
