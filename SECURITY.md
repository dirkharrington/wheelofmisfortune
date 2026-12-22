# Security policy

## Report a vulnerability

Report it privately through GitHub's
[private report form](https://github.com/dirkharrington/wheelofmisfortune/security/advisories/new). You need a GitHub
account. Only you and the maintainer can see the report.

Please don't put details in a public issue or pull request.

Include:

- what you found and what someone could do with it
- the steps to reproduce it
- the browser and device you used

## Supported version

Only the live site, https://dirkharrington.github.io/wheelofmisfortune/, is supported. It is built from the latest
`main`. A fix ships by updating the site; older commits don't get fixes.

## Scope

In scope:

- the app and its service worker
- the build and deploy workflows in `.github/workflows/`
- the dependencies, where the problem affects this app or its build

Already known:

- Other sites on `dirkharrington.github.io` share this app's browser storage. See the
  [accepted risks](docs/security/accepted-risks.md).
- The app can be shown in a frame on another site, because GitHub Pages can't send the header that prevents it. See
  the [content security policy](docs/security/csp.md).

Problems in GitHub itself go to [GitHub](https://bounty.github.com/).

The security baseline is OWASP ASVS 4.0.3 Level 1.
