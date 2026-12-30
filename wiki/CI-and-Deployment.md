# CI and deployment

![Sequence 9: checks on a pull request, then checks, build and deploy on main](diagrams/sequence-9-build-and-deploy.png)

The diagram shows an earlier version with a separate build before the deploy. The site is now built once, inside CI, and the wiki is published last.

## Workflows

| Workflow | Runs on | Does |
|---|---|---|
| [ci.yml](https://github.com/dirkharrington/wheelofmisfortune/blob/main/.github/workflows/ci.yml) | Pull requests, and called by `pages.yml` | Audits, lint, format, types, build, unit and policy tests, e2e |
| [team-gates.yml](https://github.com/dirkharrington/wheelofmisfortune/blob/main/.github/workflows/team-gates.yml) | Pull requests, and called by `pages.yml` | zizmor, semgrep, gitleaks, osv-scanner, trivy |
| [pages.yml](https://github.com/dirkharrington/wheelofmisfortune/blob/main/.github/workflows/pages.yml) | Push to `main`, or started by hand | Runs both of the above, then deploys the site that CI built and checked, then checks the live site, then publishes this wiki |
| [browsers.yml](https://github.com/dirkharrington/wheelofmisfortune/blob/main/.github/workflows/browsers.yml) | Every Monday, by hand, and on pull requests that change the browser setup or the production page | The e2e tests in Firefox, with a silent sound device, and WebKit. Not a required check |

A deploy runs only if every CI job and security gate passes on `main`.

## What keeps it fast

A pull request takes about a minute and a half and a deploy about two and a half minutes.

- Independent checks run at the same time, through [scripts/parallel.mjs](https://github.com/dirkharrington/wheelofmisfortune/blob/main/scripts/parallel.mjs). It fails if any of them fails.
- The site is built once. It is built, checked and uploaded before the lint tools run, so they can't change what is deployed.
- The browser jobs download only the headless browser. Their fonts install in the background, with retries because the package mirror sometimes hangs. Later tries alternate with Ubuntu's main archive.
- The two tests that wait for a real spin start first and overlap with the rest.

Every job still checks package signatures before it runs any package's code. That costs 8 to 11 seconds a job and is kept on purpose.

## Before the site is published

[check-dist.mjs](https://github.com/dirkharrington/wheelofmisfortune/blob/main/scripts/check-dist.mjs) reads the built files and stops the deploy if:

- the security policy is missing, isn't first in `<head>`, or differs from the documented one
- the page has inline scripts, inline styles or event handler attributes
- the page loads anything from another site
- a source map or a required file is wrong: maps must be absent, and the manifest and service worker present

## After the site is published

[check-live.mjs](https://github.com/dirkharrington/wheelofmisfortune/blob/main/scripts/check-live.mjs) downloads every file from the live site and compares it with a SHA-256 fingerprint that CI took of the checked build. Files that differ are tried again for about 11 minutes, because GitHub's cache may keep an old one for 10. If any still differ, the deploy run fails. The job that does this has no permission to deploy.

Then [sync-wiki.mjs](https://github.com/dirkharrington/wheelofmisfortune/blob/main/scripts/sync-wiki.mjs) publishes the folder `wiki/` as this wiki ([ADR 0012](https://github.com/dirkharrington/wheelofmisfortune/blob/main/docs/adr/0012-wiki-sync.md)). It comes last, so the wiki never describes an app that isn't live. If someone edited the wiki on GitHub, it stops and changes nothing. The one exception is an edit that only brings back an earlier version of `wiki/`: the next change replaces it, and it stays in the wiki's history.

## Supply chain

- Actions are pinned to full commit SHAs, and workflows get only the permissions they need. Only the deploy job can publish the site, and only the wiki job can write to a repository. That job installs no packages, and its key is made for the run and stored nowhere.
- Packages install from the lockfile with install scripts turned off, and their registry signatures are checked.
- CI looks up the newest Node 24 that `setup-node` offers on each run, and falls back to the runner's cached Node 24.
- Dependabot checks npm and Actions weekly and waits at least 7 days after a release. It only opens pull requests; a person reviews and merges them.

## When something fails

| Failure | Look at |
|---|---|
| Unit tests pass but the job fails | The coverage table: something in `src/app/` isn't covered |
| Format check | Run `npm run format` and commit |
| E2E | The `playwright-report` artifact of the job that failed (each size runs in two halves), which includes a trace of the failed test's second try |
| Build-output gate | The `check-dist:` lines in the log |
| Live site serves the checked build | The `live site:` lines name each file that differs. The site is already published at this point |
| Publish the wiki | The `wiki:` line in the log. If it says the wiki was edited directly, copy the wiki as it is into `wiki/`, in a commit of its own, and merge that. The site is already published at this point |
| osv-scanner or `npm audit` | A dependency has a known vulnerability; update it |

**Retry a deploy:** use **Re-run failed jobs**. If the job that builds the site failed, choose **Run workflow** on `main` instead, because running that job twice uploads the site twice and stops the deploy.

**Undo a bad release:** revert its merge commit in a pull request and merge that. The site redeploys from `main`.
