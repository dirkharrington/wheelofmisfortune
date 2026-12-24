# Security

The baseline is **OWASP ASVS 4.0.3 Level 1**. The app has no accounts, no server and no secrets, so the main risks are injected script and a compromised dependency.

## Content security policy

The production page carries a strict policy that starts from "block everything" and allows only the app's own files. It has no `unsafe-inline` and no `unsafe-eval`.

GitHub Pages can't send custom headers, so the policy is a `<meta>` element, placed first in the page. Two limits follow: it can't stop other sites from framing the app, so [the app checks for itself](#framing), and it can't use per-request nonces. That is why [all styles live in one file](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0002-styles-and-csp.md).

The exact policy, and the reason for each part, is in [csp.md](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/security/csp.md). A test and the build check both fail if the page and that document differ.

### Trusted Types

Browsers that support Trusted Types refuse plain text in the usual places where it could run as script or be parsed as HTML, such as `innerHTML` or a script's address. `import()` isn't covered; the policy limits it to the app's own origin. Only two policies may create trusted values: Angular's own, and [one for the service worker](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/platform/service-worker-script.ts) that always answers `ngsw-worker.js`. Other browsers ignore the rule.

## Handling input

- Labels are cleaned, limited in length and checked before use. See [option rules](Domain-Logic#options).
- Angular escapes everything it displays. A policy test fails if code bypasses that.
- Saved data is treated as untrusted and checked on every load.

### Files and links

Anyone can write a wheel file or link, so the app treats both as hostile ([ADR 0007](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0007-sharing-by-file-and-link.md)):

- The size is checked before anything is decoded or parsed.
- One broken rule refuses the whole file or link. Only known fields are copied.
- Labels and names with hidden characters are refused, so that one can't pass for another. A few that some scripts use still get through; the decision record lists them.
- Nothing changes without a click, and Undo takes it back.
- A link's buttons stay off for its first second. A page that opened the app could otherwise swap the link just before the click.

## Framing

A page can put another site inside a frame and trick people into clicking it. The app checks for a frame when it starts. Inside one it shows only its name and a link to its own tab, reads no storage and has no shortcuts ([ADR 0008](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0008-framing.md)).

## Automated checks

| Check | Finds |
|---|---|
| semgrep | Insecure code patterns |
| gitleaks | Secrets, across the whole Git history |
| osv-scanner, trivy, `npm audit` | Known vulnerabilities in dependencies |
| zizmor | Unsafe workflow settings |
| Registry signatures | Tampered packages |
| Hidden-character test | Text-direction characters that disguise code (Trojan Source) |
| Live-site check | A live file that differs from the checked build |
| Dependabot alerts | Vulnerabilities published after a merge |

## Accepted risks

Listed with an owner and a point to revisit them in [accepted-risks.md](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/security/accepted-risks.md). There are three:

- **Shared address:** other Pages sites on the same account can read this app's saved data. See [shared address](Storage-and-Privacy#shared-address).
- **Missing frame header:** GitHub Pages can't send the header that keeps other sites from framing the app. The app's own check leaves nothing in a frame to click but a link, so what remains is mostly that scanners report the header.
- **Unchecked Spanish:** no fluent person has read the Spanish texts, so a wrong one about deleting, replacing or sharing could mislead someone. This is revisited before the next release, and by 2027-02-28 at the latest.

## Report a vulnerability

Report it privately: open the [private report form](https://github.com/dirkharrington/wheelofmisfortune/security/advisories/new), or choose **Report a vulnerability** on the repository's [Security tab](https://github.com/dirkharrington/wheelofmisfortune/security). You need a GitHub account. Only you and the maintainer can see the report.

Please don't put details in a public issue. Say what you found, how to reproduce it, and which browser you used.
