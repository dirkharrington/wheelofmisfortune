# ADR 0002: All styles in one global stylesheet

- Status: **Accepted** (2026-12-21, by the user)
- Date: 2026-12-21

## Context

GitHub Pages can't send headers, so the CSP is a `<meta>` element (`docs/security/csp.md`) and can't carry a per-request
nonce. Angular injects each component's `styles`/`styleUrl` as a `<style>` element at runtime, which `style-src 'self'`
blocks. The usual fixes are `'unsafe-inline'` (weakens the policy) or a nonce (impossible on static hosting).

## Decision

- Components declare no `styles` or `styleUrl`. Every rule lives in `src/styles.css`, which the build emits as one
  hashed file loaded with `<link rel="stylesheet">`.
- Critical-CSS inlining is off (`optimization.styles.inlineCritical: false`); it would add an inline `<style>` and an
  `onload` handler.
- Dynamic values (the wheel's rotation and transition time) are set through Angular style bindings, which write to the
  CSSOM (`element.style`). CSP doesn't restrict CSSOM writes.
- The production build uses `src/index.prod.html`, which carries the CSP meta element. The dev server uses
  `src/index.html` without it, because the dev server injects inline styles for hot reload.

## Consequences

- `tests/policy.test.mjs` fails if a component file contains `styles:`, `styleUrl` or `styleUrls`.
- The build-output gate (`scripts/check-dist.mjs`) fails on any `<style>` element, `style=` attribute, inline
  `<script>` or inline event handler in `dist/index.html`, and on a CSP meta that differs from `docs/security/csp.md`.
- The e2e suite fails on any CSP violation reported in the console.
