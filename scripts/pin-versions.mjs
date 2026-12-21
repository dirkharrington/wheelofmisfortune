// Rewrites every dependency range in package.json as the exact version installed in package-lock.json (ADR 0001,
// "Versions"). Run once after the first successful `npm install`, then run `npm install` again so the lock file's
// root entry matches, and commit both files.
import { readFileSync, writeFileSync } from 'node:fs';

const pkgPath = new URL('../package.json', import.meta.url);
const lockPath = new URL('../package-lock.json', import.meta.url);
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));

let changed = 0;
for (const field of ['dependencies', 'devDependencies']) {
  for (const name of Object.keys(pkg[field] ?? {})) {
    const installed = lock.packages?.[`node_modules/${name}`]?.version;
    if (!installed) {
      console.error(`${name}: not in package-lock.json; run npm install first.`);
      process.exitCode = 1;
      continue;
    }
    if (pkg[field][name] !== installed) {
      console.log(`${name}: ${pkg[field][name]} -> ${installed}`);
      pkg[field][name] = installed;
      changed += 1;
    }
  }
}
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`${changed} range(s) pinned.`);
