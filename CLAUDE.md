# Wheel of Misfortune

A desktop-first decision wheel (PWA), also usable on phones. Type options, spin, and let fate pick who does the dishes.
Frontend only: no backend, no accounts, no runtime network calls.
Stack: Angular 22 (standalone components, signals, zoneless), TypeScript 6, Vitest through the Angular CLI, Playwright.
Decisions: `docs/adr/`. Contract: `contracts/`. Security: `docs/security/`.

These rules are carried over from the chronograph repo and adapted to Angular.

## Compliance baseline
OWASP ASVS 4.0.3 Level 1. devsecops maps every finding to an ASVS requirement.

Dependabot stays clean. In every review, devsecops lists the open alerts
(`gh api 'repos/{owner}/{repo}/dependabot/alerts?state=open'`) and reports each one the branch doesn't fix as a finding
(ASVS 14.2.1) with its fix and owner. Fix alerts before starting other work. One may stay open only if no safe fix exists
and the user accepts it in `docs/security/accepted-risks.md`.

## Rules
- Coverage is 100% statements, branches, functions and lines for `src/app/`. Exclusions are listed in `angular.json`
  (`coverageExclude`) and each one has a reason in `docs/adr/0001-stack.md`. No inline `v8 ignore` comments.
- Every bundled image, sound or font is CC0 or public domain and has an entry in `ASSETS.md`; `tests/assets.test.mjs`
  enforces it.
- All colours, spacing and type come from theme tokens in `src/styles.css`; light and dark both read well.
  `tests/policy.test.mjs` fails on a colour literal anywhere else under `src/app/`.
- Desktop (1024 px and up) is the primary layout; phones down to 360 px must work with 44 px targets.
- Components have no `styles` or `styleUrl`: every style lives in `src/styles.css`, so the strict CSP needs no
  `'unsafe-inline'` (ADR 0002). `tests/policy.test.mjs` enforces it.
- Every browser API reaches the app through the `PLATFORM` token (`src/app/platform/platform.ts`), so unit tests run
  without a real browser. Only `platform.ts` reads real globals; ESLint's `no-restricted-globals` enforces it (specs and
  `testing/` excepted).
- No module throws for expected conditions (bad input, blocked storage). It returns a result or keeps the old state.
- The wiki is edited in `wiki/`, in the pull request that changes what it describes, never on GitHub. `pages.yml` publishes
  it after the deploy (ADR 0012). `tests/wiki.test.mjs` checks its files and links.
- Keyboard first: every action works without a mouse, and axe runs on every e2e page state.

## Commands
`npm run check` runs everything below except e2e, at the same time (about 10 seconds).
`npm run lint`, `npm run typecheck`, `npm run test:ci` (unit tests with the coverage gate, and the repo-policy tests),
`npm run e2e`, `npm run build`.
