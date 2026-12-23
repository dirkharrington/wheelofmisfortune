// The shortcuts help and README's table say the same.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EN } from '../src/app/i18n/en.ts';

test('README lists the shortcuts the help lists, in the same order', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const section = /\n## Keyboard\n([\s\S]*?)\n## /.exec(readme)?.[1] ?? '';
  const rows = [...section.matchAll(/^\| <kbd>(.+?)<\/kbd>(?: \((.+?)\))? +\| (.+?) +\|$/gm)].map(
    ([, key, where = '', action]) => ({ key, where, action }),
  );
  assert.deepEqual(rows, Object.values(EN.help.shortcuts));
});
