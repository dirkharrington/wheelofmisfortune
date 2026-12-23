# ADR 0010: More results, misfortune mode with a wheel, and a QR code

- Status: **Accepted** (2026-12-23, by the user)
- Date: 2026-12-23
- Changes: ADR 0004 and 0006 (results), ADR 0005 points 2 and 10 (what a saved wheel holds), ADR 0007 (its last consequence)
- Plan: `docs/plans/group-7.md`
- ADR 0011 moves the messages quoted here into a catalogue. Their English wording stays

## Context

Three ideas from "Later": keep 100 results and count them (7.1), save misfortune mode with a wheel (7.2), and show a shared
link as a QR code (7.3). The first two touch stored data that an older version may still be reading and writing.

- The reader of `wheelofmisfortune:v2` in every released version drops the whole `history` if it has more than 10 entries.
- The reader of `wheelofmisfortune:wheels:v2` ignores fields it doesn't know, and its next save writes the list without them.

## Decision

### Results (7.1)

1. A new key, `wheelofmisfortune:results:v1` (`contracts/results.schema.json`), holds the last 100 results, newest first. It
   exists **only while there are more than 10**. `history` in `:v2` keeps the newest 10, so 10 or fewer are complete there.
2. Both keys are written on every change to the wheel, `:v2` first, and both are always tried. `saving` is `'ok'` only when
   both worked. With 10 results or fewer the results key is removed instead.
3. **On reading, `:v2` wins, and the results key only adds what comes after it:**

| `history` in `:v2` | Results shown |
|---|---|
| Fewer than 10 | Those. The list is complete |
| 10, and at least one of them is also in the results key | Those 10, then everything there after the last occurrence of the oldest one found, 100 at most |
| 10, and none of them is there | Those 10 |
| Missing or damaged | The results key as it is |

   Entries are the same when name and time are equal. Nothing is sorted by time, so a changed clock does no harm. Any of the 10
   will do as the match, so that one damaged entry in the results key can't cost the 90 behind it. The last
   occurrence counts, because joining at an earlier one of two equal entries would add a copy with every reload. While `:v2` is absent, the
   `history` in `:v1` takes its place, as for the rest of the state.

4. When it is unclear whether older results were cleared or only pushed out, they are dropped. Bringing back something a
   person cleared is worse than losing old results.
5. On every start, after `retireOldKeys` and before the stores read, a results key that adds nothing under point 3 is removed.
   Otherwise results cleared in an older version would stay on the device unseen.
6. In the results key a damaged entry is skipped and the rest are kept. Text that isn't a list of results counts as empty. The
   stricter rule for `history` in `:v2` stays.
7. If a read of either key throws, nothing is written until a reload, as in ADR 0006.
8. Clear history empties `:v2`'s list and removes the results key in one step. Its Undo writes both again. The undo is in
   memory only, as today.

What happens in the awkward cases:

| Case | Result |
|---|---|
| First start after the update | The 10 stored results are shown. The new key appears with the 11th |
| An older version that started from the current `:v2` adds up to 9 results | They are joined with the older ones. The 9 count from this version's last write, not its last start. With 10 results or fewer there is nothing to join, and the older version drops its oldest above 10, as it always did |
| An older tab that was open all along makes any change | It puts its own, earlier results back in `:v2`. What the new version added since then is lost; results from before that are kept |
| It adds 10 or more | Only the newest 10 remain |
| It clears the results | They are gone, and the next start of the new version removes the results key |
| `:v2` is stored, the results key isn't (storage full) | The warning shows. The next read still joins the two, until 10 more results have failed |
| The results key is stored, `:v2` isn't | The warning shows. Every result since `:v2` was last stored is missing after a reload |
| Clear, and only one key changes | The warning shows. If `:v2` changed, everything is gone at the next start. If it didn't, 10 results come back |
| Two tabs of the new version | As today: the last to write wins, for both keys. A tab that still shows cleared results stores them again with its next change |

`old-keys.ts` doesn't change: the `:v1` key has 10 results at most and they go to `:v2`. The app uses no `storage` event, and
this adds none.

### Counts (7.1)

9. Counts are worked out from the kept results and never stored. The panel says so: "Counted over the 37 spins kept here, 100
   at most."
10. Names are matched by `foldKey`, as options are, and shown as last spelled. A name that has left the wheel, or was renamed,
    keeps its results under the name it had. Results of different wheels are counted together, because no result knows its wheel.
11. Only spins count. Draws and teams don't enter the results today (`draws.ts` keeps them in memory), and that stays.
12. The panel shows the 10 newest results and the 10 highest counts. One button above the lists shows everything, in the page.
    A box that scrolls would need keyboard focus, and Space would then spin the wheel instead of scrolling.

### Misfortune mode with a saved wheel (7.2)

13. A saved wheel may have `eliminate`, true or false, under the same key. Every save writes it. Absent means that loading leaves
    the mode alone. A value that isn't true or false counts as absent; the wheel is kept.
14. Accepted loss: a save, delete, rename, move or import in a tab on an older version removes the field from every wheel.
    Loading such a wheel leaves the mode alone.
15. Loading sets options and mode in one step, and the message names a change: `Loaded "Dinner". Misfortune mode is now on. You
    can undo this.` A wheel saved with the mode on says so in the list, before it is loaded.
16. When only the mode differs, loading changes only the mode, keeps the shown result, and can be undone. "Changes nothing"
    now means that options and mode are both the same.
17. Undoing a load puts back the options, and the mode if the load changed it and it is still what the load set. Another mode,
    set by the person after the load, stays. Changing the mode doesn't end the undo, unless the mode was all there was to put back.
18. Replace stores the mode too, and its Undo restores the old wheel with the mode it had, or without one. Rename, move, delete
    and their undos carry it along. "Still what this tab wrote" now compares the mode as well.
19. Files and links leave the mode out, as ADR 0007 point 2 says, and the format stays at version 1.
    - Importing over a saved wheel **keeps that wheel's mode**: the file says nothing about it. An added wheel has none.
    - A wheel with the same name and options is unchanged, whatever its mode. A mode changed after the preview doesn't refuse
      the import, because the import wouldn't change it.
    - When an exported wheel has the mode on, the message adds "Misfortune mode isn't part of the file."
20. Starter wheels and links leave the mode alone.

### QR code (7.3)

21. Our own encoder, `src/app/domain/qr.ts`: pure, no runtime dependency. Byte mode, error correction L, the smallest version
    that fits, up to 25. The mask is chosen by the standard's penalty rules.
22. The limit is **1,273 bytes for the whole address**. Version 25 has 1,588 codewords, of which 12 × 26 = 312 are for error
    correction at L. That leaves 1,276, or 10,208 bits, less 4 for the mode and 16 for the length: 1,273 whole bytes. Two published
    [capacity](https://www.thonky.com/qr-code-tutorial/character-capacities)
    [tables](https://qrmake.pages.dev/blog/qr-code-capacity-reference/) agree. ISO/IEC 18004 itself could not be read for this
    design, so 7.3 also checks the limit with another encoder. About 24 options of 22 plain letters fit, without weights.
23. A longer address gets no code: "This wheel is too big for a QR code. Copy the link instead."
24. **The encoder is in the main bundle, not loaded on demand.** The first idea was to load it on demand; see below.
25. The code is an SVG with one rectangle and one path, bound as attributes. No inline style, no `innerHTML`, no canvas.
26. Black on white in every theme, from two tokens, `--wom-qr-ink` and `--wom-qr-ground`. Many scanners can't read light on
    dark. Forced colours leave SVG fills alone, and `forced-color-adjust: none` makes that certain.
27. The quiet zone of 4 modules is part of the drawing. A module is a whole number of CSS pixels, at least 2, and the drawing is
    at most 272 px wide. At 360 px the panel has 278 px; version 25 needs (117 + 8) × 2 = 250.
28. The button "Show QR code" opens and closes it. The drawing is an image named "QR code for the link to this wheel", and Copy
    link beside it is the text alternative. The note becomes "Anyone with the link or the code can read the options."
29. The code goes when the options change, as the "Link copied" line does, so a stale one is never on the screen. Paused options
    are left out and hidden characters are refused, with the messages Copy link has.
30. It isn't in the presenter view.

## Why the encoder isn't loaded on demand

Found in the installed `@angular/build` 22 code, and confirmed with a trial build that had one lazy chunk:

- The production build has `subresourceIntegrity: true`. As soon as there is one chunk loaded on demand, Angular adds an inline
  `<script type="importmap">` with its hash to `index.html` (`index-html-generator.js`, `augment-index-html.js`). There is no
  setting for only that part.
- Our policy, `script-src 'self'`, blocks inline scripts. `scripts/check-dist.mjs` fails on one, and so does every end-to-end
  test, because each fails on a policy violation.
- It would save no download: the service worker fetches every `*.js` file on the first visit anyway.

| Option | For | Against |
|---|---|---|
| **A. In the main bundle (chosen)** | Policy and integrity hashes stay. No chunk that can fail to load, offline or after a release | The bundle grows by an estimated 5 to 8 kB from 273.8 kB (warning at 250, error at 400) |
| B. On demand, integrity hashes off | The first page parses a little less | Drops a control (ASVS 10.3.2) for a few kB. A tab that no service worker controls can't load the chunk after a new release, and some browsers may remember the failure, so it needs a "Reload the page" message and tests |
| C. On demand, hash of the import map in the policy | Keeps both | The hash changes with every build, but the policy is a fixed text that the build gate and the policy test compare |
| D. On demand, import map removed after the build | Keeps the policy | Changes `index.html` after the service worker's list of hashes was made, and leaves the chunk without a hash |

## Checking the encoder

An encoder and a decoder by the same author can share a mistake, so the check needs someone else's code.

| Option | Licence and upkeep | Cost | Verdict |
|---|---|---|---|
| **`qr` 0.7.2, dev only (chosen)** | MIT or Apache-2.0. Released 2026-09-28 | No dependencies, 0.5 MB, signed provenance, one maintainer. Has an encoder and a decoder | Compares every module, and reads the code from a screenshot |
| `jsqr` 1.4.0 | Apache-2.0. Last release in April 2021 | No dependencies, 0.3 MB | Decoder only, and no sign of upkeep |
| `zxing-wasm` | MIT, maintained | Ships compiled WebAssembly, megabytes that can't be reviewed | Too much for a test |
| No package | - | Fixed test data, made once outside the repo with another encoder | Possible. Nothing then checks the picture on the screen |

The package is pinned exactly, installed without scripts like every other, and used only by specs and end-to-end tests. A policy
test fails if anything else imports it.

## Options considered

| Question | Chosen | Rejected |
|---|---|---|
| Where 100 results go | A new key beside `:v2` | More entries in `:v2`: an older tab would drop them all. Moving them out of `:v2`: a rollback would show none |
| Both keys differ | `:v2` first, the rest from the new key | The new key wins: results cleared or added in an older version are ignored. All of both, sorted by time: brings cleared results back, and trusts the clock |
| When the new key exists | Over 10 results | Always: a second copy with nothing in it that `:v2` lacks |
| Damaged entry | Skip it | Drop the list: one bad entry costs 99 good ones |
| Counts | Worked out from what is kept | Stored totals: a second thing to clear, and nobody could check them |
| Mode | Optional field, same key | A new key: another migration and removal step for one switch |
| Mode, on importing over a wheel | Keep it | Drop it: loses a choice that the preview doesn't mention. Put it in the file: a new format version |
| Undo after the mode was changed by hand | Keep the hand-made choice | End the undo: loses the way back to the options. Restore it anyway: overrides what the person just did |
| Wheel too big for a code | Refuse | Versions up to 40: under 2 px a module at 360 px |
| Options change under an open code | Hide it | Redraw it: it could change while someone is scanning |

## Threat model

The assets and trust boundaries are those of ADR 0005 to 0007. A scanned code opens an ordinary link, so it goes through the
same reader and the same question as any other.

| Risk | Mitigation | Owner | ASVS |
|---|---|---|---|
| Cleared results stay on the device | Clear removes both; a stale results key goes on the next start; a failure shows the warning. Known limit: another open tab can store them again | frontend | 8.3.2 |
| Ten times as many results can be read by other sites on the origin | Covered by the accepted shared-origin risk. Data class stays public. Clear history removes them | architect | 8.2.2 |
| Tampered or huge results key | One entry checker for both keys, known fields only, stops at 100 | frontend | 5.1.3, 5.1.4 |
| A saved wheel turns misfortune mode on unnoticed | The list and the message say so, with Undo. Files and links can't carry it | frontend | - |
| Someone photographs a code on a shared screen | It is drawn only on a click, goes when the options change, isn't in the presenter view, and the note says who can read it | frontend | 8.3.1 |
| A code that opens something else than was meant | It encodes exactly the address that Copy link copies; a decoder reads it back in the tests | frontend | - |
| A bad release of the test package | Dev only, exact version, 7-day age rule, no install scripts, signatures checked, and a policy test on imports | devsecops | 10.3.2, 14.2.1 |

## Consequences

- No change to the security policy, the service worker's settings or `Platform`.
- The module contract goes to 3.3.0. Everything is an addition for its callers.
- A later limit above 100 needs care: this version would cut the list to 100 with its next change.
- A wheel keeps its mode only in the browser it was saved in.
- If 7.1 is rolled back for good, Clear history in the older version leaves up to 100 results in the results key, where no screen
  shows them. The release that rolls it back must remove that key.
