# Wheel of Misfortune

A decision wheel for the desktop. Type the options, press Space, and let fate decide who takes out the trash. It works
offline, remembers your wheel, and needs no account.

**Try it:** https://dirkharrington.github.io/wheelofmisfortune/

## Features

- **Quick entry.** One bar takes one option or several at once: `pizza, tacos, sushi`. A live line under the bar says
  what will be added, or why not (duplicate, too long, wheel full).
- **Weights.** End an option with `x2` to `x10` (`dishes x2`) to make it that many times as likely. To keep such an
  ending as part of the name, add `x1`: `Model x2 x1` is an option called `Model x2`.
- **Draw several.** Draw as many options as you like, one after another with none twice, or put them all in order, and
  copy the result. Weights count, paused options are left out, and nothing is removed or saved.
- **Teams.** Split the options into 2 or more teams whose sizes differ by one at most, and copy them a team per line.
  Weights are ignored and paused options are left out.
- **Fair spins.** The winner is drawn with `crypto.getRandomValues` and rejection sampling, so every option's chance is
  exactly its weight out of the total. The animation only shows the result; it doesn't decide it.
- **Spin length and skip.** Choose None, Short, Normal or Long under the wheel. While it turns, Skip ends the spin at
  once on the winner already drawn. Reduced motion skips the animation whatever is chosen.
- **Presenter view.** The wheel, Spin, Skip and the result, large, and full screen where the browser allows it. Leave
  with its button or <kbd>Esc</kbd>.
- **Sound and confetti.** Both off until you turn them on, under the wheel. Ticks as the slices pass, a short chime for
  the winner, and a volume from 10 to 100%. Confetti is never shown with reduced motion.
- **Saved wheels.** Name the current wheel, keep up to 10, and load one with a click. The last load, replace or delete
  can be undone until you reload the page; undoing a load also ends when you change the options. A wheel keeps whether
  misfortune mode was on when you saved it, and loading it sets the mode. Wheel files and links leave the mode out.
- **Edit in place.** Rename an option or change its weight where it is in the list.
- **Pause.** Leave an option off the wheel for now, without removing it (open it with Edit).
- **Order.** Move an option up or down (in Edit), or sort the list A to Z or shuffle it.
- **Undo.** Removing an option, clearing all of them, sorting, shuffling or clearing the recent results can be
  undone. It lasts until the next change to the options (or the next result), or a reload.
- **Misfortune mode.** Optionally remove the winner after each spin, until nobody is left to blame.
- **Recent results.** The last 100 winners, newest first, with how often each name came up. The newest 10 and the 10
  highest counts show; **Show all results** shows the rest.
- **Light, Dark or System theme,** in Classic, Ocean or Forest colours.
- **English and Spanish.** The app follows the browser's language, and the Language menu at the top changes it. Changing
  it leaves your options, results and saved wheels as they are. No fluent speaker has checked the Spanish yet; corrections
  are welcome as an [issue](https://github.com/dirkharrington/wheelofmisfortune/issues).
- **High contrast.** With forced colours (Windows contrast themes) the wheel takes your system's colours, and when you
  ask for more contrast or force colours, each slice and its row in the list carry the same number.
- **Offline and installable.** Once loaded, it works with no network and can be installed as an app.
- **Updates when you say.** When a new version has been installed, a prompt offers to reload, and says what a reload
  loses. **Later** puts it off; your next visit gets the new version anyway.
- **Private by design.** No backend, no account, no analytics. The app sends nothing anywhere: what you type stays in
  your browser until you share it. A saved file is a copy that anyone who gets it can read.
- **Wheel files.** Export your saved wheels to `wheels.json`, and import them in another browser. You see what will be
  added or replaced before anything changes.
- **Wheel links.** Copy a link to the wheel on screen. Whoever opens it sees every option and its odds, and chooses
  before anything changes. Anyone with the link can read the options.
- **QR code.** Show the same link as a code, to open the wheel on another device. It goes when the options change. A very
  long wheel gets no code; copy its link instead.
- **Shortcuts help.** Press <kbd>?</kbd>, or the **?** button, for every key the app knows.
- **Keyboard first,** and usable on phones down to 360 px wide. Reduced motion skips the spin animation.

## Keyboard

| Key                                           | Action               |
| --------------------------------------------- | -------------------- |
| <kbd>?</kbd>                                  | Show these shortcuts |
| <kbd>/</kbd>                                  | Focus the option bar |
| <kbd>Space</kbd> (outside fields and buttons) | Spin                 |
| <kbd>Enter</kbd> (in the bar)                 | Add the option(s)    |
| <kbd>Esc</kbd> (in the bar)                   | Clear the bar        |
| <kbd>Enter</kbd> (editing an option)          | Save the change      |
| <kbd>Esc</kbd> (editing an option)            | Cancel the change    |
| <kbd>Enter</kbd> (in the name field)          | Save or replace      |
| <kbd>Esc</kbd> (in the name field)            | Clear the name       |
| <kbd>Enter</kbd> (renaming a saved wheel)     | Save the new name    |
| <kbd>Esc</kbd> (renaming a saved wheel)       | Cancel the rename    |
| <kbd>Esc</kbd> (in the import preview)        | Cancel the import    |
| <kbd>Esc</kbd> (in the presenter view)        | Leave the view       |
| <kbd>Esc</kbd> (in this list)                 | Close it             |

"This list" is the shortcuts help, opened by <kbd>?</kbd> or the **?** button at the top. It works in the presenter view
too. While a shared link's question is open it stays closed, so that it never covers the question.

## Development

You need Node 24.15 or later in the 24 line (see `.nvmrc`).

```bash
npm ci
npm start            # dev server on http://localhost:4200
npm run check        # everything below except e2e, at the same time
npm run lint
npm run typecheck
npm run test:ci      # Vitest through the Angular CLI with the 100% coverage gate, and repo-policy tests
npm run e2e          # Playwright, desktop and phone (builds and serves on port 4173)
npm run build        # production build in dist/
node scripts/messages-table.mjs > table.md   # every text in English and Spanish, for whoever checks the Spanish
```

The stack is Angular 22 (standalone components, signals, zoneless change detection), TypeScript 6, the Angular service
worker, Vitest with coverage-v8 through `ng test`, and Playwright with axe. Coverage must stay at 100% for statements,
branches, functions and lines.

## Project layout

| Path             | What's there                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `src/app/`       | `domain/` (pure logic), `storage/`, `platform/`, `wheel/`, `command-bar/`, `saved-wheels/`, `i18n/`, the app shell |
| `src/styles.css` | Theme tokens and every style in the app (components carry none; see ADR 0002)                                      |
| `e2e/`           | Playwright end-to-end, accessibility, layout and offline tests                                                     |
| `tests/`         | Repo-policy tests (assets, styles, build-output gate), run with `node --test`                                      |
| `contracts/`     | Module and storage contracts the code is built against                                                             |
| `docs/adr/`      | Architecture decision records                                                                                      |
| `docs/security/` | CSP and accepted risks                                                                                             |
| `wiki/`          | The [wiki](https://github.com/dirkharrington/wheelofmisfortune/wiki); edit it here, not on GitHub                  |
| `ASSETS.md`      | Licence and source for every bundled icon                                                                          |

## Deployment

Every merge to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`, after CI and the security gates
pass. To retry a failed deploy, use "Re-run failed jobs"; "Re-run all jobs" can upload the site twice, and the deploy
then stops with an error. If the job that builds the site is the one that failed, start a new run with "Run workflow" on
`main` instead. `main` should accept changes only through pull requests with the required checks green.

The same workflow then publishes `wiki/` to the wiki. It stops without changing anything if someone edited the wiki on
GitHub; [ADR 0012](docs/adr/0012-wiki-sync.md) says how to bring such an edit in.

## Security

The baseline is OWASP ASVS 4.0.3 Level 1. The app ships a strict Content Security Policy and makes no runtime network
calls beyond its own files. CI runs lint, the coverage gate, a build-output gate, `npm audit`, registry signature
checks, gitleaks (full history), osv-scanner, semgrep, trivy and zizmor. See `docs/security/`.

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Name

A parody name. The app has no connection to any TV game show and uses none of a show's look, wording or marks.

## Credits

The icons are original to this project (CC0-1.0). See [ASSETS.md](ASSETS.md).
