# Contributing

## Make a change

1. Create a branch from `main`.
2. Make the change with its tests. Follow the [project rules](Development#project-rules).
3. Run the checks:
   ```bash
   npm run format
   npm run check
   npm run e2e
   ```
4. Open a pull request that says what changed and why.
5. Merge when every check is green and the security review has passed. Merging deploys the site.

## Changes that need more

| Change | Also do |
|---|---|
| A signature in [contracts/modules.md](https://github.com/dirkharrington/wheelofmisfortune/blob/main/contracts/modules.md) | Update the contract and its version, and say so in the pull request |
| A text in the app | Change it in both [en.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/i18n/en.ts) and [es.ts](https://github.com/dirkharrington/wheelofmisfortune/blob/main/src/app/i18n/es.ts). A test fails on a text written anywhere else. Have someone fluent read the Spanish: `node scripts/messages-table.mjs > table.md` prints both side by side |
| The sample options | Add the new ones to `old-keys.ts` in a release before the one that shows them, and never remove an old one ([why](Storage-and-Privacy#data-from-earlier-versions)) |
| Something this wiki describes | Change the page in [wiki/](https://github.com/dirkharrington/wheelofmisfortune/tree/main/wiki), in the same pull request ([how](#update-this-wiki)) |
| Saved data | Update the schema in [contracts/](https://github.com/dirkharrington/wheelofmisfortune/tree/main/contracts) (`storage-v2`, `saved-wheels-v2`, `settings` or `option`) and write an [ADR](Decisions) |
| The security policy | Change `docs/security/csp.md` and `src/index.prod.html` together |
| A new image, sound or font | Add a row to [ASSETS.md](https://github.com/dirkharrington/wheelofmisfortune/blob/main/ASSETS.md); CC0 or public domain only |
| A new dependency | Explain why it is needed, and check its age and publisher |

## Review a dependency update

- Are all checks green on the latest commit?
- How old is each new version in `package-lock.json`? `npm ci` doesn't apply the 7-day rule to versions already in the lockfile.
- Has the publisher changed, or has an install script appeared?

## Update this wiki

The pages live in the folder [wiki/](https://github.com/dirkharrington/wheelofmisfortune/tree/main/wiki) of the repository. Change them there, in a pull request. A merge to `main` publishes them after the site ([how it works](CI-and-Deployment#after-the-site-is-published)).

Don't edit a page here on GitHub. That stops the publishing until the edit has been copied into `wiki/`. One case isn't noticed: an edit that puts the whole wiki back to an earlier version. The next change replaces it.

A new page also goes into `_Sidebar.md`. A test checks that, and that every link to a page, an image or a file in the repository leads somewhere. It doesn't check headings or other sites, so try those links yourself.

## Update the diagrams

The `.drawio` files in `wiki/diagrams/` are the originals. The PNG files are exported from them.

1. Create a branch from `main`.
2. Open `wiki/diagrams/class-diagrams.drawio` or `wiki/diagrams/sequence-diagrams.drawio` in draw.io and edit the page.
3. Export that page as PNG at 150% with a 16 px border and a white background, over the old file.
4. Update the commit named at the top of the diagram page, then open a pull request.

Update them when a class, a public function or the order of a flow changes.
