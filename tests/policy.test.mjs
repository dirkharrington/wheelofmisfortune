// Repo rules that lint can't see (CLAUDE.md, ADR 0002).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readPolicy } from '../scripts/check-dist.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const appFiles = walk(join(repo, 'src/app')).filter((f) => /\.(ts|html)$/.test(f));
const read = (file) => readFileSync(file, 'utf8');
const rel = (file) => relative(repo, file);

test('components declare no inline styles (the CSP has no unsafe-inline)', () => {
  for (const file of appFiles.filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))) {
    assert.doesNotMatch(
      read(file),
      /\b(styles|styleUrls?)\s*:/,
      `${rel(file)} declares component styles`,
    );
  }
  for (const file of appFiles.filter((f) => f.endsWith('.html'))) {
    assert.doesNotMatch(read(file), /\sstyle\s*=/, `${rel(file)} has a style attribute`);
  }
});

test('no colour literals outside the theme tokens', () => {
  for (const file of appFiles.filter((f) => !f.endsWith('.spec.ts'))) {
    assert.doesNotMatch(
      read(file),
      COLOR_LITERAL,
      `${rel(file)} has a colour literal; use a token`,
    );
  }
  const css = read(join(repo, 'src/styles.css'));
  css.split('\n').forEach((line, index) => {
    if (COLOR_LITERAL.test(line)) {
      assert.match(
        line,
        /^\s*--wom-[a-z0-9-]+\s*:/,
        `styles.css:${index + 1} has a colour outside a token`,
      );
    }
  });
});

test('every token used in styles.css is defined there', () => {
  const css = read(join(repo, 'src/styles.css'));
  const defined = new Set([...css.matchAll(/(--wom-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  for (const [, name] of css.matchAll(/var\((--wom-[a-z0-9-]+)\)/g)) {
    assert.ok(defined.has(name), `${name} is used but not defined`);
  }
});

test('the production index carries exactly the documented CSP, first in <head>', () => {
  const policy = readPolicy(read(join(repo, 'docs/security/csp.md')));
  const html = read(join(repo, 'src/index.prod.html'));
  const head = /<head>\s*(<meta[^>]*>)/.exec(html);
  assert.ok(head, 'index.prod.html has no meta element first in <head>');
  assert.equal(
    /content="([^"]*)"/.exec(head[1])?.[1],
    policy,
    'index.prod.html CSP differs from docs/security/csp.md',
  );
});

test('the dev and production index files differ only by the CSP line', () => {
  const dev = read(join(repo, 'src/index.html'))
    .split('\n')
    .filter((line) => !line.includes('<!--'));
  const prod = read(join(repo, 'src/index.prod.html'))
    .split('\n')
    .filter((line) => !line.includes('Content-Security-Policy'));
  assert.deepEqual(dev, prod);
});

test('nothing bypasses Angular sanitisation or writes HTML', () => {
  for (const file of appFiles) {
    assert.doesNotMatch(
      read(file),
      /bypassSecurityTrust|innerHTML|outerHTML|insertAdjacentHTML/,
      rel(file),
    );
  }
});
