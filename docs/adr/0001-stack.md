# ADR 0001: Stack

- Status: **Accepted** (2026-12-21, by the user, after the first green CI run on `main`)
- Date: 2026-12-21
- Deciders: user (confirm), architect (proposal)

## Context

Wheel of Misfortune is a greenfield, frontend-only PWA that follows the chronograph repo's rules (`CLAUDE.md`):
no backend, no accounts, no runtime network calls, 100% unit coverage, theme tokens, CC0 assets, ASVS L1, strict CSP.
The user asked for Angular instead of chronograph's React.

## Decision

| Concern | Choice | Notes |
|---|---|---|
| Framework | Angular **22.x**, standalone components, signals, zoneless change detection (the default since v21) | Current major as of 2026-12 (22.0 on 2026-06-03; Angular moved to one major a year, so v23 is due 2027-06) |
| Language | TypeScript **~6.0**, `strict`, `noUncheckedIndexedAccess`, `strictTemplates` | Angular 22's supported range. TypeScript 7 is out of scope for the same reason as in chronograph: typescript-eslint doesn't support it yet |
| Build | `@angular/build:application` (esbuild) | Production output goes straight into `dist/` (`outputPath.browser: ""`) |
| Offline | `@angular/service-worker` (`ngsw-config.json`), prefetch of every file | Replaces chronograph's vite-plugin-pwa |
| Unit tests | `@angular/build:unit-test` with the Vitest runner, jsdom, `@vitest/coverage-v8` | Thresholds 100/100/100/100 in `angular.json` (`coverageThresholds`) |
| Repo-policy tests | `node --test tests/*.test.mjs` | No dependencies: assets, styles, CSP source and the build-output gate |
| E2E | Playwright, projects `desktop` (1280x800) and `phone` (360x780, touch), axe in every page state. `desktop-animation` and `phone-animation` run the slow spin test first | `scripts/serve-dist.mjs` serves `dist/` under `/wheelofmisfortune/`, as GitHub Pages does |
| QR code check | `qr` **0.7.2**, dev only, pinned exactly | Another author's encoder and decoder, so that ours isn't checked only by itself (ADR 0010). MIT or Apache-2.0, no dependencies, signed provenance. Only specs and `e2e/` import it; `tests/policy.test.mjs` enforces it |
| Lint | ESLint 10 + typescript-eslint (strict, type-checked) + angular-eslint (including template accessibility) | angular-eslint 22 and typescript-eslint 8 both list ESLint 10 in their peer ranges |
| Format | Prettier, chronograph's settings | |
| Runtime | Node.js **24 LTS** for dev and CI | Chronograph uses Node 26; Angular 22's supported Node range is confirmed for 24, so 24 is the safe pick. Revisit when Angular lists 26 |
| Randomness | `crypto.getRandomValues` with rejection sampling (ADR 0003) | |

### Versions

`package.json` starts with caret ranges because the scaffold was written without registry access. After the first
successful `npm install`, run `node scripts/pin-versions.mjs` to rewrite every range as the exact version in
`package-lock.json` (as chronograph pins), then commit both files. `.npmrc` sets `save-exact=true` for later adds.
It also sets `min-release-age=7`, so npm won't resolve a release less than 7 days old. For an urgent security fix, pass
`--min-release-age=0` to that one install.

The age rule applies only when npm chooses a version. `npm ci` installs whatever `package-lock.json` lists, however new, so
a pull request that locks a day-old release still installs in CI. Check the age of new versions when reviewing a lockfile
change.

`.nvmrc` stays at `24`, not a minor version. Node often ships security fixes as a new minor, and nothing raises `.nvmrc`
automatically. CI sets `check-latest: true`, so each run looks up the newest Node 24 that `setup-node` offers, usually within
days of its release. If the lookup fails, the run uses the runner's cached Node 24 and still passes. `engines` states the
24.15 minimum; npm only warns when a local Node is older.

### Coverage exclusions

`angular.json` measures `src/app/**/*.ts` and excludes only:

| Pattern | Reason |
|---|---|
| `src/app/**/*.spec.ts` | The tests themselves |
| `src/app/testing/**` | Test doubles (`FakePlatform`), used only by specs |

`src/main.ts` (bootstrap call only) is outside `src/app/` and so outside the measured set.

## Consequences

- Inline component styles are not allowed (ADR 0002), so Angular never injects `<style>` elements at runtime.
- Angular's built-in sanitisation covers interpolation; no code uses `innerHTML` or `bypassSecurityTrust*`
  (lint rule `@angular-eslint/template/no-inline-styles` and a policy test back this up).
