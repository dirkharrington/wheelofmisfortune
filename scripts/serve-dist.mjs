// Serves dist/ under /wheelofmisfortune/ (the GitHub Pages sub-path) for the e2e tests. No dependencies.
// Usage: node scripts/serve-dist.mjs [port, 0 for any free one] [directory instead of dist/]
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = '/wheelofmisfortune/';
const root = resolve(process.argv[3] ?? fileURLToPath(new URL('../dist/', import.meta.url))) + sep;
const port = Number(process.argv[2] ?? 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

function resolveFile(pathname) {
  let relative;
  try {
    relative = decodeURIComponent(pathname.slice(BASE.length)) || 'index.html';
  } catch {
    return null; // Not a path at all, such as a lone "%".
  }
  const full = normalize(join(root, relative));
  // Path traversal guard: the resolved file must stay inside dist/.
  if (!full.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
  try {
    return statSync(full).isFile() ? full : null;
  } catch {
    return null;
  }
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === BASE.slice(0, -1)) {
    res.writeHead(301, { Location: BASE });
    res.end();
    return;
  }
  if (!url.pathname.startsWith(BASE)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const file = resolveFile(url.pathname);
  if (file === null) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', function listening() {
  console.log(`Serving ${root} at http://localhost:${this.address().port}${BASE}`);
});
