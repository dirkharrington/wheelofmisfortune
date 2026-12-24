# ADR 0011: The app in Spanish

- Status: **Accepted** (2026-12-23, by the user)
- Date: 2026-12-23
- Changes: ADR 0004 (the default list), ADR 0006 (one more setting, and the samples in point 17), ADR 0009 (two more `Platform`
  members)
- Plan: `docs/plans/group-8.md`

## Context

About 300 texts, some 1,500 words, are spread over templates and TypeScript, all in English. Several are glued together from
parts, which only works in English. The app is static, has a strict policy and makes no network calls of its own.

## Decision

### Texts

1. One app holds both languages. `src/app/i18n/en.ts` is an object of texts, `Messages` is its type, and `es.ts` is declared as
   `Messages`. A text that is missing, extra or of another kind fails `npm run typecheck`. A wrong name in a template fails the
   build, because `tsc` doesn't read templates.
2. A text with a changing part is a function that returns the whole sentence. Nothing is glued together outside the catalogue. A
   sentence with an element in it, such as `Or press <kbd>Space</kbd>.`, is one entry with a `before` and an `after`.
3. Plurals are plain functions (`n === 1 ? … : …`). No count here passes 2,400, and up to there Spanish needs the same two forms
   as English. `Intl.PluralRules` has a third for Spanish, `many`, only from a million up
   ([CLDR](https://www.unicode.org/cldr/charts/48/supplemental/language_plural_rules.html)).
4. The catalogue files import only types, so that `node --test` can load them. Limits such as 24 options are passed in.
5. A signal that holds a message holds `Say`, a function from the catalogue to the text, not the text. So a message on the screen
   changes language with everything else, and still goes when its Undo does.
6. After a switch, a status line that has text may be read out once more, in the new language. That is accepted: it follows the
   person's own action, and it is what the page now says.

### Choosing the language

7. A setting `language`: `system` (default), `en` or `es`, in `wheelofmisfortune:settings:v1`. An older version keeps it, as
   ADR 0006 point 14 says.
8. `system` takes the first of the browser's preferred languages that the app has, by its main part: `fr, es-MX, en` gives
   Spanish. None of them gives English. The browser's list is read once, at start. It isn't stored.
9. The menu is in the top bar: "Language" or "Idioma", with "System" or "Sistema", then "English" and "Español", which are never
   translated and carry their own `lang`.
10. Switching is instant. It changes no option, saved wheel, result, undo or running spin, and focus stays on the menu.
11. The app sets `lang` on the page. The title needs nothing: the name is the same in both. Inside another site's frame the
    language comes from the browser alone, because a framed page leaves storage alone (ADR 0008).
12. **No version offers a language it doesn't have.** `LANGUAGES` lists what is there, and the type of the catalogue table
    follows from it. Until 8.3 it holds only `en`, there is no menu, and a stored `es` reads as `system`.

### Sorting, dates and matching

| What | Locale |
|---|---|
| Dates and times | The first of the browser's languages with the same main part as the app's language (`es-MX`, `en-GB`), otherwise plain `es` or `en` |
| Sort A to Z, with a language chosen | The same |
| Sort A to Z, on `system` | The browser's default (`undefined` for `Intl.Collator`), exactly as today |
| Same name or not, and `x2` | None. `foldKey` stays `toLowerCase()`, and a weight is a space, `x` or `×`, and digits in every language |

13. Dates belong to the page's words, so they follow the page. What is sorted is the person's words, so on `system` it follows the
    person. Someone with a French browser sees English dates from 8.3 on, where they saw French ones among English text.

### Samples and starter wheels

14. What people typed is never translated. Files and links don't change and carry no language.
15. When nothing is stored, the sample chores are in the language the page started in. They are stored with the first change, as
    today. Until then a reload shows them in the language of that moment. **Switching never rewrites the options**, not even
    untouched samples.
16. `old-keys.ts` knows the samples of both languages, written out. If it didn't know the Spanish ones, it would delete an old
    list that a failed read had replaced with them. A sample text that was ever released stays in that list for good, and a test
    fails when a language has a sample that isn't in it. The tests keep their own list of every
    released sample, to which lines are only ever added, so that taking one out fails too.
    - **8.2 is live before 8.3 merges.** A stack goes live as one version, so 8.3 lands by itself, after 8.2 has been deployed.
      Only then is there a version to go back to that knows the Spanish samples.
    - A Spanish sample that changes after 8.2 is live goes live in `old-keys.ts` first, in a release before the one that shows
      it.
    - Never go back to a version whose `old-keys.ts` lacks a sample that has been shown, in any language. The earliest such
      version is 8.2. An older one could delete an old list, so a fault is fixed forward, or by going back no further than that.
17. A starter wheel has an id, and its name and options come from the catalogue. "Already loaded" still compares options: with
    the English "Dinner" loaded, "Cena" loads the Spanish one, with Undo. Undo still leads back to the list from before the first
    starter, whatever the language.

### What stays in English

18. The name, the manifest, the description for search engines, `wheels.json`, the README and the wiki. A static host can't choose
    a manifest by language. The heading with the name is marked `lang="en"`.
19. The line for browsers without scripts is in both languages at once, because nothing can choose there.

### The Spanish

20. Neutral Spanish, informal "tú". Claude drafts it. 8.3 isn't merged until a fluent person chosen by the owner has read every
    text. They get a table with the English beside it, made from the catalogue.
    - **Waived by the owner for the first release of 8.3 (2026-12-24).** It goes live before a fluent person has read it. The
      check is still wanted, and corrections follow in their own pull requests. A changed sample goes by point 16.

## Options considered

| Question | Chosen | Rejected |
|---|---|---|
| How | Our own typed catalogue | `@angular/localize`: not installed, and one build for each language, so switching means another address and a reload. A translation library: a runtime dependency for what one object does |
| Where Spanish lives | Main bundle | A chunk loaded on demand: it adds an inline import map, which the policy blocks (ADR 0010). A file fetched at runtime: a new kind of failure, and texts that no type checks |
| Message on the screen | Kept as a function | Kept as text: English lines on a Spanish page. Cleared on a switch: loses the line that explains an Undo. A code for each message: the same result for more code |
| The browser's language changes while the app is open | Read at start only | Listen for `languagechange`: the event exists, but it is rare and a reload does the same |
| Sorting on `system` | As today | Always the app's language: changes the order for people whose language the app lacks |
| Samples | Language at start, then left alone | Swap untouched samples on a switch: the app would change the list by itself |
| When the menu appears | With Spanish, in 8.3 | In 8.2 with one language, or with one marked "soon": offers what isn't there |
| Top bar on a phone | Two rows of two | Language in the footer or the help: hard to find for someone who can't read the page |

## Threat model

The assets and trust boundaries are those of ADR 0005 to 0007. New input: the stored setting and the browser's list of languages.
Neither is sent anywhere, and the list isn't stored.

| Risk | Mitigation | Owner | ASVS |
|---|---|---|---|
| Spanish samples lead to an old list being deleted | Both languages' samples in `old-keys.ts`, live one release before they are shown; tests that tie them and keep every released one; no way back to a version that lacks a sample that has been shown (point 16) | frontend | 8.3.2 |
| A tampered `language` value | Allow list; anything else reads as `system` | frontend | 5.1.3 |
| A malformed language tag from the browser stops the page, because `Intl` throws on one | `Platform.languages()` leaves out tags that `Intl` refuses | frontend | 5.1.3 |
| Names inside translated sentences are read as markup | Interpolation only, as before; no text in the catalogue holds markup | frontend | 5.3.3 |
| A wrong translation misleads about what is deleted, replaced or shared | Those texts come first in the reader's table. Tests hold "You can undo this" and "Nothing was changed" to the same places in both languages. The owner accepts the rest until the reader has read them (point 20) | owner | 8.3.3 |
| Hidden characters in Spanish text | The policy test for hidden characters covers every file | frontend | - |

## Consequences

- No change to the security policy, Trusted Types, the service worker's settings, or the shape of files and links.
- The module contract goes to 4.0.0: the exported message tables and `STARTER_WHEELS` go, and `defaultState`, `parseState`,
  `parseOldState` and `readState` take the samples. Nothing stored or shared breaks.
- The bundle grows by an estimated 25 to 35 kB from about 286 kB (scripts and styles). That passes no new limit: the warning at
  250 kB shows today, and the error is at 400.
- Every new text needs both languages, and someone who can read them. A third language is one more file and one more entry in
  `LANGUAGES`, and its samples in `old-keys.ts`.
- With 8.3, people whose browser prefers Spanish get Spanish at once. The menu takes them back.
- Going back from 8.3 to 8.2 makes the app English again and keeps the setting. Never go back to a version whose `old-keys.ts`
  lacks a sample that has been shown, in any language. The earliest such version is 8.2 (point 16).
