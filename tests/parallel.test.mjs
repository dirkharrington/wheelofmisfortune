import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const run = (...commands) =>
  spawnSync(process.execPath, ['scripts/parallel.mjs', ...commands], { encoding: 'utf8' });

test('parallel: passes when every command passes', () => {
  const { status, stdout } = run('echo one', 'echo two');
  assert.equal(status, 0);
  assert.match(stdout, /one/);
  assert.match(stdout, /two/);
});

test('parallel: fails when any command fails, and still runs the others to the end', () => {
  const { status, stdout, stderr } = run('exit 3', 'sleep 0.2 && echo finished');
  assert.equal(status, 1);
  assert.match(stdout, /FAILED \(exit 3\)/);
  assert.match(stdout, /finished/);
  assert.match(stderr, /1 of 2 failed/);
});

test('parallel: fails on a command that does not exist or is killed', () => {
  assert.equal(run('no-such-command-here').status, 1);
  assert.equal(run('kill -9 $$').status, 1);
});

test('parallel: fails without commands', () => {
  assert.equal(run().status, 2);
});
