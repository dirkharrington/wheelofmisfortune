// The rules for the folder wiki/, which is published as the wiki on GitHub (ADR 0012).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const tracked = execFileSync('git', ['ls-files', '-z', '--stage', 'wiki'], {
  cwd: repo,
  encoding: 'utf8',
})
  .split('\0')
  .filter((line) => line !== '')
  .map((line) => ({ mode: line.slice(0, 6), file: line.slice(line.indexOf('\t') + 1) }));
const pages = tracked.map(({ file }) => file).filter((file) => file.endsWith('.md'));
const REPOSITORY =
  /^https:\/\/github\.com\/dirkharrington\/wheelofmisfortune\/(?:blob|tree)\/main\/([^#?]+)/;

/** What the links and images on a page point at, without titles. */
const targets = (text) => [...text.matchAll(/\]\(\s*<?([^\s)>]+)/g)].map(([, target]) => target);

/** The file in this repository that a link needs, or null if it leads elsewhere. */
function neededFile(target) {
  const [, inRepository] = target.match(REPOSITORY) ?? [];
  if (inRepository) return decodeURIComponent(inRepository);
  if (/^(?:[a-z][a-z+.-]*:|#)/i.test(target)) return null;
  const path = target.replace(/#.*/, '');
  return `wiki/${/\.(?:png|drawio)$/.test(path) ? path : `${path}.md`}`;
}

test('wiki: a link leads to the file it needs', () => {
  assert.deepEqual(targets('[a](Home) ![b](images/b.png "title") [c](<Home#x>)'), [
    'Home',
    'images/b.png',
    'Home#x',
  ]);
  assert.equal(neededFile('Home#top'), 'wiki/Home.md');
  assert.equal(neededFile('images/b.png'), 'wiki/images/b.png');
  assert.equal(
    neededFile('https://github.com/dirkharrington/wheelofmisfortune/blob/main/README.md#x'),
    'README.md',
  );
  assert.equal(neededFile('https://example.test/'), null);
  assert.equal(neededFile('#here'), null);
});

test('wiki: holds only ordinary pages, images and diagrams', () => {
  assert.ok(pages.includes('wiki/Home.md'));
  for (const { mode, file } of tracked) {
    assert.equal(mode, '100644', `${file} must be an ordinary file, not a link or a program`);
    assert.match(
      file,
      /^wiki\/(?:[A-Za-z_-]+\.md|(?:diagrams|images)\/[a-z0-9-]+\.(?:png|drawio))$/,
    );
  }
});

test('wiki: every link leads somewhere', () => {
  for (const page of pages) {
    for (const target of targets(readFileSync(join(repo, page), 'utf8'))) {
      const file = neededFile(target);
      assert.ok(file === null || existsSync(join(repo, file)), `${page} links to ${target}`);
    }
  }
});

test('wiki: every page is in the sidebar', () => {
  const linked = new Set(
    targets(readFileSync(join(repo, 'wiki/_Sidebar.md'), 'utf8')).map(neededFile),
  );
  for (const page of pages.filter((file) => !file.startsWith('wiki/_'))) {
    assert.ok(linked.has(page), `${page} is not in wiki/_Sidebar.md`);
  }
});
