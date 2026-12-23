# Roadmap 2027

- Status: approved by the owner on 2026-12-23. Each group still needs the owner's go-ahead, and each merge their OK.
- For whom: home and friends first, then events and streams.
- Fixed for the year: GitHub Pages, no backend, no accounts, no runtime network calls, about one group a month.
- The pull requests of each group are in `BACKLOG.md`. This page has the order, the reasons and the rules for the year.

## Order

| Month | Work | Contract change |
|---|---|---|
| January | Group 8: Spanish | Yes, own design |
| February | Group 9: Firm ground, and the data design for groups 10 to 14 | Design only |
| March | Group 10: New saved data | From February's design |
| April | Group 11: Fairer turns | From February's design |
| May | Group 12: Everyday use | From February's design |
| June | Upkeep: upgrades, size check, half-year review | No |
| July | Group 13: Big draws | From February's design |
| August | Group 14: Stream view | From February's design |
| September | Group 15: Proof of a fair draw | Yes, own trial and design |
| October | Upkeep: second round on real devices, fixes | No |
| November | Group 16: Open slot | Decided in October |
| December | Upkeep, and the plan for 2028 | No |

## Why this order

1. **Text first.** Group 8 moves every text into one list. A group built before it adds text that has to be moved later.
2. **One change to the saved data, early.** Longer lists, option colours, fairer turns and results per wheel all need new
   stored fields, and today's reader resets a list of more than 24 options. That needs new storage keys. One design and
   one move cover the year.
3. **Home before events.** The owner can try home features every week, and event features need the longer lists.
4. **Riskiest last,** in a stack and in the year, so that it can be dropped without touching the rest.
5. **Upgrades get their own months** and never share a stack with features.

## Questions the designs must settle

| Design | Questions |
|---|---|
| February, groups 10 to 14 | The option limit (200 is the starting point) and how it spins on a phone. What an older tab can do to the new keys. When a file or link needs version 2; one that fits version 1 is still written that way. Whether Safari clears saved data after a week without a visit, and whether that also goes for an installed app. How fairer turns changes the promise in ADR 0003. CSV that can't run as a formula. **Reading CSV:** limits on size and rows, and hidden characters. **Restoring:** the file is untrusted, so a preview, Undo and a size limit; and what happens to a label with hidden characters, which a file may not hold (ADR 0007 point 5). **Stream view:** how it gets its wheel, as OBS keeps its own saved data, without loading one unasked (ADR 0007 point 10) or running in another site's frame (ADR 0008). **Old keys:** what a person deletes stays in them, unseen, until they go; so remove them sooner, clear both, or have the owner accept it. Data that only has the `:v1` keys must still move (ADR 0006 point 18) |
| September, group 15 | A trial of two days at most. One fingerprint over the list together with at least 128 random bits is published before the draw, and both are revealed after it. A fingerprint of the list alone would let anyone test guessed names. The organiser could still draw again until they like the result, so the audience must supply part of the number. What it means when an organiser never reveals. A record shows every name to whoever gets it, and the app must say so. If that can't be made simple and honest, only 15.1 is built and the time goes to the open slot |

## Upkeep

- **Every month:** Dependabot pull requests land in the first week, between stacks. Security fixes don't wait.
- **June:** Angular 23 if it is out, Node 26, the size check, and the half-year review of this page.
- **October:** a second round on real devices, the slowest tests, unused code.
- **December:** dependencies, accepted risks, and the plan for 2028.

Node 24 gets fixes until April 2028, and Angular 22 already supports Node 26. TypeScript 7 waits until Angular and
typescript-eslint support it; at the end of 2026 both stop below 6.1.

**Real devices:** in February and October a person tries the app on an iPhone, with a screen reader, with sound on, and on
Windows in high contrast. Nobody has done that yet.

## Limits for the year

| Area | Limit |
|---|---|
| Size | The build is 286 kB (scripts and styles, uncompressed) and fails at 400 kB. About 10 kB for each group, 25 to 35 for Spanish. That ends close to 400 kB, so June decides: trim, or raise the limit with a reason. Loading parts on demand is blocked by the security policy (ADR 0010) |
| Saved data | One move. The old keys stay until 15.1, unless February's design removes them sooner. Files and links of version 1 stay readable for good |
| Checks | Pull request CI under 4 minutes, Firefox and WebKit under 12 |
| Tests | 100% coverage. Every bug gets a test first |
| Security | No open Dependabot alert. Both accepted risks are looked at again in June and December |
| Languages | From 8.3 on, no text ships in only one language |

There are no analytics. What to build comes from the owner's own use, GitHub issues and the half-year review.

**Stop rules:** drop a pull request that misses its "done when" after two attempts. Skip a group that the owner wouldn't use
and can't name a user for.

**Not planned:** accounts, sync, live shared wheels, pictures on slices, and another address. If the app ever moves, sooner is
cheaper, because everyone has to move their saved wheels. The backup in 10.4 would make that possible.

## Cost

| Step | Logged in December 2026 | Expected for a group |
|---|---|---|
| Design | 0.6 to 1.9 M tokens | 2 M; February's design saves about three more |
| Build | 2.5 to 4.7 M for a pull request | 8 to 15 M |
| Review | 3 to 5.6 M for a recent stack | 3 M, if the other browsers run first |

A rough estimate from three days of logs. Compare it with the real numbers after each group.

## Decisions for the owner

| When | Decision |
|---|---|
| January | The Spanish design, and who checks the Spanish |
| February | The real-device round, and the data design with its option limit |
| June | The size limit; keep, swap or drop groups 13 to 16 |
| September | Go or stop after the trial |
| October | What goes in the open slot |

In June and December, compare this page with the real tokens, build size, CI time and use, and change the order if they say so.
