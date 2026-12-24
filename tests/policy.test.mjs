// Repo rules that lint can't see (CLAUDE.md, ADR 0002).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readPolicy } from '../scripts/check-dist.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const appFiles = walk(join(repo, 'src/app')).filter((f) => /\.(ts|html)$/.test(f));
const read = (file) => readFileSync(file, 'utf8');
const rel = (file) => relative(repo, file);

test('components declare no inline styles (the CSP has no unsafe-inline)', () => {
  for (const file of appFiles.filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))) {
    assert.doesNotMatch(
      read(file),
      /\b(styles|styleUrls?)\s*:/,
      `${rel(file)} declares component styles`,
    );
  }
  for (const file of appFiles.filter((f) => f.endsWith('.html'))) {
    assert.doesNotMatch(read(file), /\sstyle\s*=/, `${rel(file)} has a style attribute`);
  }
});

test('no colour literals outside the theme tokens', () => {
  for (const file of appFiles.filter((f) => !f.endsWith('.spec.ts'))) {
    assert.doesNotMatch(
      read(file),
      COLOR_LITERAL,
      `${rel(file)} has a colour literal; use a token`,
    );
  }
  const css = read(join(repo, 'src/styles.css'));
  css.split('\n').forEach((line, index) => {
    if (COLOR_LITERAL.test(line)) {
      assert.match(
        line,
        /^\s*--wom-[a-z0-9-]+\s*:/,
        `styles.css:${index + 1} has a colour outside a token`,
      );
    }
  });
});

test('every token used in styles.css is defined there', () => {
  const css = read(join(repo, 'src/styles.css'));
  const defined = new Set([...css.matchAll(/(--wom-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  for (const [, name] of css.matchAll(/var\((--wom-[a-z0-9-]+)\)/g)) {
    assert.ok(defined.has(name), `${name} is used but not defined`);
  }
});

test('the production index carries exactly the documented CSP, first in <head>', () => {
  const policy = readPolicy(read(join(repo, 'docs/security/csp.md')));
  const html = read(join(repo, 'src/index.prod.html'));
  const head = /<head>\s*(<meta[^>]*>)/.exec(html);
  assert.ok(head, 'index.prod.html has no meta element first in <head>');
  assert.equal(
    /content="([^"]*)"/.exec(head[1])?.[1],
    policy,
    'index.prod.html CSP differs from docs/security/csp.md',
  );
});

test('the dev and production index files differ only by the CSP line', () => {
  const dev = read(join(repo, 'src/index.html'))
    .split('\n')
    .filter((line) => !line.includes('<!--'));
  const prod = read(join(repo, 'src/index.prod.html'))
    .split('\n')
    .filter((line) => !line.includes('Content-Security-Policy'));
  assert.deepEqual(dev, prod);
});

test('nothing bypasses Angular sanitisation or writes HTML', () => {
  for (const file of appFiles) {
    assert.doesNotMatch(
      read(file),
      /bypassSecurityTrust|innerHTML|outerHTML|insertAdjacentHTML/,
      rel(file),
    );
  }
});

/** WCAG 2.2 relative luminance of a #rrggbb colour. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const PALETTES = ['classic', 'ocean', 'forest'];
const THEMES = ['light', 'dark'];

/** The colour tokens of each palette in each theme, as the cascade in styles.css would settle them. */
function colourTokens() {
  const css = read(join(repo, 'src/styles.css')).replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = new Map();
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const tokens = [...body.matchAll(/--(wom-[a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/gi)];
    if (tokens.length === 0) continue;
    const name = selector.replace(/\s+/g, '');
    assert.ok(!rules.has(name), `${name} sets colours twice`);
    rules.set(name, Object.fromEntries(tokens.map(([, token, value]) => [token, value])));
  }
  const rule = (name) => {
    assert.ok(rules.has(name), `no colours for ${name}`);
    return rules.get(name);
  };
  const classic = {
    light: { ...rule(':root'), ...rule(":root,[data-theme='light']") },
    dark: { ...rule(':root'), ...rule("[data-theme='dark']") },
  };
  const all = PALETTES.flatMap((palette) =>
    THEMES.map((theme) => {
      const own =
        palette === 'classic'
          ? classic[theme]
          : {
              ...rule(`[data-palette='${palette}']`),
              ...rule(`[data-palette='${palette}'][data-theme='${theme}']`),
            };
      // A missing token would quietly show classic's colour.
      assert.deepEqual(
        Object.keys(own).sort(),
        Object.keys(classic.light).sort(),
        `${palette} ${theme} lacks a colour token, or has one of its own`,
      );
      return { name: `${palette} ${theme}`, palette, tokens: own };
    }),
  );
  // Nothing else sets a colour: each rule with one is one of those above.
  assert.equal(rules.size, 3 + (PALETTES.length - 1) * 3, [...rules.keys()].join(' '));
  return all;
}

const ratio = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

test('the palettes the test knows are the ones the app has', () => {
  const settings = read(join(repo, 'src/app/domain/settings.ts'));
  const names = /export type Palette = ([^;]+);/.exec(settings)?.[1].match(/[a-z]+/g);
  assert.deepEqual(names, PALETTES);
});

test('every palette, light and dark, meets WCAG AA contrast (axe cannot see the SVG fills)', () => {
  const surfaces = ['bg', 'surface', 'surface-sunken'];
  const slices = Array.from({ length: 8 }, (_, i) => `slice-${i}`);
  const needed = [
    // Text, muted text and errors; links and the result are in the accent colour.
    ...['text', 'text-muted', 'error', 'accent'].map((ink) => [ink, surfaces, 4.5]),
    // The filled button. The others have the text colour on a surface.
    ['on-accent', ['accent', 'accent-hover'], 4.5],
    ['focus', surfaces, 3],
    ['pointer', ['bg', 'surface'], 3],
    ['hub', ['bg'], 3],
    ['rim', ['bg'], 3],
    ['slice-text', slices, 4.5],
    ['slice-stroke', slices, 3],
  ];
  for (const { name, tokens } of colourTokens()) {
    for (const [ink, grounds, least] of needed) {
      for (const ground of grounds) {
        const found = ratio(tokens[`wom-${ink}`], tokens[`wom-${ground}`]);
        assert.ok(found >= least, `${name}: ${ink} on ${ground} is ${found.toFixed(2)}:1`);
      }
    }
  }
});

test('the QR code is dark on light in every theme, by at least 7:1', () => {
  for (const { name, tokens } of colourTokens()) {
    const ink = tokens['wom-qr-ink'];
    const ground = tokens['wom-qr-ground'];
    // Many scanners can't read light on dark.
    assert.ok(luminance(ink) < luminance(ground), `${name}: the ink is not the darker one`);
    const found = ratio(ink, ground);
    assert.ok(found >= 7, `${name}: the code is ${found.toFixed(2)}:1`);
  }
});

test('only specs import the QR package, which is for tests (ADR 0010)', () => {
  const sources = ['src', 'tests', 'scripts']
    .flatMap((dir) => walk(join(repo, dir)))
    .filter((file) => /\.(ts|mts|js|mjs)$/.test(file) && !file.endsWith('.spec.ts'));
  for (const file of sources) {
    assert.doesNotMatch(
      read(file),
      /(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"]qr(?:\/[^'"]*)?['"]/,
      `${rel(file)} imports the qr package`,
    );
  }
});

/** A colour as someone with that kind of colour blindness sees it (Machado 2009), in OKLab. */
function seen(hex, matrix) {
  const rgb = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = matrix.map((row) =>
    Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])),
  );
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const VISION = {
  usual: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

test('neighbouring slices are told apart, also with colour blindness', () => {
  // Which colours can touch, for any number of slices (domain/wheel-geometry.ts): each and the next, any of them and the
  // first where the wheel closes, and the second one standing in there for the first.
  const pairs = [[1, 7]];
  for (let i = 1; i < 8; i++) pairs.push([i - 1, i], [0, i]);
  for (const { name, palette, tokens } of colourTokens()) {
    // Classic is kept as it has always been; its closest pair is what eight dark colours picked by eye came to, and the
    // white line between slices does the telling apart there. The newer ones were picked for this.
    const least = palette === 'classic' ? 0.01 : 0.12;
    for (const [vision, matrix] of Object.entries(VISION)) {
      for (const [a, b] of pairs) {
        const [x, y] = [a, b].map((i) => seen(tokens[`wom-slice-${i}`], matrix));
        const apart = Math.hypot(...x.map((value, i) => value - y[i]));
        assert.ok(
          apart >= least,
          `${name}, ${vision}: slices ${a} and ${b} are ${apart.toFixed(3)}`,
        );
      }
    }
  }
});

test('every screen size in CI has both its Playwright projects and all its parts, and nothing else is left out', () => {
  // CI runs `--project="<size>*"`. Playwright fails when that matches nothing, but not when it matches too little.
  const config = read(join(repo, 'playwright.config.ts'));
  const names = [...config.matchAll(/\bname:\s*'([^']+)'/g)].map((m) => m[1]);
  const ci = read(join(repo, '.github/workflows/ci.yml'));
  // Each pattern starts at the line's start, so that a comment can't stand in for the setting.
  const sizes = /^\s*project:\s*\[([^\]]+)\]/m
    .exec(ci)?.[1]
    .split(',')
    .map((size) => size.trim());
  assert.ok(sizes, 'ci.yml has no project matrix');
  assert.match(ci, /^\s*run: .*--project="\$PW_PROJECT\*"/m);
  assert.match(ci, /^\s*PW_PROJECT: \$\{\{ matrix\.project \}\}$/m);
  assert.deepEqual(names.sort(), sizes.flatMap((size) => [size, `${size}-animation`]).sort());

  // Each size is split into parts, and a part that no job runs would go unnoticed too.
  const parts = /^\s*shard:\s*\[([^\]]+)\]/m.exec(ci)?.[1].split(',').map(Number);
  const total = Number(/^\s*run: .*--shard="\$PW_SHARD\/(\d+)"/m.exec(ci)?.[1]);
  assert.deepEqual(
    parts,
    Array.from({ length: total }, (_, i) => i + 1),
  );
  assert.match(ci, /^\s*PW_SHARD: \$\{\{ matrix\.shard \}\}$/m);
  assert.doesNotMatch(ci, /^\s*(?:exclude|include):/m);
  // With only zeros, Playwright runs nothing and passes.
  const weights = /^\s*PWTEST_SHARD_WEIGHTS: '([\d:]+)'$/m.exec(ci)?.[1].split(':').map(Number);
  assert.equal(weights?.length, total, 'one weight for each part');
  assert.ok(
    weights.every((weight) => weight > 0),
    'a part has no weight',
  );
});

/**
 * Lines with a character that a reader can't see: one that changes the direction of text (Trojan Source), has no width,
 * or adds a hidden mark to the one before it. Code with one can read differently from what runs.
 */
function hiddenCharacters(text) {
  // By class, so that a character added to Unicode later is covered: control characters but tab and newline, format
  // characters, line and paragraph separators, everything a font may ignore, and the blank braille pattern.
  const hidden = /(?![\t\n])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u;
  return text.split('\n').flatMap((line, index) => {
    const found = hidden.exec(line);
    if (!found) return [];
    const code = found[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
    return [`${index + 1}: U+${code}`];
  });
}

test('the ticks are timed by the easing the wheel turns with', () => {
  const numbers = (text) => text.split(',').map(Number);
  const css = read(join(repo, 'src/styles.css'));
  const [, inCss] = css.match(/--wom-spin-easing:\s*cubic-bezier\(([^)]*)\)/);
  const [, inSound] = read(join(repo, 'src/app/domain/sound.ts')).match(
    /SPIN_EASING = \[([^\]]*)\]/,
  );
  assert.deepEqual(numbers(inSound), numbers(inCss));
  assert.match(css, /\n\.wheel-rotor \{[^}]*transition-timing-function: var\(--wom-spin-easing\);/);
});

const gitFiles = (...options) =>
  execFileSync('git', ['ls-files', '-z', ...options], { cwd: repo })
    .toString('latin1') // one character for each byte, so a name that isn't UTF-8 survives
    .split('\0')
    .filter((file) => file !== '')
    .map((file) => Buffer.from(file, 'latin1'));

/** Throws on bytes that aren't UTF-8, which would hide what a compiler that guesses the encoding sees. */
const utf8 = (bytes) => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);

/** An image of the wiki (ADR 0012, point 14): the only kind of tracked file that isn't text. */
const isWikiImage = (name, bytes) =>
  /^wiki\/.*\.png$/.test(name) &&
  bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));

test('no file hides characters from the reader (Trojan Source, CVE-2021-42574)', () => {
  // Written as escapes, so this file passes its own check.
  const planted =
    '\0\u061C\u115F\u200B\u200D\u200E\u200F\u202A\u202B\u202C\u202D\u202E\u2060\u2066\u2067\u2068\u2069\u3164\uFE0F\uFEFF\uFFA0\u{E0041}\u{E0100}\b\r\u001B\u00AD\u034F\u180B\u206A\u2028\u2029\u2800';
  for (const char of planted) {
    assert.equal(hiddenCharacters(`safe\nif (a) { ${char}\n`).length, 1, JSON.stringify(char));
  }
  assert.deepEqual(hiddenCharacters('caf\u00E9 \u05D0 \u0627 \u{1F3B2}\n'), []);
  assert.throws(() => utf8(Buffer.from('\uFEFF\u202E', 'utf16le')));

  const png = Buffer.from('89504e470d0a1a0a00', 'hex');
  assert.ok(isWikiImage('wiki/images/a.png', png));
  assert.ok(!isWikiImage('wiki/images/a.png', Buffer.from('text\u202E')));
  assert.ok(!isWikiImage('wiki/a.md', png));
  assert.ok(!isWikiImage('src/a.png', png));

  const deleted = new Set(gitFiles('--deleted').map((file) => file.toString('latin1')));
  const files = gitFiles();
  assert.ok(files.some((file) => file.equals(Buffer.from('tests/policy.test.mjs'))));
  for (const file of files) {
    const name = utf8(file);
    assert.deepEqual(hiddenCharacters(name), [], `the name of ${JSON.stringify(name)}`);
    if (deleted.has(file.toString('latin1'))) continue; // not committed yet, so there is no content to read
    const bytes = readFileSync(join(repo, name));
    if (isWikiImage(name, bytes)) continue;
    // Every other tracked file, whatever its type. A binary file would fail here and need a decision.
    let text;
    try {
      text = utf8(bytes);
    } catch (error) {
      assert.fail(`${name} can't be read as UTF-8: ${error.message}`);
    }
    assert.deepEqual(
      hiddenCharacters(text),
      [],
      `${name} has hidden characters; write them as \\u escapes`,
    );
  }
});
