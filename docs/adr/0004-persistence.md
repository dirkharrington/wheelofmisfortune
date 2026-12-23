# ADR 0004: Persistence

- Status: **Accepted** (2026-12-21, by the user)
- Date: 2026-12-21
- Changed by ADR 0006 (new keys, the theme in its own, and what happens when storage fails) and, from pull request 4.4, by ADR 0007 (the last line)
- ADR 0010 keeps up to 100 results, in a second key, from pull request 7.1
- ADR 0011 gives the default list in the app's language, from pull request 8.3

## Decision

- One `localStorage` key, `wheelofmisfortune:v1`, holding the shape in `contracts/storage.schema.json`: the options,
  misfortune mode, the last 10 results and the theme preference.
- Reads never throw. Storage that is missing or blocked (`SecurityError`), invalid JSON, or a value of the wrong shape
  falls back to the defaults field by field: a bad `history` doesn't wipe good `options`.
- Stored options pass the same rules as typed ones (normalised, 1 to 40 code points, no commas, no case-insensitive
  duplicates, at most 24). A list that breaks any rule is replaced by the defaults as a whole.
- Writes happen after each change, never throw, and report failure as `false` (quota, blocked storage). The app keeps
  working in memory.
- A future breaking change gets a new key (`:v2`) and a migration ADR.

Data class: public (no personal data beyond what the user types as option labels, which never leave the device).
