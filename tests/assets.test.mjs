// Every bundled image, sound or font is CC0 or public domain and listed in ASSETS.md (CLAUDE.md rules).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const MEDIA = /\.(svg|png|jpe?g|webp|avif|gif|ico|mp3|ogg|wav|flac|m4a|woff2?|ttf|otf)$/i;
const LICENCES = new Set(['CC0-1.0', 'Public domain']);

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [relative(repo, full).split('\\').join('/')];
  });
}

/** Rows of the table in ASSETS.md as { file, licence }. */
function assetRows() {
  const text = readFileSync(join(repo, 'ASSETS.md'), 'utf8');
  return text
    .split('\n')
    .filter(
      (line) => line.startsWith('| ') && !line.startsWith('| File') && !line.startsWith('|---'),
    )
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .map((cells) => ({ file: cells[1], licence: cells[5] }));
}

test('every media file under public/ and src/ has a row in ASSETS.md', () => {
  const listed = new Set(assetRows().map((row) => row.file));
  const media = [...walk(join(repo, 'public')), ...walk(join(repo, 'src'))].filter((f) =>
    MEDIA.test(f),
  );
  assert.ok(media.length > 0, 'expected at least the favicon');
  for (const file of media) assert.ok(listed.has(file), `${file} has no row in ASSETS.md`);
});

test('every row names an existing file and an allowed licence', () => {
  for (const row of assetRows()) {
    assert.ok(
      existsSync(join(repo, row.file)),
      `ASSETS.md lists ${row.file}, which does not exist`,
    );
    assert.ok(
      LICENCES.has(row.licence),
      `${row.file}: licence ${row.licence} is not CC0-1.0 or Public domain`,
    );
  }
});
