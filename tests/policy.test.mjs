// Repo rules that lint can't see (CLAUDE.md, ADR 0002).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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

/** WCAG 2.2 relative luminance of a #rrggbb colour. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('slice labels meet WCAG AA contrast on every slice colour (axe cannot see the SVG fill)', () => {
  const css = read(join(repo, 'src/styles.css'));
  const token = (name) => {
    const values = [...css.matchAll(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})\\b`, 'gi'))].map(
      (m) => m[1],
    );
    assert.equal(values.length, 1, `--${name} should be defined once, as #rrggbb`);
    return values[0];
  };
  const text = luminance(token('wom-slice-text'));
  for (let i = 0; i < 8; i++) {
    const fill = luminance(token(`wom-slice-${i}`));
    const ratio = (Math.max(text, fill) + 0.05) / (Math.min(text, fill) + 0.05);
    assert.ok(ratio >= 4.5, `--wom-slice-${i} gives the labels ${ratio.toFixed(2)}:1, below 4.5:1`);
  }
});

test('every screen size in CI has both its Playwright projects, and nothing else is left out', () => {
  // CI runs `--project="<size>*"`. Playwright fails when that matches nothing, but not when it matches too little.
  const config = read(join(repo, 'playwright.config.ts'));
  const names = [...config.matchAll(/\bname:\s*'([^']+)'/g)].map((m) => m[1]);
  const ci = read(join(repo, '.github/workflows/ci.yml'));
  const sizes = /\bproject:\s*\[([^\]]+)\]/
    .exec(ci)?.[1]
    .split(',')
    .map((size) => size.trim());
  assert.ok(sizes, 'ci.yml has no project matrix');
  assert.match(ci, /--project="\$PW_PROJECT\*"/);
  assert.deepEqual(names.sort(), sizes.flatMap((size) => [size, `${size}-animation`]).sort());
});

/** Lines with a character that changes the direction of text, so code can read differently from what runs. */
function hiddenDirection(text) {
  return text.split('\n').flatMap((line, index) => {
    const found = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u.exec(line);
    if (!found) return [];
    const code = found[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
    return [`${index + 1}: U+${code}`];
  });
}

test('no file hides text-direction characters (Trojan Source, CVE-2021-42574)', () => {
  // Written as escapes, so this file passes its own check.
  for (const char of '\u061C\u200E\u200F\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068\u2069') {
    assert.equal(hiddenDirection(`safe\nif (a) { ${char}\n`).length, 1);
  }
  assert.deepEqual(hiddenDirection('caf\u00E9 \u05D0 \u0627 \u{1F3B2}\n'), []);

  const files = execFileSync('git', ['ls-files', '-z'], { cwd: repo, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file !== '');
  assert.ok(files.includes('tests/policy.test.mjs'), 'git listed no files');
  for (const file of files) {
    assert.deepEqual(hiddenDirection(file), [], `the name of ${JSON.stringify(file)}`);
    // Every tracked file, whatever its type: a picture that happens to match would show up here and need a decision.
    let text;
    try {
      text = read(join(repo, file));
    } catch (error) {
      if (error.code === 'ENOENT') continue; // deleted, not committed yet
      throw error;
    }
    assert.deepEqual(
      hiddenDirection(text),
      [],
      `${file} has hidden text-direction characters; write them as \\u escapes`,
    );
  }
});
