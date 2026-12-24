# Backlog

Features not built yet, grouped so that each group is one stack of pull requests, one security review and one deploy.
Groups 1 to 7 are done: safety net, design, better options, lists and sharing, draws and show, look and access, results.
The months, reasons and limits are in `docs/plans/roadmap-2027.md`.

**Size:** S = a few files. M = one area with new tests. L = several areas. Each row is one pull request, stacked in the
order shown. The riskiest is last where possible, so it can be dropped without touching the rest.

## Group 8: Spanish (January)

Design: `docs/adr/0011-spanish.md`. Tasks and checks: `docs/plans/group-8.md`. 8.1 and 8.2 land first
and go live. 8.3 follows by itself after that: an old list could be lost otherwise.
Still to do: a fluent reader reads every Spanish text. The owner let 8.3 go live without it (ADR 0011 point 20).

| PR | Feature | Size | Done when |
|---|---|---|---|
| 8.1 | Every text in one catalogue, English only | L | No expected text in any test changes, and a text outside the catalogue fails a check |
| 8.2 | How a language is chosen, with English as the only one | M | Nothing new to see, and an old list is safe beside Spanish samples |
| 8.3 | Spanish, the menu, dates and sorting | L | The Spanish end-to-end tests pass on phone and desktop |

## Group 9: Firm ground (February)

Tasks and checks: `docs/plans/group-9.md`, proposed and waiting for the owner's approval. 9.1 to 9.3 land first; 9.4 follows
after the round on real devices.

No contract change. The data design for groups 10 to 14 is written at the same time, in `docs/` and `contracts/` only.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 9.1 | Split `saved-wheels.ts`, `board.ts` and `option-list.ts`, which every later group touches | M | Same behaviour; the e2e tests pass unchanged |
| 9.2 | PNG icons for the iPhone home screen, and install screenshots | S | Installs with the right icon on a real iPhone |
| 9.3 | Version number in the app, `CHANGELOG.md`, issue templates, stale README lines | S | A bug report can name its version |
| 9.4 | Fixes from the first round on real devices | M | Each finding is fixed or listed |

## Group 10: New saved data (March)

| PR | Feature | Size | Done when |
|---|---|---|---|
| 10.1 | New storage keys, and the move from the old ones | L | Old data loads; an old tab left open can't damage the new data |
| 10.2 | Up to 200 options (the design settles the number), with a search box in the list | L | The largest wheel spins smoothly on a phone |
| 10.3 | Files and links, version 2 | M | Version 1 still opens; a wheel that fits version 1 is still written that way |
| 10.4 | Back up and restore everything in one file | M | A round trip loses nothing the rules allow; a preview comes first; a bad file changes nothing |

## Group 11: Fairer turns (April)

| PR | Feature | Size | Done when |
|---|---|---|---|
| 11.1 | Results remember their wheel, with counts per wheel | M | Older results show as "no wheel" |
| 11.2 | Take back a single result that didn't count | S | The counts follow, and it can be undone |
| 11.3 | Fairer turns: winning lowers an option's chance next time. Off by default, visible when on | L | The chances shown are always the real ones; a statistical test proves them |

## Group 12: Everyday use (May)

| PR | Feature | Size | Done when |
|---|---|---|---|
| 12.1 | Switch saved wheels from the top bar and by keyboard | S | Two key presses |
| 12.2 | Match two wheels, such as people and chores | L | Everyone gets a match, and the result can be copied |
| 12.3 | Send a result through the device's share menu, or copy it | S | Works on phones; copies elsewhere |

## Group 13: Big draws (July)

| PR | Feature | Size | Done when |
|---|---|---|---|
| 13.1 | Load names from a text or CSV file; repeated names can count as extra entries | M | A preview comes before any change; size and rows are limited |
| 13.2 | Prize draw: named prizes, shown one at a time, with reserves | L | Nobody wins twice unless allowed |
| 13.3 | Save results as CSV | S | Opens safely in a spreadsheet: a name can't run as a formula |

## Group 14: Stream view (August)

| PR | Feature | Size | Done when |
|---|---|---|---|
| 14.1 | A colour for each option, from tested theme colours only | M | Passes the contrast test in every theme |
| 14.2 | A title for the wheel, shown in the presenter view | S | Fits at every size |
| 14.3 | Stream view: only the wheel and the winner, on a see-through or plain background | L | Works as a browser source in OBS, and never loads a wheel unasked |

## Group 15: Proof of a fair draw (September)

Starts with a trial of two days at most. If it can't be made simple and honest, only 15.1 is built.

| PR | Feature | Size | Done when |
|---|---|---|---|
| 15.1 | Remove the storage keys that 10.1 replaced | S | Nothing goes before the new keys are stored and usable |
| 15.2 | A record of a draw, to copy or show as a QR code | L | One fingerprint fixes the list and the secret number before the draw |
| 15.3 | Check a record in the app | M | A changed list, number or winner is refused |

## Group 16: Open slot (November)

Chosen in October: a third language, spoken results, printing, seasonal themes, or what people ask for. Also the buffer if an
earlier group slips.

## Later

- Hash-pinned Chromium download for the e2e jobs, as in chronograph, if the threat model needs it.

**Not planned:** accounts, cloud sync and live shared wheels. The app has no backend by design.

## Keep each group cheap

Most of the cost is reading code again. For scale, recent groups logged up to 1.9 M tokens for the design, 2.5 to
4.7 M for each pull request of the build, and 3 to 5.6 M for the reviews of a stack.

- Start each group in a fresh session, from its section here.
- Use at most one builder per stack, committing in slices that match the pull requests.
- Review once per stack, at its top commit, over the full diff against `main`.
- Deploy once per stack. The wiki pages change in `wiki/`, in the same stack (ADR 0012).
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
7. At most 4 pull requests in a stack, and one stack open at a time.
8. Run Firefox and WebKit (`browsers.yml`) on the top commit before the review, not alongside it. In group 7 WebKit failed
   after the review had passed, and the last commit needed another one.
9. Dependabot pull requests land between stacks. `main` stays still from the review to the landing, except for security fixes.
10. The next design may be written while a stack is in review, but it lands after that stack.
11. Changes nobody sees, such as file splits and new storage, go at the bottom. They can land alone if the top is held up.

A blocking finding holds the whole stack. To release the part below it, review and merge at a lower pull request,
with its own PASS and clean scan on that commit. Fixes made at the top aren't in it.
