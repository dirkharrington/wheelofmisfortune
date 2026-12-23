# ADR 0006: Option model, weighted draws and storage

- Status: **Accepted** (2026-12-22, by the user)
- Date: 2026-12-22
- Extends: ADR 0003 (weighted draws). Replaces parts of ADR 0004 (keys and shapes) and ADR 0005 (points 1 and 3, the
  saved-wheels key)
- ADR 0010 adds `wheelofmisfortune:results:v1`, and settles misfortune mode in saved wheels with an accepted loss
- ADR 0011 adds the setting `language`, and the Spanish samples to point 17

## Context

Group 3 adds weights and paused options, and groups 5 and 6 add settings. Today an option is a plain string everywhere.
The reader for `wheelofmisfortune:v1` puts back the default list if any option isn't a string, so a tab still running
today's version would wipe a list stored as objects. The reader for saved wheels ignores a `weight`, so that tab would
strip the weights from every saved wheel on its next save or delete.

## Decision

### Option model

1. One type everywhere: `WheelOption { label, weight, paused }`. In memory all three are always set. Stored and exported
   forms leave out `weight` when it is 1 and `paused` when it is false (`contracts/option.schema.json`).
2. A weight is a whole number from 1 to 10. With 24 options the thinnest slice is then 360 / 231 = 1.6 degrees, still
   visible, and the landing point stays clear of its borders.
3. Only text a person types is parsed for a weight: a final space, `x` or `×`, and digits, as in `dishes x2`. The `x` is
   lower case and needs the space, so `iPhone X10` and `boxx2` are plain labels. Stored, imported and linked labels are
   never parsed, so an existing option called `dishes x2` keeps its name and gets weight 1.
4. Only the last ` xN` counts. A label that really ends in `x2` is typed `Model x2 x1`. The edit field shows it that way
   too, so opening and saving an option never changes it.
5. A number outside 1 to 10 is refused with a message, not turned into a label: the odds must not differ from what the
   person meant.
6. Duplicates are compared by label only, without case, and paused options count. `dishes, dishes x2` is refused. Paused
   options also count towards the 24.
7. A paused option stays in the list, has no slice and can't win. Spinning needs two options that aren't paused.

### Weighted draw

8. Draw one uniform number below the sum of the weights with `randomIndex` (exact rejection sampling, ADR 0003), then
   walk the list until the running sum passes it. An option's chance is exactly its weight divided by the total. With
   every weight at 1 this is the same draw as today.
9. Slices use the same running sum: each one's angle is 360 × weight / total. `targetRotation` and `indexAtPointer` take
   the weights. Tests check that every possible draw below the total gives each option exactly its weight in wins, and
   that the pointer lands on the drawn winner at both ends of the jitter.

### Storage

10. Three new keys. The `:v1` keys are never written again. They are read as long as they exist; from pull request 4.6 they
    are removed (point 17).

| Key | Holds | Read when it is absent |
|---|---|---|
| `wheelofmisfortune:v2` | Options, misfortune mode, last 10 results | `wheelofmisfortune:v1`, each string becoming an option with weight 1 |
| `wheelofmisfortune:wheels:v2` | Saved wheels | `wheelofmisfortune:wheels:v1` |
| `wheelofmisfortune:settings:v1` | Theme and every setting from groups 5 and 6 | The theme in `wheelofmisfortune:v1`, defaults for the rest |

11. Until pull request 4.6, a new key is written with the first change to what it holds. From 4.6 on, the first start writes it
    from the old data (point 17). Only an absent key falls back to `:v1`; a
    damaged one follows the rules of ADR 0004 and 0005, so an old list can't come back by surprise.
12. The rules for a damaged value stay: a bad option resets the current list, or skips that one saved wheel.
13. Pull request 3.2a reads and writes the whole option shape, `paused` included, before the interface offers it. No
    released version then writes these keys without knowing every field.

### Settings

14. Changing a setting reads the stored object, changes that one field and writes it back **with any field it doesn't
    know**. A tab from an earlier release therefore keeps settings added later, and two tabs don't undo each other's.
    The first write also stores the theme carried over from `:v1`. A stored value over 4,096 characters, or one that isn't
    an object, is replaced.
15. An unknown or invalid value reads as that field's default and is left in storage until the person changes it.

| Setting | Values | Default |
|---|---|---|
| `theme` | `system`, `light`, `dark` | `system` |
| `palette` (6.4) | `classic`, `ocean`, `forest` | `classic` |
| `spinLength` (5.1) | `none`, `short`, `normal`, `long` (0, 2, 4.2 and 8 seconds) | `normal`, today's time |
| `sound` (5.5) | on, off. Off is mute and keeps the volume | off |
| `volume` (5.5) | 10 to 100 in steps of 10 | 50 |
| `confetti` (5.5) | on, off | off |

Reduced motion always means no animation and no confetti, whatever is stored.

### When storage can't be read or written

Decided after group 3's review, built as pull request 4.3b. It replaces ADR 0004's silence for the current wheel.

- If the read at start throws, the app shows the default list but **writes the wheel nowhere until the page is reloaded**. Otherwise the
  first change would store the defaults over a list that is still there, or hide it behind a new `:v2`.
- The wheel's panel then says so: "Your saved options can't be read, so changes here aren't kept. Reload the page to try
  again."
- With no storage at all (`storage` is null, blocked for good) a reload doesn't help. The app starts with the defaults, as
  today, and shows the next message from the start.
- If a write fails, it says "Changes can't be saved: this browser's storage is blocked or full." The message goes with the
  next write that works.
- A result's time is at most 8,640,000,000,000,000, the last moment a JavaScript date can hold. Anything larger used to
  pass and then stopped the page from showing its options. As with any bad entry, the results are then reset.

### Removing the old copy

16. Until pull request 4.6, whatever was under `:v1` at the move stays on the device: options, results and saved wheels that
    the person has since cleared or deleted in the app are still in that old copy. Only clearing the site's data removes
    it. That is the price of an update that can be taken back. From 4.6 on it goes, with the exceptions in point 17.
17. From 4.6 on, every start looks at the two `:v1` keys, before the stores read anything. Each old key is handled on its own:
    `wheelofmisfortune:v1` feeds `:v2` and the settings, `wheelofmisfortune:wheels:v1` feeds `:wheels:v2`.
    - It works on the stored text itself, never on the defaults that `readState` puts in place of missing or damaged data.
      If any read throws, nothing is written or deleted.
    - A stored value is **usable** when the reader keeps all of it. `:v2` and the old wheel: the option list is accepted, and
      an empty one counts. Saved wheels, old and new: every entry is kept, so no damaged wheel, no repeated name and no
      eleventh. Settings: an object of at most 4,096 characters.
    - A new key that is missing is written from the old data, if that is usable, and compared with what is read back. The
      theme is taken over even when the old option list is damaged. **A start that had to write a new key deletes nothing.**
    - An old key is deleted only by a start that found all of its new keys stored and usable. If a write fails, the old key
      stays, and the app keeps reading it as before.
    - A usable old wheel is also kept while `:v2` holds a sample option and either that sample isn't in the old list, or the
      old list has a label that `:v2` lacks. That is what a failed read in group 3's version leaves behind, or a damaged
      `:v2` after the next change: the samples, stored as if they were the person's. The second half covers people whose old
      list has all the samples and their own options too. Labels are compared exactly; weight and pause don't matter. The
      six samples are written out in `old-keys.ts`, so that a later change to `defaultState` doesn't change this rule.
    - The price is an old copy kept for longer than needed, for someone who still has a sample option and deleted another
      one. It stays on the device and no screen shows it.
    - What can still be lost: the same failure when the person then removed every sample option, and a damaged saved wheel,
      which the next save drops from `:wheels:v2`. If all of `:wheels:v2` is damaged, that save starts a new list, and
      the next start then deletes the old wheels too. The app no longer shows them by then, as point 11 says. The
      rule looks at labels only: if a failed read or a damaged `:v2` made the app start over, and the list then has the same
      labels as the old one again (at once when that was exactly the samples), the old recent results and misfortune mode go with the old key, and so do old results when only those in
      `:v2` are damaged. A device can run group 3's version once more after 4.3b is released, so
      the first can still happen then.
    - What can stay for good: a usable old list kept for the samples, and an old key, damaged or not, whose new keys never
      become usable. A damaged old key goes as soon as they are. Clearing the site's data removes everything.
18. This step stays in every later release. Someone may come back after years with only `:v1` data.

## An older version open beside the new one

The service worker gives every newly opened or reloaded page the newest version it has installed. So the first visit
after a release still runs the old version, and after that only a tab that was never reloaded does.

| Situation | Current wheel | Saved wheels |
|---|---|---|
| Before the new version's first change (from 4.6 on: its first start) | Both use `:v1`. The last tab to write wins, as today | Both use `:v1`, and each save reads first, as today |
| After it | The old tab keeps working on `:v1`. Neither tab can damage the other's data, until the old keys are removed | The same |
| **What is lost** | **Changes made in the old tab from then on don't reach the new version** | **A wheel saved, replaced or deleted in the old tab from then on is not saved, replaced or deleted in the new version** |
| **The old keys are removed while an old tab is still open** | **Its next change stores its list under `:v1` again, and the next start of the new version deletes that** | **It finds no saved wheels. A wheel saved there is stored alone, and the next start of the new version deletes it** |
| The old tab reloads | It becomes the new version and shows `:v2` | The same |
| The release is rolled back | The old version shows the list as it was before the upgrade. `:v2` is kept for the next release | The same |
| **The release comes back after a rollback** | **`:v2` wins again, so changes made during the rollback disappear from view** | **The same** |

The app shows no message in the "lost" row. The old code is already shipped. The new version could notice, because the
browser sends a `storage` event to other tabs when `:v1` changes, but that needs a new `Platform` method and a message for
a case that ends with one reload. Until 4.6 nothing is erased; the old tab's data stays under `:v1`, but no screen shows it. From 4.6 on,
what an old tab stores late is erased. What the new version had already taken over is never touched. The
release note must say "close or reload other tabs".

So a release that contains 3.2a isn't rolled back: fix it with another release. No key says when it was
written, so a later release couldn't tell which copy is newer. After 4.6 a rollback to before
3.2a would show an empty app.

Two tabs that both run the new version behave as today: the last to write wins for the current wheel, and saved wheels
read before each write.

## Options considered

| Question | Chosen | Rejected |
|---|---|---|
| Weight syntax | `dishes x2`, `x1` as the way out | Quotes or a backslash: a second syntax to teach. A number field for each option: slower than typing |
| Range | 1 to 10 | 1 to 99: slices under a fifth of a degree, which can't be seen. Fractions or percentages: rounding, and no exact draw |
| Repeated option | Refuse | Add the weights up: a typo would change the odds silently |
| Draw | One number below the total | Repeat an option in the list: the same odds, but N slices. Floating-point weights: not exact |
| Current wheel | New key | Same key, objects: an old tab resets the list to the defaults, then saves that. Same key, weights in a second field: an old tab drops the field on its next spin |
| Saved wheels | New key | Same key (ADR 0005's first idea): one save in an old tab strips every wheel's weights without a word |
| Old data | Leave it until 4.6 | Delete `:v1` at once: a rollback would show an empty app. Never delete it: cleared words would stay for good. Merge it later: deleted wheels would come back |
| Settings | Own key, unknown fields kept | With the wheel: every spin in another tab would put old settings back |

## Consequences

- The module contract goes to 2.0.0, because options change type in most signatures.
- ADR 0005 counts on "each wheel can be deleted in the app" (ASVS 8.3.2). Between 3.2a and 4.6 that isn't fully true, as
  point 16 says.
- A label with nothing visible in it is refused when typed, from 3.2b. Stored ones stay valid, because refusing them would
  reset the list; ADR 0007 says what happens when one is shared.
- A wider range or a new option field later needs another key, or a tab without it would reset or skip those lists.
- "Saving misfortune mode with a wheel" (Later) also needs a new saved-wheels key or an accepted loss. Nothing else in
  "Later" is blocked.
