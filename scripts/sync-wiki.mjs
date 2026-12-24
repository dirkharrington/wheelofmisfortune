// Publishes the folder wiki/ to the wiki on GitHub, which is a second git repository (ADR 0012).
//   WIKI_TOKEN=... node scripts/sync-wiki.mjs https://github.com/<owner>/<repo>.wiki.git
// Copies no files: git names a folder by a hash of its content, the tree, so this compares two trees and commits the one
// of wiki/ on top of the wiki's last commit. It never forces a push and never overwrites an edit made on the wiki.
// Node built-ins and git only. Only the push sees the token. The log shows no text that someone could have written on
// the wiki, because GitHub reads commands from the log.
// The function is exported so tests/sync-wiki.test.mjs can try it on local repositories.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BRANCH = 'refs/heads/master'; // the only branch GitHub shows as the wiki
const BOT = [
  '-c',
  'user.name=github-actions[bot]',
  '-c',
  'user.email=41898282+github-actions[bot]@users.noreply.github.com',
];
// Git asks this for the password, so that the token is in no command line and no file. The first, empty helper turns off
// any other. The helper would answer for any site, so the push follows no redirect.
const FROM_ENVIRONMENT = [
  '-c',
  'http.followRedirects=false',
  '-c',
  'credential.helper=',
  '-c',
  'credential.helper=!f() { test "$1" = get && echo username=x-access-token && echo "password=$WIKI_TOKEN"; }; f',
];

/**
 * Publishes wiki/ of the commit checked out in `repo` to the repository at `wiki`.
 * Returns { status, message }, where status is `published`, `same`, `outdated` or `failed`.
 * `beforePush` is for the tests: it runs between the checks and the push.
 */
export function syncWiki({ repo, wiki, token = '', beforePush = () => {} }) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
  delete env.WIKI_TOKEN;
  const git = (args, options = {}) =>
    execFileSync('git', args, {
      cwd: repo,
      env,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
      ...options,
    }).trim();
  const failed = (message) => ({ status: 'failed', message });

  if (git(['rev-parse', '--is-shallow-repository']) !== 'false') {
    return failed('the checkout has no full history, so edits made on the wiki could go unseen.');
  }

  const head = git(['rev-parse', 'HEAD']);
  // ls-remote also lists a branch whose name only ends like this, such as a/refs/heads/main.
  const newest = git(['ls-remote', 'origin', 'refs/heads/main'])
    .split('\n')
    .map((line) => line.split('\t'))
    .find(([, name]) => name === 'refs/heads/main');
  if (!newest) return failed('the repository has no branch main, so nothing was published.');
  if (newest[0] !== head) {
    return { status: 'outdated', message: 'main has moved on; its own run publishes the wiki.' };
  }

  // What wiki/ was in every commit of this history, so also what a sync may have published.
  const history = git(['rev-list', 'HEAD']).split('\n');
  const known = new Set(
    git(['cat-file', '--batch-check=%(objecttype) %(objectname)'], {
      input: history.map((commit) => `${commit}:wiki\n`).join(''),
    })
      .split('\n')
      .filter((line) => line.startsWith('tree '))
      .map((line) => line.slice('tree '.length)),
  );
  const [entry = ''] = git(['ls-tree', 'HEAD', 'wiki']).split('\n');
  const [, tree] = entry.match(/^040000 tree ([0-9a-f]+)\t/) ?? [];
  if (!tree) return failed('there is no folder wiki/, and the wiki is never emptied.');

  git(['fetch', '--quiet', '--no-tags', wiki, BRANCH]);
  const published = git(['log', '--format=%H %T', 'FETCH_HEAD'])
    .split('\n')
    .map((line) => line.split(' '));
  const [tip, tipTree] = published[0];
  if (tipTree === tree) return { status: 'same', message: 'the wiki is up to date.' };

  if (!known.has(tipTree)) {
    const ours = published.findIndex(([, each]) => known.has(each));
    const edits = published.slice(0, ours === -1 ? 1 : ours).map(([commit]) => commit.slice(0, 7));
    return failed(
      `the wiki was edited directly (${edits.join(', ')}), so nothing was published. ` +
        'Copy the wiki into wiki/ in a commit of its own and merge that (ADR 0012, point 8).',
    );
  }

  const commit = git([
    ...BOT,
    'commit-tree',
    tree,
    '-p',
    tip,
    '-m',
    `Publish wiki/ from ${head.slice(0, 7)}`,
    '-m',
    `Source: ${head}`,
  ]);
  beforePush();
  try {
    git([...FROM_ENVIRONMENT, 'push', '--quiet', wiki, `${commit}:${BRANCH}`], {
      env: { ...env, WIKI_TOKEN: token },
    });
  } catch (error) {
    const reason = String(error.stderr).trim().replace(/\s+/g, ' ');
    return failed(`git refused the push, so the wiki is unchanged: ${reason}`);
  }
  return {
    status: 'published',
    message: `published ${head.slice(0, 7)} as ${commit.slice(0, 7)}.`,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [wiki] = process.argv.slice(2);
  if (!wiki) {
    console.error(
      'usage: WIKI_TOKEN=... node scripts/sync-wiki.mjs <address of the wiki repository>',
    );
    process.exit(2);
  }
  let result;
  try {
    result = syncWiki({ repo: '.', wiki, token: process.env.WIKI_TOKEN });
  } catch (error) {
    const reason = String(error.stderr || error.message)
      .trim()
      .replace(/\s+/g, ' ');
    result = { status: 'failed', message: `git failed, so nothing was published: ${reason}` };
  }
  const { status, message } = result;
  if (status === 'failed') {
    console.error(`::error::wiki: ${message}`);
    process.exit(1);
  }
  console.log(`${status === 'outdated' ? '::notice::' : ''}wiki: ${message}`);
}
