# Testing

| Layer | Tool | Where | What it proves |
|---|---|---|---|
| Unit | Vitest through the Angular CLI, in jsdom | `src/app/**/*.spec.ts` | Logic and components, at 100% coverage |
| Policy | `node --test` | `tests/` | Project rules: styles, colours, texts, assets, security policy, contrast |
| End to end | Playwright with Chromium | `e2e/` | Real behaviour at 1280×800 and at 360×780 with touch |
| Other browsers | Playwright with Firefox and WebKit, weekly in CI | [playwright.browsers.config.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/playwright.browsers.config.ts) | The same e2e tests pass in Firefox, and in WebKit (Safari's engine) at desktop and phone size |
| Accessibility | axe, inside the e2e tests | `e2e/a11y.spec.ts` | No axe violations in the tested states |
| Build output | `scripts/check-dist.mjs` | `dist/` | The built page is safe to ship |

## Unit tests

Tests replace the browser with [FakePlatform](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/testing/fake-platform.ts):

```ts
const platform = new FakePlatform();
platform.randomValues = [2, 500];   // the winner is option index 2, landing at the slice centre
TestBed.configureTestingModule({ providers: [{ provide: PLATFORM, useValue: platform }] });

const store = TestBed.inject(WheelStore);
store.spin();
platform.flushTimers();             // finish the 4.2-second spin at once
expect(store.result()).toBe(store.options()[2].label);
```

Set `platform.storage = null`, or `failReads` and `failWrites` on `MemoryStorage`, to test blocked or full storage. `platform.preferredLanguages` sets the browser's languages.

Statements, branches, functions and lines must all be 100% for `src/app/`. Only spec files and `testing/` are left out.

## Policy tests

They fail when:

- a component declares styles, or a colour appears outside the theme tokens
- the production page's security policy differs from [csp.md](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/security/csp.md)
- the development and production pages differ in anything but that policy
- code bypasses Angular's sanitisation
- the wheel's easing in the stylesheet differs from the one the ticks are timed with
- the lint rule that keeps browser globals in `platform.ts` is loosened
- a colour theme, in light or dark, lacks a colour or gives text, buttons, focus outlines or slice labels too little contrast (WCAG AA). axe can't check text on SVG shapes, so this test does it
- two neighbouring slices look too much alike, also with the common kinds of colour blindness. Classic has a looser limit, because its colours were kept as they were
- the README's table of shortcuts differs from the list in the app
- a text is written outside the [catalogue](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/i18n/en.ts), in a template or in code
- a text leaves out a value it is given, a limit differs between the languages, or a Spanish text is the same as the English without being on a short list
- a link in this wiki points at a page, an image or a file in the repository that doesn't exist (headings and other sites aren't checked), or a page is missing from its sidebar
- a file, or its name, has a hidden text-direction character that makes code read differently from what runs
- a media file has no licence row in `ASSETS.md`
- the `qr` test package is imported by the app itself
- CI would skip one of the Playwright projects, or half of one

## End-to-end tests

They cover adding, refusing, spinning, weights, misfortune mode, editing, pausing, reordering, removing, undo, saving, upgrading from older data beside an old tab, pasting, starter wheels, saved wheels (two tabs included), wheel files, shared links (hostile ones included), QR codes, results and their counts, running inside a frame, skipping, draws and teams, the presenter view, sound (measured at the output), confetti, themes and colours, forced colours, the shortcuts help, a new version being offered, the whole app in Spanish, keyboard, layout, label fit, touch targets and offline use. A security policy violation in the browser console also fails the run.

The Spanish tests open the same page states as the accessibility tests and look for leftover English. No test can judge the wording: that takes a fluent reader, and nobody has done it yet.

Tests that copy or paste use the real clipboard through the keyboard, because Firefox ignores the text in a made-up paste event. The sound tests put a meter beside the speakers and check when it moves and how far. Firefox needs a sound device to start at all, so CI gives it a silent one.

The QR code is checked by someone else's code, the dev-only [`qr`](https://github.com/paulmillr/qr) package. Unit tests compare our encoder with its encoder, and the e2e tests read the code back from a screenshot. Before release, the largest code was also scanned from a computer screen and a phone screen.

Playwright's own Chromium also needs the `clipboard-write` permission, a name the other browsers don't know.

WebKit applies the policy's `upgrade-insecure-requests` rule to `http://localhost` too, so the app can't load from the test server there. The WebKit run leaves that one rule out of its test build; the live site keeps it.

```bash
npm run e2e                                  # both sizes
npx playwright test --project='phone*'       # one size, spin animation included
npx playwright test e2e/wheel.spec.ts --ui   # interactive
npx playwright test --trace on               # records every test, to look into a failure
```

Recording every test makes a run about a quarter longer, so it is off by default. CI runs each size in two halves at the same time. There, a failed test runs once more and that second try is recorded. The accessibility checks run axe in the page alone, which misses frames from other sites. The app has none, and a check fails if one appears. Only the test that puts the app inside another site's frame checks frames as well.
