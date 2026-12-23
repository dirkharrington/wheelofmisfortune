// Checks that the live site serves exactly the build that CI checked. Node built-ins only.
//   node scripts/check-live.mjs digest dist   prints `digests={"index.html":"<sha256>",...}` for $GITHUB_OUTPUT
//   DIGESTS='{...}' node scripts/check-live.mjs check https://example.test/app/
// It doesn't notice an extra file on the site or a wrong content type. Files whose name starts with a dot are left out,
// because the Pages upload leaves them out too.
// The functions are exported so tests/check-live.test.mjs can prove that each kind of difference is found.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** The SHA-256 of every file under the folder, by its path in the site. */
export function digestFolder(folder) {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter(
      (file) =>
        !relative(folder, file)
          .split(sep)
          .some((part) => part.startsWith('.')),
    )
    .sort();
  return Object.fromEntries(
    files.map((file) => [relative(folder, file).split(sep).join('/'), sha256(readFileSync(file))]),
  );
}

/** What is wrong with one address, or null when it serves the expected content. */
async function problemWith(url, expected, get) {
  try {
    const response = await get(url, { signal: AbortSignal.timeout(10_000) });
    if (response.status !== 200) return `HTTP ${response.status}`;
    const actual = sha256(Buffer.from(await response.arrayBuffer()));
    return actual === expected ? null : `different content (sha256 ${actual.slice(0, 12)})`;
  } catch (error) {
    return error.message;
  }
}

/**
 * Returns a list of differences between the site and the digests; empty when they match. Files that differ are tried
 * again for 11 minutes: GitHub Pages lets its cache keep a file for 10, whatever the query, if a deploy doesn't clear it.
 */
export async function checkLive(base, digests, { get = fetch, tries = 45, waitMs = 15_000 } = {}) {
  if (!digests['index.html']) return ['no digest for index.html, so there is nothing to compare'];
  let left = [['', digests['index.html']], ...Object.entries(digests)];
  let problems = [];
  for (let attempt = 1; attempt <= tries && left.length > 0; attempt++) {
    if (attempt > 1) await sleep(waitMs);
    const results = await Promise.all(
      left.map(async ([path, digest]) => {
        return [path, digest, await problemWith(new URL(path, base), digest, get)];
      }),
    );
    const failed = results.filter(([, , problem]) => problem !== null);
    problems = failed.map(([path, , problem]) => `${path || '(start page)'}: ${problem}`);
    left = failed.map(([path, digest]) => [path, digest]);
  }
  return problems;
}

async function main([command, target]) {
  if (command === 'digest' && target) {
    console.log(`digests=${JSON.stringify(digestFolder(target))}`);
    return;
  }
  if (command === 'check' && target) {
    const digests = JSON.parse(process.env.DIGESTS || '{}');
    const problems = await checkLive(target, digests);
    for (const problem of problems) console.error(`::error::live site: ${problem}`);
    if (problems.length > 0) process.exit(1);
    console.log(`check-live: ${target} serves all ${Object.keys(digests).length} files as built.`);
    return;
  }
  console.error('usage: node scripts/check-live.mjs digest <folder> | check <url>');
  process.exit(2);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main(process.argv.slice(2));
}
