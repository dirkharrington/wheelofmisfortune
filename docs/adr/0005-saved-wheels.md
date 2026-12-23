# ADR 0005: Saved wheels

- Status: **Accepted** (by the user on 2026-12-22)
- Date: 2026-12-22
- Extends: ADR 0004 (adds a second `localStorage` key; the first is unchanged)
- Changed by ADR 0006: weights go to a new key, `wheelofmisfortune:wheels:v2`
- ADR 0010 changes points 2 and 10: from pull request 7.2 a saved wheel holds misfortune mode, and loading sets it

## Context

People want to name the current wheel, keep up to 10, and load one with a click. ADR 0004 stores one wheel under
`wheelofmisfortune:v1`, rewrites the whole value on every change and ignores failed writes. That is fine for the current
wheel. A saved wheel is something the user chose to keep, so losing one silently is worse. Weighted options are the next
backlog item, so the saved format has to be able to take weights later.

## Decision

### Storage

1. Saved wheels get their own key, `wheelofmisfortune:wheels:v1`, in the shape of `contracts/saved-wheels.schema.json`.
   Nothing under `wheelofmisfortune:v1` changes, and there is no migration.
2. A saved wheel is a name and its options. Misfortune mode, the theme and the results are not part of it.
3. Each option is stored as an object, `{ "label": "pizza" }`. A later version can add an optional `weight`, and wheels
   saved today stay valid without it. Readers ignore properties they don't know.
4. A saved wheel that breaks a rule is skipped as a whole; the other nine load normally. Dropping only the bad option would
   change the odds without saying so. The next save or delete writes the list without the skipped wheel.

### Two tabs

5. Every save, load and delete reads storage first, applies one change to what it read, and writes at once in the same
   synchronous call. A save in one tab therefore can't erase a wheel saved in another.
6. If that read fails, nothing is written. A failed read must never look like an empty list, so the panel says that storage
   can't be read, from the first read on. Stored text that can be read but isn't a list of wheels at all counts as an empty
   list, and the next save overwrites it. Only tampering or a bug can cause that.
7. There is no storage-event hook. A tab can show an old list until its next save, load or delete, which refreshes it. A
   name taken in another tab is refused once instead of overwritten, and a wheel deleted there is reported as gone.

### Behaviour

8. Failed saves, deletes and restores are shown, the typed name stays in the field, and nothing changes.
9. Loading happens at once, with an **Undo** that brings the earlier options back. Replacing and deleting a saved wheel
   offer the same Undo. Only the last action can be undone, and closing or reloading the page drops it. A replace is undone
   only while the stored wheel is still what this tab wrote, so an undo can't erase another tab's newer version.
10. Loading replaces the options and clears the shown result. Misfortune mode, the results list and the theme stay as they
    are. The rotation stays too, because changing it would animate the wheel. Loading the same wheel again is the way to
    bring back options that misfortune mode removed. Loading exactly the options already on the wheel changes nothing.
11. Names follow the option rules (normalised, 1 to 40 code points, compared without case), except that commas are allowed:
    commas only separate options, and a name needs at least one visible character. Typing a saved name says that saving will replace it before the user presses Enter, and
    the button changes from Save to Replace.
12. After a load, focus moves to the Spin button without scrolling, so the next Space spins the wheel that was just loaded.
    If Spin is disabled, focus stays on Load. Key repeat is ignored on these buttons, so holding Enter on Load can't spin.
13. An 11th wheel is refused with a message; nothing is evicted. A wheel with no options can't be saved.

## Options considered

| Question | Chosen | Rejected |
|---|---|---|
| Where | A second key | A field in `wheelofmisfortune:v1`: every spin or theme change rewrites that value from memory, so another tab would erase saved wheels. A key per wheel: no shared write, but the limit, order and clean-up all need key scans |
| Options format | Objects | Strings now, objects later: a tab still running the old version would skip weighted wheels, then erase them on its next save |
| Two tabs | Read before each write | `storage` events: they only refresh the display, don't prevent the loss, and add a `Platform` method, a fake and tests. Web Locks: asynchronous, for a gap no person can hit by hand |
| Damaged wheel | Skip it | Reject the whole list: loses nine good wheels. Keep the raw entry: hidden data that the user can neither see nor delete |
| Unsaved options on load | Undo | A confirmation: an extra click on every load, and people learn to dismiss it. Neither: loses work silently |
| Name already saved | Say so first, then replace, with Undo | Refuse: updating a wheel would take a delete and a save. A dialog: more friction and focus handling |

## Security and privacy

The baseline is OWASP ASVS 4.0.3 Level 1. The one trust boundary is `localStorage`: every site under the same `github.io`
origin can read and change the key (`docs/security/accepted-risks.md`), so the app treats what it reads as untrusted input.

| Risk | Mitigation | Owner | ASVS |
|---|---|---|---|
| Script or markup in a stored name or label | Angular interpolation and attribute bindings only, never `innerHTML`. The policy test and the CSP back this up | frontend | 5.3.3 |
| Tampered or huge stored data | `JSON.parse`, then type, length, count and duplicate checks. Only known fields are copied, and at most 10 wheels are kept | frontend | 5.1.3, 5.1.4, 5.5.4 |
| Misleading text (bidi or control characters) in a name | `normalizeLabel` on input; a stored name that isn't normalised is skipped. The function composes to NFC last, so whatever it accepts is still valid when read back | frontend | 5.1.3 |
| Another site on the origin replaces, deletes or fills the storage with valid-looking data | Not preventable here. Covered by the accepted shared-origin risk (`docs/security/accepted-risks.md`) | architect | - |
| Personal details in names, readable by other sites on the origin | Data class stays public, as in ADR 0004. Nothing leaves the device and nothing is logged. Each wheel can be deleted in the app | frontend | 8.2.2, 8.3.2 |
| Framing: a tricked click could load, replace or delete a saved wheel | No new control. The accepted framing risk lists what a click can change, so its wording grows to include saved wheels when the feature ships (accepted by the user on 2026-12-22) | devsecops | 14.4.7 |

## Consequences

- Existing users see an empty "Saved wheels" panel and nothing else changes.
- Undo covers one step and doesn't survive a reload.
- A skipped wheel disappears without a message. It takes a hand edit, another site on the origin or a bug to cause one.
- When weights arrive, a tab still running this version would drop them from every saved wheel if it saves or deletes one.
  The weights ADR must weigh that against a new key (`:wheels:v2`).
- Saved wheels stay in one browser profile. Clearing site data deletes them, and there is no export yet.
