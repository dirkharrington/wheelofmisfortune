import encodeQR from 'qr';
import { describe, expect, it } from 'vitest';
import {
  MAX_QR_BYTES,
  QUIET_ZONE,
  type QrMask,
  encodeQr,
  errorCorrection,
  formatBits,
  penalty,
  qrPath,
  versionBits,
} from './qr';

const MASKS: readonly QrMask[] = [0, 1, 2, 3, 4, 5, 6, 7];

/** The same code from the dev-only package, without its border. */
function theirs(text: string, mask?: QrMask): boolean[][] {
  const options = { ecc: 'low', encoding: 'byte', border: 1 } as const;
  const rows = encodeQR(text, 'raw', mask === undefined ? options : { ...options, mask });
  return rows.slice(1, -1).map((row) => row.slice(1, -1));
}

/** The most bytes each version from 1 to 25 holds at level L in byte mode, from the standard's capacity table. */
const CAPACITY = [
  17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520, 586, 644, 718, 792, 858,
  929, 1003, 1091, 1171, 1273,
];
/** Text of exactly this many bytes, with no long stretch that repeats. */
const textOf = (length: number) =>
  Array.from({ length }, (_, i) => String.fromCharCode(33 + ((i * 7 + (i >> 5)) % 90))).join('');

const lengths = CAPACITY.flatMap((most, i) => [
  { version: i + 1, length: i === 0 ? 0 : Number(CAPACITY[i - 1]) + 1 },
  { version: i + 1, length: most },
]);

describe('the standard', () => {
  it('gives the error correction codewords of its worked example', () => {
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11];
    const padded = [...data, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(errorCorrection(padded, 10)).toEqual([
      0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55,
    ]);
  });

  it('gives its examples of format and version information', () => {
    expect(formatBits(0b00101).toString(2)).toBe('100000011001110');
    expect(versionBits(7).toString(2).padStart(18, '0')).toBe('000111110010010100');
  });
});

describe('penalty', () => {
  const grid = (...rows: string[]) =>
    rows.map((row) => Array.from(row, (module) => module === '#'));
  /** A field with no runs, blocks or finder patterns, half of it dark. */
  const checks = Array.from({ length: 12 }, (_, y) =>
    Array.from({ length: 12 }, (_, x) => (x + y) % 2 === 0),
  );

  it('is nothing for a chequered field', () => {
    expect(penalty(checks)).toBe(0);
  });

  it('counts runs of five or more, in rows and in columns', () => {
    // 5 light in each of 5 rows and columns (3 each), 16 blocks (3 each), all light (100).
    expect(penalty(grid('.....', '.....', '.....', '.....', '.....'))).toBe(30 + 48 + 100);
    expect(penalty(grid('......', '......', '......', '......', '......', '......'))).toBe(
      12 * 4 + 25 * 3 + 100,
    );
  });

  it('counts 2 by 2 blocks and the share of dark modules', () => {
    expect(penalty(grid('##', '##'))).toBe(3 + 100);
    expect(penalty(grid('#.', '..'))).toBe(50);
  });

  it('counts a finder pattern with four light modules beside it', () => {
    // 40 for the pattern, the quiet zone beside it; runs 30 in rows and 30 in columns; 30 blocks; 5 of 49 dark, 70.
    const rows = ['#.###.#', ...Array<string>(6).fill('.......')];
    expect(penalty(grid(...rows))).toBe(40 + 30 + 30 + 90 + 70);
  });
});

describe('encodeQr against another encoder', () => {
  it.each(lengths)(
    'gives the same modules at version $version for $length bytes',
    ({ version, length }) => {
      const text = textOf(length);
      const code = encodeQr(text, 2);
      expect(code?.size).toBe(version * 4 + 17);
      expect(code?.dark).toEqual(theirs(text, 2));
    },
  );

  it.each([1, 7, 25])(
    'gives the same modules with each of the 8 masks at version %i',
    (version) => {
      const text = textOf(Number(CAPACITY[version - 1]));
      for (const mask of MASKS) expect(encodeQr(text, mask)?.dark).toEqual(theirs(text, mask));
    },
  );

  it('chooses the mask with the lowest penalty', () => {
    for (const length of [1, 20, 100, 300, 700, 1273]) {
      const text = textOf(length);
      const scores = MASKS.map((mask) => penalty(encodeQr(text, mask)?.dark ?? []));
      const best = MASKS[scores.indexOf(Math.min(...scores))];
      expect(encodeQr(text)).toEqual(encodeQr(text, best));
    }
  });

  it('counts the bytes of UTF-8, up to 1,273', () => {
    const text = `${'\u{1F355}'.repeat(318)}a`;
    expect(new TextEncoder().encode(text)).toHaveLength(MAX_QR_BYTES);
    expect(encodeQr(text, 0)?.size).toBe(117);
    expect(encodeQr(text, 0)?.dark).toEqual(theirs(text, 0));
    expect(encodeQr(`${text}b`)).toBeNull();
    expect(encodeQr('a'.repeat(MAX_QR_BYTES + 1))).toBeNull();
  });

  it('does not throw for a lone surrogate', () => {
    expect(encodeQr('a\uD800', 0)?.dark).toEqual(theirs('a\uFFFD', 0));
  });
});

describe('qrPath', () => {
  it('draws each run of dark modules once, inside the quiet zone', () => {
    const dark = [
      [true, true, false, true],
      [false, false, false, false],
    ];
    expect(QUIET_ZONE).toBe(4);
    expect(qrPath({ size: 4, dark })).toBe('M4 4h2v1h-2zM7 4h1v1h-1z');
  });
});
