# ADR 0012: The wiki is published from this repository

- Status: **Accepted** (2026-12-24, by the user)
- Date: 2026-12-24

## Context

GitHub keeps a wiki as a second git repository, `wheelofmisfortune.wiki`. It has 18 pages, 2 diagram sources and 16 images, about
4 MB, and is updated by hand after each merge. That has three problems:

- A cloud session can write to this repository but not to the wiki. After pull request 72 the wiki's Security page stayed behind
  for that reason.
- Wiki edits skip everything that guards the rest: no pull request, review, secret scan or test for hidden characters.
- The wiki changes at another moment than the app it describes.

## Decision

### Where the text lives

1. The folder `wiki/` in this repository holds the whole wiki, with the same names and folders. It is the only place to edit it.
   The wiki on GitHub is a copy.
2. A pull request that changes the app changes the wiki pages with it, as it already does for the README.
3. The first import is byte for byte, so that it can be checked and publishes nothing. `wiki` goes into `.prettierignore`, as
   `docs` is, because Prettier would rewrite 16 of the 18 pages.

### Publishing

4. A new last job, `wiki`, in `pages.yml`. It needs `gates` and `live`, so the wiki changes only once the scans have passed and the
   live site serves the app that the pages describe. It runs on `main` only, never for a pull request.
5. The logic is `scripts/sync-wiki.mjs`, with Node built-ins and git only. The job installs no packages and uses no action except
   the pinned `actions/checkout`.
6. It copies no files. Git names a folder by a hash of its content, the tree, so the script compares two hashes and hands the
   folder over as it is:

   | Step | What it does |
   |---|---|
   | Newest? | If `main` has moved on, stop with a notice. The newer run publishes. So running an old job again can't take the wiki back |
   | Same? | If the tree of `wiki/` is the tree of the wiki's last commit, stop: nothing to do |
   | Ours? | If the wiki's tree isn't one that `wiki/` has had in the history of `main`, someone edited the wiki directly. Fail and publish nothing (point 8) |
   | Publish | `git commit-tree` with the tree of `wiki/` on top of the wiki's last commit, then a normal push, never a forced one |

7. Added, changed, renamed and deleted pages all follow from that. The wiki keeps its history. The commits are by
   `github-actions[bot]` and name the commit of `main` they came from. If `wiki/` is missing, the job fails; it never empties the
   wiki. If someone edits the wiki between the check and the push, git refuses the push.

### Edits made on the wiki itself

8. They are never overwritten, with one exception: an edit that puts the wiki back to exactly what `wiki/` once was looks like our
   own (point 6). Its content is in this repository already, and its commit stays in the wiki's history. For any other edit the
   job fails, GitHub emails the owner, and the log names the commits, but not their text, because GitHub reads commands from a
   log. To bring one in, copy the wiki as it is into `wiki/`, in a commit of its own, and merge that. The trees match again and
   the next change is published. This works because the repository uses merge commits; a squash that mixed the import with other
   edits would hide the match.
9. A failure here comes after the deploy and doesn't touch the live app.

### Access

10. The job gets `contents: write` from the token that GitHub makes for each run. No other job gets it, and there is no stored
    secret. The pinned checkout action gets the token too, as it does in every job, but doesn't keep it. Of our own git commands
    only the push gets it, through a git credential helper that reads an environment variable, so it isn't in a command line, a
    file or a log. The push follows no redirect, so no other site can ask for it.
11. That permission covers this repository too, as GitHub has none for a wiki alone. `main` is protected, for admins as well, so the
    token can't push there. It could write other branches, tags and releases. Small code, no packages and one step keep that remote.

```yaml
wiki:
  name: Publish the wiki
  needs: [gates, live]
  if: github.ref == 'refs/heads/main'
  runs-on: ubuntu-latest
  timeout-minutes: 5
  permissions:
    contents: write # push to the wiki, which has no permission of its own
  steps:
    - name: Check out
      uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      with:
        persist-credentials: false
        fetch-depth: 0 # the check for direct edits reads the history
    - name: Publish
      env:
        WIKI_TOKEN: ${{ github.token }}
        WIKI_URL: ${{ github.server_url }}/${{ github.repository }}.wiki.git
      run: node scripts/sync-wiki.mjs "$WIKI_URL"
```

### Tests

12. `tests/sync-wiki.test.mjs` runs the script against throwaway local repositories: nothing changed, a change, a new page, a
    deletion, a direct edit, a direct edit brought in, an edit that arrives before the push, a `main` that has moved on, and a
    missing folder. It also pushes to a local web server that asks for a password, and checks that only the push had the token and
    that a redirect doesn't pass it on.
13. `tests/wiki.test.mjs` checks the folder: only ordinary `.md`, `.png` and `.drawio` files (no links to other files, no
    scripts); every link to a page, an image or a file in this repository leads somewhere; and every page is in the sidebar.
14. The test for hidden characters reads every tracked file as text, so it fails on images, on purpose. It will skip a file only if
    it is under `wiki/`, ends in `.png` and starts with the PNG signature. The pages and `.drawio` files stay under the test.

## Options considered

| Question | Chosen | Rejected |
|---|---|---|
| How to reach the wiki | A job in `pages.yml` | **Update it by hand from the owner's computer:** no work now, but it is the step that was just missed. **Only link from the wiki to `docs/`:** simplest to keep, but loses the sidebar and the guide's address |
| When | After the live check | A workflow of its own on changes to `wiki/`: faster, but the wiki could describe an app that failed to deploy. `workflow_run`: runs with write access after another workflow, a known weak spot |
| Code | Our own script | An action from the marketplace: someone else's code with write access to this repository |
| Token | The one made for the run | A personal token or a deploy key: lasts for months, has to be stored and replaced, and can leak |
| Direct edits | Stop and tell | Overwrite: loses someone's work without a word. Copy them back by itself: a job that writes to `main` past the review |
| Both directions | No | Two places to edit means conflicts that nobody is there to settle |

## Threat model

New asset: the wiki's content. New trust boundary: a job that can write.

| Risk | Mitigation | Owner | ASVS |
|---|---|---|---|
| A pull request from a stranger reaches the token | `pages.yml` runs only on `main` or when started by hand, and the job only on `main` | devsecops | 4.1.3 |
| Changed code uses the token against this repository | No packages in the job, one pinned action, the token only for the checkout and the push, `main` protected | devsecops | 10.3.2 |
| The token leaks into a log | Never in a command line or address; GitHub also masks it | devsecops | 7.1.1 |
| A secret or hidden character reaches the wiki | The folder passes the same scans and tests as the code, before publishing | devsecops | - |
| Someone's edit is lost | Points 7 and 8 | architect | - |
| A stranger edits the wiki | GitHub limits it to collaborators by default. The owner checks that this is still on | owner | 4.1.3 |

## Rollout

| Pull request | Content | Done when |
|---|---|---|
| 1 | Import, script, job, tests, and the changes to `.prettierignore` and the hidden-character test. `CLAUDE.md` gets the rule "edit the wiki in `wiki/`, in the same pull request" | The job runs after the merge and says there is nothing to do |
| 2 | The accepted risk that is missing from the Security page, and new text for Contributing (it says to clone the wiki) and CI and deployment | Both show on the wiki |

- Nobody edits the wiki directly from the import on. If it changes between the import and the merge, import again.
- **The scheduled tasks** (weekly tidy and monthly feature) may still push to the wiki. Their instructions change with pull
  request 1, or the first direct push stops the job.
- To go back, remove the job. The wiki keeps its content and can be edited by hand again.

## What was tried, and what wasn't

Tried on 2026-12-24 with local copies of both repositories: the import gives the same tree as the wiki; publishing an edit
together with a deletion; doing nothing when nothing changed; refusing after a direct edit; and publishing again once that edit was
brought in. With the wiki in place, linting passes, no link to a page or a repository file is broken, and of the tests in `tests/`
only the one for hidden characters fails, on the images.

**Not tried:** that the run's own token may push to the wiki. It is common practice, but we found no GitHub page that promises it,
and only a run on GitHub can show it. Pull request 2 is that test. If the push is refused, the job fails and the wiki is unchanged.
Then this decision comes back to the owner, because the way out is a stored key. The scanners in `team-gates.yml` weren't run on the
imported files either; pull request 1 does that.

## Consequences

- Any session that can open a pull request here can update the wiki, cloud sessions included.
- A typing error on a wiki page takes a pull request and a full deploy, a few minutes instead of seconds.
- A clone grows from about 1 MB to about 5 MB, and by the size of each new image. Replace images sparingly.
- Images in `wiki/` aren't part of the app, so `ASSETS.md` doesn't list them.
