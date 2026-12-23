// The lint rule that keeps browser globals in platform.ts (ADR 0008). Lint runs it; this fails if it is loosened.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const repo = fileURLToPath(new URL('..', import.meta.url));
const NAMES =
  'window document navigator location history localStorage sessionStorage globalThis self top parent crypto fetch matchMedia';

async function restricted(file) {
  const config = await new ESLint({ cwd: repo }).calculateConfigForFile(file);
  const [severity, ...names] = config.rules['no-restricted-globals'] ?? [0];
  return severity === 2 ? names.map(({ name }) => name) : [];
}

test('browser globals are refused everywhere in the app but platform.ts', async () => {
  for (const file of [
    'src/main.ts',
    'src/app/app.ts',
    'src/app/platform/service-worker-script.ts',
  ]) {
    assert.deepEqual(await restricted(file), NAMES.split(' '), file);
  }
  assert.deepEqual(await restricted('src/app/platform/platform.ts'), []);
});
