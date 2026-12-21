// Build-output gate (ADR 0002, docs/security/csp.md). Checks the built site, not the source.
// Usage: node scripts/check-dist.mjs [distDir]   (default: dist)
// The checks are exported so tests/check-dist.test.mjs can prove each rule fires on a seeded bad input.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE_HREF = '/wheelofmisfortune/';
export const REQUIRED_FILES = [
  'index.html',
  'manifest.webmanifest',
  'ngsw-worker.js',
  'ngsw.json',
  'favicon.svg',
];

/** The policy from the one fenced block in docs/security/csp.md. */
export function readPolicy(markdown) {
  const blocks = [...markdown.matchAll(/```text\n([\s\S]*?)\n```/g)];
  if (blocks.length !== 1)
    throw new Error(`csp.md must have exactly one fenced text block, found ${blocks.length}`);
  return blocks[0][1].trim();
}

/** Returns a list of problems with a built index.html; empty when it passes. */
export function checkIndexHtml(html, policy) {
  const errors = [];
  const head = /<head[^>]*>\s*([\s\S]*?)<\/head>/i.exec(html);
  if (!head) {
    return ['no <head> element'];
  }
  const first = /^<meta\b[^>]*>/i.exec(head[1]);
  const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*\/?>/i.exec(html);
  if (!csp) {
    errors.push('no CSP meta element');
  } else {
    if (csp[1] !== policy) errors.push('CSP meta content differs from docs/security/csp.md');
    if (!first || !/http-equiv="Content-Security-Policy"/i.test(first[0])) {
      errors.push('CSP meta is not the first element in <head>');
    }
  }
  if (!/<meta\s+name="referrer"\s+content="no-referrer"\s*\/?>/i.test(html)) {
    errors.push('no referrer meta (no-referrer)');
  }
  const base = /<base\s+href="([^"]*)"\s*\/?>/i.exec(html);
  if (!base || base[1] !== BASE_HREF) errors.push(`<base href> is not ${BASE_HREF}`);
  if (/<style\b/i.test(html)) errors.push('inline <style> element');
  if (/\sstyle\s*=/i.test(html)) errors.push('inline style attribute');
  if (/\son[a-z]+\s*=/i.test(html)) errors.push('inline event handler attribute');
  for (const script of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\ssrc="/i.test(script[1]) || script[2].trim() !== '') errors.push('inline <script>');
  }
  for (const url of html.matchAll(/\s(?:src|href)="([^"]*)"/gi)) {
    if (/^(?:[a-z]+:)?\/\//i.test(url[1])) errors.push(`external URL ${url[1]}`);
  }
  return errors;
}

/** Returns a list of problems with the dist file set; empty when it passes. */
export function checkFiles(files) {
  const errors = [];
  for (const required of REQUIRED_FILES) {
    if (!files.includes(required)) errors.push(`missing ${required}`);
  }
  for (const file of files) {
    if (file.endsWith('.map')) errors.push(`source map shipped: ${file}`);
  }
  return errors;
}

function listFiles(dir, root = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory()
      ? listFiles(full, root)
      : [relative(root, full).split('\\').join('/')];
  });
}

function main() {
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const dist = join(repo, process.argv[2] ?? 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error(`${dist}/index.html not found; run npm run build first.`);
    process.exit(1);
  }
  const policy = readPolicy(readFileSync(join(repo, 'docs/security/csp.md'), 'utf8'));
  const errors = [
    ...checkIndexHtml(readFileSync(join(dist, 'index.html'), 'utf8'), policy),
    ...checkFiles(listFiles(dist)),
  ];
  for (const error of errors) console.error(`check-dist: ${error}`);
  if (errors.length > 0) process.exit(1);
  console.log(
    'check-dist: dist/ passes (CSP, referrer, base, no inline code or styles, no source maps).',
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
