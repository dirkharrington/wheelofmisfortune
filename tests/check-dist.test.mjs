// Proves each rule of the build-output gate fires on a seeded bad input and passes a good one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BASE_HREF,
  REQUIRED_FILES,
  checkFiles,
  checkIndexHtml,
  readPolicy,
} from '../scripts/check-dist.mjs';

const POLICY = "default-src 'none'; script-src 'self'";

function page({ head = '', body = '', csp = POLICY, first = true } = {}) {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${csp}">`;
  return [
    '<!doctype html><html><head>',
    first ? cspMeta : '<meta charset="utf-8">',
    first ? '<meta charset="utf-8">' : cspMeta,
    '<meta name="referrer" content="no-referrer">',
    `<base href="${BASE_HREF}">`,
    '<link rel="stylesheet" href="styles-ABC.css">',
    head,
    '</head><body><wom-root></wom-root>',
    '<script src="main-ABC.js" type="module" integrity="sha384-x" crossorigin="anonymous"></script>',
    body,
    '</body></html>',
  ].join('\n');
}

test('readPolicy takes the one fenced text block', () => {
  assert.equal(readPolicy('intro\n```text\nabc\n```\nmore'), 'abc');
  assert.throws(() => readPolicy('no block'));
  assert.throws(() => readPolicy('```text\na\n```\n```text\nb\n```'));
});

test('a good page passes', () => {
  assert.deepEqual(checkIndexHtml(page(), POLICY), []);
});

test('each rule fires on its own seeded fault', () => {
  const cases = [
    [page({ csp: 'default-src *' }), 'CSP meta content differs from docs/security/csp.md'],
    [page({ first: false }), 'CSP meta is not the first element in <head>'],
    [page().replace(/<meta http-equiv[^>]*>/, ''), 'no CSP meta element'],
    [
      page().replace('<meta name="referrer" content="no-referrer">', ''),
      'no referrer meta (no-referrer)',
    ],
    [page().replace(BASE_HREF, '/'), `<base href> is not ${BASE_HREF}`],
    [page({ head: '<style>body{}</style>' }), 'inline <style> element'],
    [page({ body: '<div style="color:red"></div>' }), 'inline style attribute'],
    [page({ body: '<img src="x.svg" onerror="alert(1)">' }), 'inline event handler attribute'],
    [page({ body: '<script>alert(1)</script>' }), 'inline <script>'],
    [
      page({ head: '<link rel="preconnect" href="https://cdn.example">' }),
      'external URL https://cdn.example',
    ],
    [
      page({ head: '<script src="//cdn.example/a.js"></script>' }),
      'external URL //cdn.example/a.js',
    ],
  ];
  for (const [html, expected] of cases) {
    assert.deepEqual(checkIndexHtml(html, POLICY), [expected], expected);
  }
});

test('a page without <head> fails', () => {
  assert.deepEqual(checkIndexHtml('<html><body></body></html>', POLICY), ['no <head> element']);
});

test('the file set must hold the required files and no source maps', () => {
  assert.deepEqual(checkFiles([...REQUIRED_FILES, 'main-ABC.js']), []);
  assert.deepEqual(
    checkFiles(['index.html']),
    REQUIRED_FILES.slice(1).map((f) => `missing ${f}`),
  );
  assert.deepEqual(checkFiles([...REQUIRED_FILES, 'main-ABC.js.map']), [
    'source map shipped: main-ABC.js.map',
  ]);
});
