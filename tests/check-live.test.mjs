// Proves that the live-site check passes on the same build and finds every kind of difference.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkLive, digestFolder } from '../scripts/check-live.mjs';

const BASE = 'https://example.test/app/';
const FILES = { 'index.html': '<p>new</p>', 'ngsw.json': '{}', 'icons/icon.svg': '<svg/>' };

function build(t) {
  const folder = mkdtempSync(join(tmpdir(), 'wom-live-'));
  t.after(() => rmSync(folder, { recursive: true }));
  mkdirSync(join(folder, 'icons'));
  for (const [path, text] of Object.entries(FILES)) writeFileSync(join(folder, path), text);
  writeFileSync(join(folder, '.nojekyll'), ''); // the Pages upload leaves it out, so the check must too
  return digestFolder(folder);
}

/** A site that serves these files, and index.html as its start page. */
const site = (files) => async (url) => {
  assert.ok(url.href.startsWith(BASE));
  const text = files[url.pathname.slice('/app/'.length) || 'index.html'];
  return text === undefined ? new Response('', { status: 404 }) : new Response(text);
};
const once = { tries: 1, waitMs: 0 };

test('check-live: passes when every file is served as built', async (t) => {
  const digests = build(t);
  assert.deepEqual(Object.keys(digests).sort(), Object.keys(FILES).sort());
  assert.deepEqual(await checkLive(BASE, digests, { ...once, get: site(FILES) }), []);
});

test('check-live: finds an old page, a missing file and a failed request', async (t) => {
  const digests = build(t);
  const old = { ...FILES, 'index.html': '<p>old</p>', 'icons/icon.svg': undefined };
  const problems = await checkLive(BASE, digests, { ...once, get: site(old) });
  assert.equal(problems.length, 3);
  assert.match(problems[0], /^\(start page\): different content/);
  assert.ok(problems.some((problem) => problem.startsWith('index.html: different content')));
  assert.ok(problems.includes('icons/icon.svg: HTTP 404'));

  const get = () => Promise.reject(new Error('no network'));
  const failed = await checkLive(BASE, digests, { ...once, get });
  assert.ok(failed.length === 4 && failed.every((problem) => problem.endsWith('no network')));
});

test('check-live: waits for a new version that arrives late', async (t) => {
  let requests = 0;
  const get = (url) => site(++requests <= 4 ? { ...FILES, 'ngsw.json': 'old' } : FILES)(url);
  assert.deepEqual(await checkLive(BASE, build(t), { tries: 2, waitMs: 0, get }), []);
  assert.equal(requests, 5, 'only the file that differed is asked for again');
});

test('check-live: fails when it was given nothing to compare', async () => {
  assert.equal((await checkLive(BASE, {}, { ...once, get: site(FILES) })).length, 1);
});
