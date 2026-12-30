// Proves on local repositories that the wiki is published as it is in wiki/, and that nobody's edit is overwritten.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { syncWiki } from '../scripts/sync-wiki.mjs';

const SCRIPT = resolve('scripts/sync-wiki.mjs');
// The person's own git settings, such as signing or hooks, stay out of it.
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_NOSYSTEM = '1';
for (const who of ['AUTHOR', 'COMMITTER']) {
  process.env[`GIT_${who}_NAME`] = 'Test';
  process.env[`GIT_${who}_EMAIL`] = 'test@example.test';
}

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();

function write(folder, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    if (text === null) rmSync(join(folder, path));
    else writeFileSync(join(folder, path), text);
  }
}

/** Commits files in a clone and pushes them to its remote. */
const commitIn =
  (folder, branch) =>
  (files, message = 'change') => {
    write(folder, files);
    git(folder, 'add', '-A');
    git(folder, 'commit', '-q', '-m', message);
    git(folder, 'push', '-q', 'origin', `HEAD:${branch}`);
  };

/**
 * A wiki, and a repository whose main holds the same pages in wiki/, both with a remote of their own. Made once, as it
 * takes a dozen git commands, and copied for each test. The remotes are relative, so a copy never reaches the original.
 */
const original = mkdtempSync(join(tmpdir(), 'wom-wiki-'));
after(() => rmSync(original, { recursive: true }));
for (const [remote, clone, branch] of [
  ['wiki.git', 'editor', 'master'],
  ['origin.git', 'repo', 'main'],
]) {
  git(original, 'init', '-q', '--bare', '-b', branch, remote);
  git(original, 'clone', '-q', remote, clone);
  git(join(original, clone), 'remote', 'set-url', 'origin', `../${remote}`);
}
const pages = { 'Home.md': 'home\n', 'Old.md': 'old\n', 'images/a.png': 'image\n' };
commitIn(join(original, 'editor'), 'master')(pages);
const importInto = commitIn(join(original, 'repo'), 'main');
importInto({ 'README.md': 'before the import\n' });
importInto(Object.fromEntries(Object.entries(pages).map(([path, text]) => [`wiki/${path}`, text])));

/** A copy of those repositories for one test. */
function setUp(t) {
  const root = mkdtempSync(join(tmpdir(), 'wom-wiki-'));
  t.after(() => rmSync(root, { recursive: true }));
  cpSync(original, root, { recursive: true });
  const at = (name) => join(root, name);
  const editWiki = commitIn(at('editor'), 'master');
  const editMain = commitIn(at('repo'), 'main');

  const wiki = at('wiki.git');
  return {
    repo: at('repo'),
    wiki,
    editMain,
    editWiki: (files, message) => {
      git(at('editor'), 'pull', '-q', 'origin', 'master');
      editWiki(files, message);
    },
    sync: (options) => syncWiki({ repo: at('repo'), wiki, ...options }),
    tip: () => git(wiki, 'rev-parse', 'master'),
    files: () => git(wiki, 'ls-tree', '-r', '--name-only', 'master').split('\n'),
    page: (path) => git(wiki, 'show', `master:${path}`),
  };
}

test('sync-wiki: does nothing when nothing changed, right after the import too', (t) => {
  const { sync, tip } = setUp(t);
  const before = tip();
  assert.equal(sync().status, 'same');
  assert.equal(tip(), before);
});

test('sync-wiki: publishes changed, new and deleted pages in one commit on top of the old ones', (t) => {
  const { repo, wiki, editMain, sync, tip, files, page } = setUp(t);
  const before = tip();
  editMain({ 'wiki/Home.md': 'new home\n', 'wiki/New.md': 'new\n', 'wiki/Old.md': null });
  assert.equal(sync().status, 'published');
  assert.deepEqual(files(), ['Home.md', 'New.md', 'images/a.png']);
  assert.equal(page('Home.md'), 'new home');
  assert.equal(git(wiki, 'rev-parse', 'master^'), before);
  const [author, committer, source] = git(
    wiki,
    'log',
    '-1',
    '--format=%an%n%cn%n%(trailers:key=Source,valueonly)',
    'master',
  ).split('\n');
  // The variables above win over the script's own name, which only the next test can see.
  assert.deepEqual([author, committer], ['Test', 'Test']);
  assert.equal(source, git(repo, 'rev-parse', 'HEAD'));
  assert.equal(sync().status, 'same');
});

test('sync-wiki: commits as the GitHub Actions bot, and publishes several merges at once', (t) => {
  const { wiki, repo, editMain } = setUp(t);
  editMain({ 'wiki/Home.md': 'one\n' });
  editMain({ 'wiki/Home.md': 'two\n' });
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^GIT_(AUTHOR|COMMITTER)_/.test(name)),
  );
  const { status, stdout } = spawnSync(process.execPath, [SCRIPT, wiki], {
    cwd: repo,
    env,
    encoding: 'utf8',
  });
  assert.equal(status, 0);
  assert.match(stdout, /^wiki: published /);
  assert.equal(
    git(wiki, 'log', '-1', '--format=%an, %cn', 'master'),
    'github-actions[bot], github-actions[bot]',
  );
});

test('sync-wiki: refuses when the wiki was edited directly, and names the commits but not their text', (t) => {
  const { wiki, repo, editMain, editWiki, sync, tip } = setUp(t);
  editMain({ 'wiki/Home.md': 'published\n' });
  sync();
  editWiki({ 'Home.md': 'by hand\n' }, '::warning::planted');
  const first = tip().slice(0, 7);
  editWiki({ 'Old.md': 'by hand\n' });
  const second = tip();
  editMain({ 'wiki/New.md': 'new\n' });

  const { status, message } = sync();
  assert.equal(status, 'failed');
  assert.ok(message.includes(`(${second.slice(0, 7)}, ${first})`), message);
  assert.equal(tip(), second);

  const run = spawnSync(process.execPath, [SCRIPT, wiki], { cwd: repo, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^::error::wiki: the wiki was edited directly/);
  assert.ok(!(run.stdout + run.stderr).includes('planted'));
});

test('sync-wiki: refuses an edit made before anything was published', (t) => {
  const { editWiki, editMain, sync, tip } = setUp(t);
  editMain({ 'wiki/New.md': 'new\n' });
  editWiki({ 'Home.md': 'by hand\n' });
  const before = tip();
  assert.equal(sync().status, 'failed');
  assert.equal(tip(), before);
});

test('sync-wiki: publishes again once a direct edit was brought in, with another change after it', (t) => {
  const { editMain, editWiki, sync, page } = setUp(t);
  editWiki({ 'Home.md': 'by hand\n' });
  editMain({ 'wiki/Home.md': 'by hand\n' }, 'bring in the edit');
  assert.equal(sync().status, 'same');
  editMain({ 'wiki/Old.md': 'newer\n' });
  assert.equal(sync().status, 'published');
  assert.equal(page('Home.md'), 'by hand');
  assert.equal(page('Old.md'), 'newer');
});

test('sync-wiki: keeps an edit that arrives between the check and the push', (t) => {
  const { editMain, editWiki, sync, page } = setUp(t);
  editMain({ 'wiki/New.md': 'new\n' });
  const { status, message } = sync({ beforePush: () => editWiki({ 'Home.md': 'just now\n' }) });
  assert.equal(status, 'failed');
  assert.match(message, /git refused the push/);
  assert.equal(page('Home.md'), 'just now');
});

test('sync-wiki: leaves it to the newer run when main has moved on', (t) => {
  const { repo, editMain, sync, tip } = setUp(t);
  const before = tip();
  editMain({ 'wiki/Home.md': 'one\n' });
  editMain({ 'wiki/Home.md': 'two\n' });
  git(repo, 'checkout', '-q', 'HEAD^');
  assert.equal(sync().status, 'outdated');
  assert.equal(tip(), before);
});

test('sync-wiki: is not misled by a branch whose name ends in refs/heads/main', (t) => {
  const { repo, editMain, sync } = setUp(t);
  git(repo, 'push', '-q', 'origin', 'HEAD^:refs/heads/a/refs/heads/main');
  editMain({ 'wiki/Home.md': 'new\n' });
  assert.equal(sync().status, 'published');
});

test('sync-wiki: says so when there is no branch main', (t) => {
  const { repo, editMain, sync, tip } = setUp(t);
  const before = tip();
  editMain({ 'wiki/Home.md': 'new\n' });
  git(repo, 'push', '-q', 'origin', 'HEAD:refs/heads/a/refs/heads/main');
  git(join(dirname(repo), 'origin.git'), 'update-ref', '-d', 'refs/heads/main');
  const { status, message } = sync();
  assert.equal(status, 'failed');
  assert.match(message, /no branch main/);
  assert.equal(tip(), before);
});

test('sync-wiki: never empties the wiki, and needs the full history', (t) => {
  const { repo, wiki, editMain, sync, tip } = setUp(t);
  const before = tip();
  const shallow = join(dirname(repo), 'shallow');
  git(repo, 'clone', '-q', '--depth', '1', `file://${join(dirname(repo), 'origin.git')}`, shallow);
  assert.match(syncWiki({ repo: shallow, wiki }).message, /no full history/);

  editMain({ 'wiki/Home.md': null, 'wiki/Old.md': null, 'wiki/images/a.png': null });
  assert.match(sync().message, /no folder wiki/);
  rmSync(join(repo, 'wiki'), { recursive: true, force: true });
  editMain({ wiki: 'a file\n' });
  assert.match(sync().message, /no folder wiki/);
  assert.equal(tip(), before);
});

/** Serves on a free port of this machine until the test ends, and returns the address. */
async function serve(t, handler) {
  const server = createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

/** Git's own web server for the repositories in a folder. Like GitHub, it asks for a password to push, not to read. */
function gitServer(folder, passwords) {
  return (request, response) => {
    const { pathname, searchParams, search } = new URL(request.url, 'http://localhost');
    const { authorization = '' } = request.headers;
    const pushing = `${pathname} ${searchParams.get('service')}`.includes('git-receive-pack');
    passwords.push([
      pushing,
      Buffer.from(authorization.replace('Basic ', ''), 'base64').toString(),
    ]);
    if (pushing && !authorization) {
      response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="test"' }).end();
      return;
    }
    const backend = spawn('git', ['http-backend'], {
      env: {
        ...process.env,
        GIT_PROJECT_ROOT: folder,
        GIT_HTTP_EXPORT_ALL: '1',
        PATH_INFO: pathname,
        QUERY_STRING: search.slice(1),
        REQUEST_METHOD: request.method,
        CONTENT_TYPE: request.headers['content-type'] ?? '',
        HTTP_CONTENT_ENCODING: request.headers['content-encoding'] ?? '',
        ...(pushing && { REMOTE_USER: 'test' }),
      },
    });
    request.pipe(backend.stdin);
    const chunks = [];
    backend.stdout.on('data', (chunk) => chunks.push(chunk));
    backend.on('close', () => {
      const output = Buffer.concat(chunks);
      const end = output.indexOf('\r\n\r\n');
      const headers = output
        .subarray(0, end)
        .toString()
        .split('\r\n')
        .map((line) => line.split(': '));
      const { Status: status = '200', ...rest } = Object.fromEntries(headers);
      response.writeHead(parseInt(status, 10), rest).end(output.subarray(end + 4));
    });
  };
}

/**
 * Runs the script as CI does, and records each git command it starts and whether that one was given the token. This
 * machine's git is set to keep every password in a file, and `kept` says whether it got one.
 */
async function runWithToken(repo, address) {
  const bin = mkdtempSync(join(dirname(repo), 'bin-'));
  const log = join(bin, 'log');
  const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  writeFileSync(
    join(bin, 'git'),
    `#!/bin/sh\necho "\${WIKI_TOKEN:+token} $*" >>"${log}"\nexec "${real}" "$@"\n`,
  );
  chmodSync(join(bin, 'git'), 0o755);
  const passwords = join(bin, 'passwords');
  const config = join(bin, 'config');
  git(repo, 'config', '--file', config, 'credential.helper', `store --file='${passwords}'`);
  const child = spawn(process.execPath, [SCRIPT, address], {
    cwd: repo,
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      WIKI_TOKEN: 'secret-token',
      GIT_CONFIG_GLOBAL: config,
      NO_PROXY: '*',
      no_proxy: '*',
    },
  });
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));
  const [status] = await once(child, 'close');
  const commands = readFileSync(log, 'utf8').trim().split('\n');
  return { status, output, commands, kept: existsSync(passwords) };
}

test('sync-wiki: only the push gets the token, and nothing shows or keeps it', async (t) => {
  const { repo, wiki, editMain, page } = setUp(t);
  const passwords = [];
  const address = await serve(t, gitServer(dirname(wiki), passwords));
  editMain({ 'wiki/Home.md': 'over the web\n' });
  const { status, output, commands, kept } = await runWithToken(repo, `${address}/wiki.git`);
  assert.equal(status, 0, output);
  assert.equal(page('Home.md'), 'over the web');

  const withToken = commands.filter((command) => command.startsWith('token '));
  assert.equal(withToken.length, 1);
  assert.match(withToken[0], / push --quiet /);
  assert.equal(kept, false, 'git kept the token in a file');
  assert.ok(!(output + commands.join('\n')).includes('secret-token'));
  assert.ok(passwords.some(([pushing, sent]) => pushing && sent === 'x-access-token:secret-token'));
  assert.ok(
    passwords.every(([pushing, sent]) => pushing || sent === ''),
    'reading sent the token',
  );
});

test('sync-wiki: a redirect does not take the token to another site', async (t) => {
  const { repo, wiki, editMain, tip } = setUp(t);
  const before = tip();
  const seen = [];
  const other = await serve(t, (request, response) => {
    seen.push(request.url);
    response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="other"' }).end();
  });
  const reading = gitServer(dirname(wiki), []);
  const address = await serve(t, (request, response) => {
    if (!request.url.includes('git-receive-pack')) reading(request, response);
    else response.writeHead(302, { Location: other + request.url }).end();
  });
  editMain({ 'wiki/Home.md': 'new\n' });
  const { status, output } = await runWithToken(repo, `${address}/wiki.git`);
  assert.equal(status, 1);
  assert.match(output, /git refused the push/);
  assert.deepEqual(seen, []);
  assert.equal(tip(), before);
});

test('sync-wiki: reports a wiki that is not there in one line', (t) => {
  const { repo, wiki } = setUp(t);
  const run = spawnSync(process.execPath, [SCRIPT, `${wiki}.gone`], {
    cwd: repo,
    encoding: 'utf8',
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^::error::wiki: git failed, so nothing was published: [^\n]+\n$/);
});

test('sync-wiki: fails without an address', () => {
  assert.equal(spawnSync(process.execPath, [SCRIPT]).status, 2);
});
