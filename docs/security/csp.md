# Content-Security-Policy

The production build ships this policy as a `<meta http-equiv="Content-Security-Policy">` element, the first child of
`<head>` in `dist/index.html` (ADR 0002). GitHub Pages can't send response headers, so the meta element is the only
CSP. ASVS 4.0.3 V14.4.3.

`scripts/check-dist.mjs` reads the policy from the one fenced block below and fails unless the built meta content
equals it exactly; `tests/policy.test.mjs` checks the same against `src/index.prod.html`. Keep this the only fenced
block in the file. A change here needs the same change in `src/index.prod.html` and a review by devsecops.

```text
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none'; require-trusted-types-for 'script'; trusted-types angular wom-service-worker; upgrade-insecure-requests
```

## Why each directive

| Directive | Reason |
|---|---|
| `default-src 'none'` | Deny by default: any fetch type not listed below is blocked. |
| `script-src 'self'` | Only the bundled scripts from our own origin. No inline script, no `eval`. |
| `style-src 'self'` | Only the bundled stylesheet. No `<style>` elements or `style=` attributes (ADR 0002); Angular style bindings write through the CSSOM, which this allows. |
| `img-src 'self'` | The favicon and app icons are bundled files. |
| `font-src 'self'` | No fonts are bundled (system stack); listed so a future font can't come from a CDN. |
| `connect-src 'self'` | No runtime calls to other origins. Same-origin covers the service worker's prefetch and its `ngsw.json` update check. |
| `worker-src 'self'` | `ngsw-worker.js`. |
| `manifest-src 'self'` | `manifest.webmanifest`. |
| `base-uri 'self'` | Angular needs `<base href="/wheelofmisfortune/">` for the Pages sub-path, so `'none'` (chronograph's value) can't be used. `'self'` still stops an injected `<base>` pointing elsewhere. |
| `form-action 'none'` | The option bar is a `<form>` for Enter-to-submit, but the app cancels the submit; nothing is ever posted. |
| `object-src 'none'` | No plugins. |
| `require-trusted-types-for 'script'` | Browsers with Trusted Types refuse plain text in the usual places where it could run as script or be parsed as HTML (`innerHTML`, a script's address), so a slip like that fails instead of running. `import()` isn't covered, only `script-src 'self'` limits it, so ESLint refuses one whose address isn't fixed text. Older browsers ignore it. |
| `trusted-types angular wom-service-worker` | The only two policies that may exist. `angular` is the framework's own, which it creates the first time a compiled template needs it. No template does today; it stays listed so that one can; `angular#unsafe-bypass` is left out on purpose. `wom-service-worker` (`src/app/platform/service-worker-script.ts`) always answers `ngsw-worker.js`: Angular registers its service worker with plain text, which would be refused, and offline use would stop without a visible error. |
| `upgrade-insecure-requests` | Any `http:` subresource URL is fetched as `https:`. |

`frame-ancestors` can't be set from a meta element, so clickjacking protection depends on the host, and
GitHub Pages can't send the header. ASVS 14.4.7 (Level 1) is therefore not met; the user accepted the risk in
[accepted-risks.md](accepted-risks.md).
