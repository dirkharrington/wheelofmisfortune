# Plan: group 9, Firm ground

- Status: **Approved** (2026-12-24, by the user). Nothing is built yet
- Decisions: none that need an ADR. The data design for groups 10 to 14 gets ADR 0013
- Contract: no change
- Builder: one ux-frontend. No backend, no new dependency, no change to the security policy

## Goal

The three largest components are split before the groups that all change them. An installed app has a proper icon on an iPhone.
A bug report can name a version. What a first round on real devices finds is fixed or listed.

**Not here:** new features, the files behind saved data (`*.store.ts`, `domain/`, `storage/`), a manifest in Spanish, and
the build-size limit, which June decides.

## How it fits together

```mermaid
flowchart LR
  subgraph L1["Landing 1: release 1.1.0"]
    A["9.1 Split"] --> B["9.2 Icons"] --> C["9.3 Version"]
  end
  C --> D["Live site"]
  D --> R["Round on real devices, by a person"]
  R --> E["9.4 Fixes: release 1.1.1"]
  F["Data design for groups 10 to 14: docs and contracts only"]
```

An iPhone can only install the app from the live site, so its icon can't be checked before 9.2 is deployed. That is why 9.4 lands
by itself. The rest of the round doesn't depend on this group and can start today, on 1.0.0.

## Stored data

No key, file or link changes.

## What a person sees if a part goes live alone

| Live | What a person sees |
|---|---|
| 9.1 | Nothing new |
| 9.2 | The wheel as the icon on an iPhone, and pictures in the install window of browsers that show them |
| 9.3 | The version in the footer |
| 9.4 | The fixes |

## Tasks

Each row is one pull request, stacked in this order. Every one passes `npm run check` (100% coverage included) and `npm run e2e`
alone.

| PR | Output | Check that proves it | Files |
|---|---|---|---|
| 9.1 | Smaller components, nothing changed on the screen | See "Checks for 9.1" | First commit: `tests/policy.test.mjs`. Then `src/app/focus.ts`, `src/app/saved-wheels/wheel-files.ts`, `src/app/options/starter-wheels.ts`, `src/app/board/topbar.ts` and `src/app/board/stage-settings.ts` (all new, the last four with an `.html`), the three components that they come from, `src/styles.css`, `wiki/Architecture.md`, `wiki/Class-Diagrams.md` |
| 9.2 | PNG icons and two install screenshots | See "Checks for 9.2" | `scripts/make-images.mjs` (new), `public/icons/*.png` and `public/screenshots/*.png` (new), `public/manifest.webmanifest`, `src/index.html`, `src/index.prod.html`, `scripts/check-dist.mjs`, `tests/check-dist.test.mjs`, `tests/manifest.test.mjs` (new), `tests/policy.test.mjs`, `ASSETS.md`, `README.md`, `wiki/User-Guide.md`, `wiki/Development.md` |
| 9.3 | The version in the app, a changelog, issue forms, README corrections | See "Checks for 9.3" | `src/app/version.ts` (new), `src/app/board/board.html`, `src/app/board/board.ts`, `src/app/i18n/en.ts` and `es.ts`, `scripts/messages-table.mjs` and `tests/messages.test.mjs` if they need a sample value, `package.json`, `package-lock.json`, `tests/version.test.mjs` (new), `CHANGELOG.md` (new), `.github/ISSUE_TEMPLATE/` (new), `README.md`, `wiki/Contributing.md`, `wiki/User-Guide.md` |
| 9.4 | Fixes from the round | Each finding has a test that failed first, or a line in `BACKLOG.md` | Known after the round |

### 9.1: where to split

| File | Lines now | What moves out | What stays |
|---|---|---|---|
| `saved-wheels.ts` | 527 | `wheel-files.ts`: export, choosing and reading a file, the preview, and the import | Name, save, load, rename, move, delete, and the one Undo |
| `option-list.ts` | 362 | `starter-wheels.ts`: the row of starter wheels and their loading | The rows, their edit form, sort, shuffle, clear, and Undo |
| `board.ts` | 351 | `topbar.ts`: theme, colours, language and the help button. `stage-settings.ts`: spin length, sound, volume and confetti | Spin and Skip, the keyboard, and every rule about where focus goes |

- **`focus.ts`** gets what is written out several times today: focusing a clicked button for Safari, in `option-list`,
  `saved-wheels`, `draws` and `share-link`, and choosing between Move up and Move down.
- **Undo stays whole.** Undo of an import, and of a starter wheel, is pressed in the parent but returns focus to a button that has
  moved into the child. The child tells the parent what it did and has a method that takes focus. The undo itself doesn't move.
- **Rename and edit forms stay.** They share their status line and focus with the rows around them. Group 10's search box
  changes the option rows anyway, so that is the time to look at them again.
- **Layout.** A component adds an element around its content, and `.panel`, `.topbar` and `.stage-controls` space their direct
  children. Each new element gets a class in `src/styles.css` that keeps today's spacing, as `.option-panel` does.
- One commit for each component, so that a mistake is easy to find.

### Checks for 9.1

| Test | Proves |
|---|---|
| Every existing spec and end-to-end test, **unchanged** | Same behaviour. New components are covered through their parents' specs, which render the whole panel |
| Screenshots before and after, at 1280 and 360 px, light and dark, with a preview and an edit form open | Same pixels. Done once by hand, not kept as a test |
| Bundle size | Recorded in the pull request. It is 312 kB now |
| `tests/policy.test.mjs`, first commit | A commented-out Playwright project no longer counts as present |

The first commit is left over from the review of pull request 79. The name pattern becomes
`/^\s*(?:\{\s*)?name:\s*'([^']+)'/gm`. Tried on 2026-12-24: it finds the same four projects today, and misses `phone-animation`
once that line is a comment, which today's pattern doesn't. The `run:` pattern also ends in `"$`, so that nothing can follow the
shard.

### 9.2: icons and screenshots

| File | Size | From |
|---|---|---|
| `icons/apple-touch-icon.png` | 180 × 180 | `icon-maskable.svg`, which fills its square. iOS rounds the corners itself |
| `icons/icon-192.png`, `icons/icon-512.png` | 192 and 512 | `icon.svg` |
| `icons/icon-maskable-512.png` | 512 | `icon-maskable.svg` |
| `screenshots/wide.png` | 1280 × 800 | The built app, in English |
| `screenshots/narrow.png` | 750 × 1334 | The built app, in English |

- `scripts/make-images.mjs` draws all six with the Playwright that is already installed, so there is no new dependency. It is run
  by hand, and its output is committed. Screenshots go out of date without an error; run it again when the look changes.
- **The manifest lists only the PNG icons.** A
  [WebKit bug report](https://bugs.webkit.org/show_bug.cgi?id=256429) says that an SVG in the list made Safari use no icon at
  all. The SVG files stay on the site, because an app that is already installed may still ask for them.
- **Screenshots stay out of `icons/`.** The service worker downloads everything in there for every visitor. Chrome wants each
  side between 320 and 3,840 px, and the long one at most 2.3 times the short one.
- **The hidden-character check refuses every PNG outside `wiki/`.** It gets one more exception: a file with a PNG signature in
  `public/icons/` or `public/screenshots/`. Its test that refuses `src/a.png` stays.

### Checks for 9.2

| Test | Proves |
|---|---|
| `tests/manifest.test.mjs` | Every picture in the manifest exists and has the size stated, read from the PNG itself. The touch icon has no transparent pixel, or iOS would show black there |
| `tests/check-dist.test.mjs` | A build without the touch icon fails |
| `tests/assets.test.mjs` | Each file has its CC0 row |
| `tests/policy.test.mjs` | Both index files stay equal, and the PNG exception is no wider than stated |
| `browsers.yml` | Runs by itself, as `index.prod.html` changes |
| By hand, on the live site | The right icon on a real iPhone, and the screenshots in Chrome's install window |

### 9.3: version, changelog, issue forms

- `src/app/version.ts` holds the number. `tests/version.test.mjs` fails unless it equals the one in `package.json`,
  `package-lock.json` and the top entry of `CHANGELOG.md`. `package.json` says 0.0.0 today, and the release is 1.0.0.
- The footer shows "Version 1.1.0", or "Versión 1.1.0". That is one new Spanish text for the reader.
- Every merge deploys, but the number changes only with a release. So two builds can show the same number, for example after a
  Dependabot merge. The number says which release; it doesn't identify a build.
- `CHANGELOG.md` starts with 1.0.0, taken from its release notes, and 1.1.0. Later release notes are copied from it.
- Two issue forms, **Something is wrong** and **Idea**. The first asks for the version, the browser and device, the steps, and
  what happened. It warns that issues are public, so no real names from a wheel. A link sends security problems to the private
  form of `SECURITY.md`.
- README: "Project layout" leaves out most folders of `src/app/`, `scripts/` and `docs/plans/`, and says less than `tests/`
  now checks. Every other line is read against the app once.

### 9.4: the round on real devices

A person does this. It takes about an hour, on the live site.

| Device | Try |
|---|---|
| iPhone, Safari | Add to the home screen and check the icon (after 9.2). Open it offline. Spin, edit, rename, move and undo by touch. Scan a QR code. Export and import a file. Does the keyboard cover the field? |
| iPhone, VoiceOver | Add an option, spin, and hear the winner once. Edit an option, undo, and answer a shared link |
| Computer, screen reader | The same, by keyboard only |
| Any, with sound | Ticks match the slices, the chime comes at the stop, and the volume works |
| Windows, a contrast theme | Slices, numbers, focus ring and pointer can all be seen |

For each finding, write down the device, its version, what was done and what happened. Fixed in 9.4: whatever blocks a task, loses
data, or shuts out someone with a screen reader or in high contrast. The rest goes to `BACKLOG.md`. If nothing needs fixing, there
is no 9.4.

## The data design for groups 10 to 14

A separate session writes `docs/adr/0013-*.md` and drafts in `contracts/`, in a pull request of its own, straight from `main`. It
touches no file of the stack except `BACKLOG.md`. It answers every question in the February row of `roadmap-2027.md` and brings
its own questions for the owner. It should be approved before group 10 starts in March.

## Review and release

- **Two landings.** 9.1 to 9.3 land together, are deployed, and become release 1.1.0. 9.4 follows after the round.
- One devsecops review for each landing, at its top commit, after `browsers.yml` is green there.
- **The Spanish comes first.** The accepted risk says to look at it again before the next release, and by 2027-02-28 at the
  latest. 1.1.0 is that release, so a fluent reader reads the texts, or the owner accepts the risk again.
- Release note: a proper icon on the iPhone, and the version at the bottom of the page. An app already on a home screen may need
  to be removed and added again to get the icon. Its saved wheels may go with it, so export them first.

## Decisions by the owner

The first four were approved as recommended on 2026-12-24. The last two still need a person.

| # | Question | Answer |
|---|---|---|
| 1 | Two landings, with the fixes from real devices in the second? | **Yes.** The iPhone icon can only be checked once it is live |
| 2 | Split only what the table for 9.1 names, and leave the edit and rename forms where they are? | **Yes.** It is less risk, and group 10 changes the option rows anyway |
| 3 | The version in the footer? | **Yes.** It is always there on a normal page. The other place, the shortcuts help, is harder to find on a phone |
| 4 | Start now, rather than in February? | **Yes.** January's group is already live, and the time gained goes to the data design |
| 5 | Who does the round on real devices, and when? | Still open: the owner, or someone with an iPhone and a Windows computer. All but the icon can be tried today |
| 6 | The Spanish before 1.1.0: a reader, or accept the risk again? | **A reader**, if one can be found by then. Otherwise the owner is asked to accept it again, with a new date |
