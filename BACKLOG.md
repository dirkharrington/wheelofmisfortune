# Backlog

Features not built yet, grouped so that each group is one stack of pull requests, one security review and one deploy.
Groups 1 to 6 are done: safety net, design, better options, lists and sharing, draws and show, look and access. Group 7 is
designed and comes next. What is under "Later" isn't grouped or designed yet.

**Size:** S = a few files. M = one area with new tests. L = several areas. Each row is one pull request, stacked in the
order shown. The riskiest is last where possible, so it can be dropped without touching the rest.

## Group 7: Results and sharing

Design: `docs/adr/0010-results-saved-mode-and-qr-code.md`. Tasks and checks: `docs/plans/group-7.md`.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 7.1 | Keep the last 100 results, with a count per option | M | Counts match the kept results, old results carry over, and Clear history and its Undo cover all |
| 7.2 | Save misfortune mode with a wheel | M | Loading sets the saved mode and says so; Undo puts back the options and the mode |
| 7.3 | QR code for a shared link | M | Another decoder reads every code back to the same link, it works offline, and a phone scans the largest |

## Later

- Translations (L). They touch every string, so they would clash with every other group. Last and alone, with an ADR.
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
