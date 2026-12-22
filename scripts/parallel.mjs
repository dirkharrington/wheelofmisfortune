// Runs commands at the same time: node scripts/parallel.mjs "npm run lint" "npm run typecheck"
// Prints each command's output in one block when it ends, so logs don't mix. Every command runs to its end, and the
// exit code is 1 if any of them failed. Pass fixed commands only, never a PR title, branch name or other outside text:
// they run in a shell. Node built-ins only: CI also uses it before dependencies are verified.
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const commands = process.argv.slice(2);
if (commands.length === 0) {
  console.error('usage: node scripts/parallel.mjs "<command>" ["<command>" ...]');
  process.exit(2);
}

function run(command) {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    const chunks = [];
    // Callers pass fixed strings (see the top of the file).
    // nosemgrep: javascript.lang.security.audit.spawn-shell-true.spawn-shell-true
    const child = spawn(command, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.on('data', (chunk) => chunks.push(chunk));
    const finish = (ok, reason) => {
      const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
      console.log(`\n=== ${ok ? 'ok' : `FAILED (${reason})`} ${seconds}s: ${command}`);
      process.stdout.write(Buffer.concat(chunks));
      resolve(ok);
    };
    child.on('error', (error) => finish(false, error.message));
    child.on('close', (code, signal) => finish(code === 0, signal ?? `exit ${code}`));
  });
}

const results = await Promise.all(commands.map(run));
const failed = commands.filter((_, index) => !results[index]);
if (failed.length > 0) {
  console.error(`\n${failed.length} of ${commands.length} failed:\n${failed.join('\n')}`);
  process.exitCode = 1;
}
