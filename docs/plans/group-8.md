# Plan: group 8, Spanish

- Status: **Approved** (2026-12-23, by the user). All three are built
- Decisions and threat model: `docs/adr/0011-spanish.md`
- Contract: `contracts/modules.md` 4.1.0, `contracts/settings.schema.json`
- Builder: one ux-frontend. No backend, no new dependency, no change to the security policy

## Goal

The whole app in Spanish or English, following the browser or the person's choice.

**Not here:** a third language, translating what people typed, a language in files or links, a translated manifest, README or
wiki, and languages written from right to left.

## How it fits together

```mermaid
flowchart LR
  P["Platform.languages()"] --> I["i18n/i18n.ts"]
  S["SettingsStore, language"] --> I
  L["domain/language.ts"] -->|chooseLanguage, dateLocale, sortLocale| I
  C["i18n/en.ts, es.ts"] -->|MESSAGES| I
  I -->|t| T["Templates and Say messages"]
  I -->|locales| R["Dates and sorting"]
  I -->|samples, at start| W["WheelStore"]
  I -->|setPageLanguage| D["lang on the page"]
```

## Stored data

| Key | Change | Moving over |
|---|---|---|
| `wheelofmisfortune:settings:v1` | Optional `language` (8.2) | None. Absent means `system` |
| Every other key, files and links | None | - |

## What a person sees if a part goes live alone

| Live | What a person sees |
|---|---|
| 8.1 | Nothing new |
| 8.2 | Nothing new. There is no menu, and a Spanish browser still gets English with today's dates |
| 8.3 | The menu, Spanish, and dates and sorting that follow |

The approved split had the menu, sorting and dates in 8.2. Alone, that would offer a menu with one language, and give someone in
Mexico English dates for a while. So all three move to 8.3.

## Frontend tasks

Each row is one pull request, stacked in this order. Every one passes `npm run check` (100% coverage included) and `npm run e2e`
alone. Each `.ts` file brings its `.spec.ts`. Nothing runs in parallel: one builder, and the rows share files.

| PR | Output | Check that proves it | Files |
|---|---|---|---|
| 8.1 | Every text in one English catalogue, nothing changed on the screen | See "Checks for 8.1" | First commit: `e2e/fixtures.ts`. Then `src/app/i18n/en.ts`, `messages.ts` and `i18n.ts` (new), `src/app/domain/options.ts`, `saved-wheel.ts`, `portable.ts` and `starters.ts`, `src/app/describe-option.ts`, `src/app/storage/persisted-state.ts` and `old-keys.ts`, `src/app/wheel/*`, `src/app/app.html`, `src/app/app.ts`, and the `.ts` and `.html` files in `board/`, `command-bar/`, `draws/`, `help/`, `options/`, `results/`, `save-warning/`, `saved-wheels/`, `sharing/` and `update-prompt/`, `tests/texts.test.mjs` (new), `tests/shortcuts.test.mjs` |
| 8.2 | The way a language is chosen, with English as the only one | See "Checks for 8.2" | `src/app/domain/language.ts` (new), `src/app/domain/settings.ts`, `src/app/storage/settings-storage.ts`, `src/app/storage/old-keys.ts`, `src/app/platform/platform.ts`, `src/app/testing/fake-platform.ts`, `src/app/i18n/messages.ts`, `src/app/i18n/i18n.ts`, `src/app/app.ts`, `playwright.config.ts` |
| 8.3 | Spanish, the menu, dates and sorting | See "Checks for 8.3" | `src/app/i18n/es.ts` (new), `src/app/i18n/messages.ts`, `src/app/i18n/i18n.ts`, `src/app/domain/language.ts`, `src/app/board/*`, `src/app/app.html`, `src/app/results/results.ts`, `src/app/wheel/wheel.store.ts`, `src/styles.css`, `src/index.html`, `src/index.prod.html`, `scripts/messages-table.mjs` (new), `tests/messages.test.mjs` (new), `e2e/spanish.spec.ts` (new), `e2e/fixtures.ts`, `e2e/a11y.spec.ts`, `e2e/layout.spec.ts`, `README.md` |

### First commit of 8.1: two test follow-ups

- **Exactly one refused style for each scan in WebKit.** The guard counts the refused styles and expects as many as there were
  scans, not that many at most. In the other browsers it expects none.
- **A faster scan.** `scanCode` returns the pixels as a plain array. On the phone that is 750 × 750 × 4 = 2.25 million numbers,
  which Playwright packs one by one. It packs a typed array as one base64 text (`utilityScriptSerializers` in the installed
  `playwright-core` 1.66.1), so return `new Uint8Array(pixels.buffer)`. Run `browsers.yml` by hand on this commit. If the
  version 25 scan still takes over 15 of its 30 seconds in WebKit, give that one test 60 seconds, with a comment that says why.

### Checks for 8.1

| Test | Proves |
|---|---|
| Every existing spec and end-to-end test | No expected text changes in this pull request. A changed one means that a person would see it |
| `tests/texts.test.mjs`, templates | No text outside the catalogue. It reads each template with `parseTemplate` from the installed `@angular/compiler`, and fails on a text with a letter, on `aria-label`, `title`, `placeholder` or `alt` with fixed words, and on words inside a binding |
| `tests/texts.test.mjs`, TypeScript | The same for code outside `src/app/i18n/`, read with the installed `typescript`: any string, or fixed piece of a template string, that has a letter in it. Import paths, types and property names don't count. Exceptions, such as key names, selectors and storage keys, are listed with their reason. Planted mistakes prove that both halves fire, the short ones included: `(weight ${n})`, `${n} wheels`, `'on'` and `'off'`, `under 1%` |
| `tests/shortcuts.test.mjs` | README's table is the help's list, in the same order, with the English texts |
| `npm run typecheck` | `en.ts` has a text for every `AddError`, `WheelsError` and `PortableError` (`satisfies`), so a new error without one fails |

- Signals that hold text now hold `Say`: in `command-bar`, `option-list` (outcome and refusal), `saved-wheels` (outcome, refusal,
  file status and `mode.otherwise`), `share-link`, `draws`, `results`, `link-offer`, `update-prompt` and `board` (`linkNews`).
  Where `''` means "nothing" it becomes `null`.
- `option-list` and `saved-wheels` find a button by its `aria-label`. They must build that label with the same catalogue function
  as the template.
- `PreviewItem.action` holds English words today. It becomes `'add' | 'replace'`.
- The list of starter wheels is tracked by id, not by name.
- The English stays word for word, "Wheel with 1 options" included. 8.3 corrects that one.

### Checks for 8.2

| Test | Proves |
|---|---|
| `language.spec.ts` | `chooseLanguage` with made-up lists of offered languages: the first match wins, by main part, `ES-mx` too; no match gives `en`; an explicit choice wins. Both locales, with every row of the table in ADR 0011 |
| `settings-storage.spec.ts` | `language` survives the round trip. `es` before 8.3, `"fr"` and `3` read as `system`, and stay stored while another setting changes |
| `old-keys.spec.ts` | An old list is kept beside each Spanish sample. Every sample of every language in `LANGUAGES` is in the list, and so is every sample in the spec's own list of released ones, which only grows |
| `platform.spec.ts` | Malformed tags are left out, and no list at all gives an empty one. `setPageLanguage` sets `lang` |
| `i18n.spec.ts`, `app.spec.ts` | A framed page reads the browser's list and not storage. `lang` is set |

- `playwright.config.ts` gets `locale: 'en-US'`. It is Playwright's default already, but the tests now depend on it.

### Checks for 8.3

| Test | Proves |
|---|---|
| `tests/messages.test.mjs` | Every function, in both languages, shows each value it is given; one without a row of sample values fails. A Spanish text equal to the English one must be on a short list. Samples and starters obey the option rules. A visible label is part of its accessible name |
| `i18n.spec.ts` and the panels' specs | A switch changes a message on the screen and keeps its Undo, the options, the result and the saved wheels |
| `option-list.spec.ts` | English "Dinner", a switch, then "Cena": it loads, and Undo leads back to the first list |
| `wheel.store.spec.ts` | Spanish samples on a first start in Spanish; a switch leaves them alone; the order with `ñ` in `es`, and unchanged on `system` |
| `results.spec.ts` | Dates in `es-MX`, plain `es` and `en-GB` |
| `board.spec.ts` | `/` and `?` typed as Shift and another key, as on a Spanish keyboard. The handlers go by `event.key` already and allow Shift |
| `e2e/spanish.spec.ts` | See below |
| By hand, by the reader | Every text. Meant for before the merge; the owner waived that on 2026-12-24 (ADR 0011 point 20), so it is still to be done |

`e2e/spanish.spec.ts` runs with `locale: 'es-MX'` on both screen sizes. Everything else stays in English.

- One test for each page state of `a11y.spec.ts`, in one theme, because colours don't depend on the language. Each checks axe, no
  sideways scroll, 44 px targets, and that no text or label on the page is one of the English catalogue's.
- The top bar, the open help, and the presenter view with the wheel and the result on one screen.
- The menu by keyboard: `lang` changes, focus stays, the result and Undo stay, a reload keeps the choice, and back again.
- Shared helpers move from `a11y.spec.ts` and `layout.spec.ts` to `fixtures.ts`.
- An estimated 15 to 20 tests more for each screen size, on about 170. The change to `index.prod.html` makes `browsers.yml` run on
  this pull request too.

## What the person sees

| Part | English | Spanish draft |
|---|---|---|
| Menu | Language: System, English, Español | Idioma: Sistema, English, Español |
| Tagline | Let fate decide who does it. | Deja que el destino decida a quién le toca. |
| Without scripts | Wheel of Misfortune needs JavaScript. | Wheel of Misfortune necesita JavaScript. |
| Samples | Do the dishes, Take out the trash, Fold the laundry, Walk the dog, Clean the bathroom, Buy the snacks | Lavar los platos, Sacar la basura, Doblar la ropa, Pasear al perro, Limpiar el baño, Comprar los snacks |
| Starter wheels | Dinner, Chores, Yes or no | Cena, Tareas, Sí o no |

Words to use throughout, for the reader to confirm first: wheel = ruleta, option = opción, spin = girar, weight = peso,
paused = en pausa, draw = sorteo, misfortune mode = modo infortunio. Keys: Espacio, Enter, Esc. A percentage has a no-break space
before the sign, written as `\u00a0`.

**Top bar on a phone.** At 360 px there are 328 px to use. Three menus and the help button need an estimated 370, so the button
would drop to a row of its own. Up to 30 rem wide the four sit in two rows of two, with the menus as wide as their column. The bar
grows by one row, about 68 px.

**For the reader.** `node scripts/messages-table.mjs` prints a table: where a text shows, the English, the Spanish. Texts about
deleting, replacing, sharing and privacy come first. The owner passes it on, and the pull request with the corrections says who read which commit.
A later change to a Spanish text needs another look at that text.

## Backend tasks

None.

## Review and release

- **Two landings.** 8.1 and 8.2 land together and are deployed. 8.3 merges only after that, with its own review. ADR 0011 point
  16 has the reason: an old list could be lost otherwise.
- Each landing gets one devsecops review at its top commit, over ADR 0011 and its threat model.
- The reader confirms the six samples before 8.2 if possible. One that changes later joins `old-keys.ts` in a release of its own,
  before 8.3, and the old one stays.
- Never go back to a version whose `old-keys.ts` lacks a sample that has been shown, in any language. The earliest such version
  is 8.2. Otherwise fix forward.
- Record the new bundle size in 8.1 and 8.3. The estimate is 25 to 35 kB in all; the build fails at 400 kB.
- Release note: the app follows the browser's language, and the menu changes it.

## Decisions by the owner

The first four were approved as recommended on 2026-12-23.

| # | Question | Answer |
|---|---|---|
| 1 | Move the menu, dates and sorting from 8.2 to 8.3? | **Yes.** 8.1 and 8.2 can then go live with nothing new to see |
| 2 | Does a message on the screen change language at once, though a screen reader may read it again? | **Yes.** The other choices leave English lines or lose the Undo hint |
| 3 | Dates follow the app's language, while sorting on "System" stays with the browser's? | **Yes.** People whose language the app lacks get English dates; their sort order doesn't change |
| 4 | Two rows in the top bar on phones? | **Yes.** The menu stays where someone who can't read the page will look |
| 5 | Who reads the Spanish? | Still open. On 2026-12-24 the owner chose not to hold 8.3 for it |
