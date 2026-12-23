/**
 * A QR code (ISO/IEC 18004) of a text: UTF-8 in byte mode, error correction level L, versions 1 to 25 (ADR 0010).
 */
export const MAX_QR_BYTES = 1273;
/** Light modules on each side, which a scanner needs. */
export const QUIET_ZONE = 4;

export type QrMask = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export interface QrCode {
  /** Modules on a side, without the quiet zone. */
  readonly size: number;
  /** Rows from the top, each from the left. */
  readonly dark: readonly (readonly boolean[])[];
}

/** For level L, by version from 1: the error correction codewords of each block, and the number of blocks. */
const BLOCKS: readonly (readonly [number, number])[] = [
  [7, 1],
  [10, 1],
  [15, 1],
  [20, 1],
  [26, 1],
  [18, 2],
  [20, 2],
  [24, 2],
  [30, 2],
  [18, 4],
  [20, 4],
  [24, 4],
  [26, 4],
  [30, 4],
  [22, 6],
  [24, 6],
  [28, 6],
  [30, 6],
  [28, 7],
  [28, 8],
  [28, 8],
  [28, 9],
  [30, 9],
  [30, 10],
  [26, 12],
];

const MASKS: readonly (readonly [QrMask, (x: number, y: number) => boolean])[] = [
  [0, (x, y) => (x + y) % 2 === 0],
  [1, (_, y) => y % 2 === 0],
  [2, (x) => x % 3 === 0],
  [3, (x, y) => (x + y) % 3 === 0],
  [4, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0],
  [5, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0],
  [6, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0],
  [7, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0],
];

/** The two bits that stand for level L in the format information. */
const LEVEL_L = 0b01;

/** All codewords a symbol of this version holds: its modules less the function patterns, in bytes. */
function totalCodewords(version: number): number {
  let modules = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const patterns = Math.floor(version / 7) + 2;
    modules -= (25 * patterns - 10) * patterns - 55;
  }
  if (version >= 7) modules -= 36;
  return Math.floor(modules / 8);
}

/** Multiplication in GF(256) with the polynomial x^8 + x^4 + x^3 + x^2 + 1. */
function multiply(a: number, b: number): number {
  let product = 0;
  for (let bit = 7; bit >= 0; bit -= 1) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    product ^= ((b >>> bit) & 1) * a;
  }
  return product;
}

/** The Reed-Solomon error correction codewords of one block. */
export function errorCorrection(data: readonly number[], count: number): number[] {
  // The generator polynomial, without its leading 1: the product of (x - 2^i) for i below count.
  const generator = [...Array<number>(count - 1).fill(0), 1];
  let root = 1;
  for (let i = 0; i < count; i += 1) {
    for (let j = 0; j < count; j += 1) {
      generator[j] = multiply(Number(generator[j]), root) ^ Number(generator.slice(j + 1, j + 2));
    }
    root = multiply(root, 2);
  }
  let remainder = Array<number>(count).fill(0);
  for (const byte of data) {
    const factor = byte ^ Number(remainder[0]);
    remainder = [...remainder.slice(1), 0].map(
      (value, i) => value ^ multiply(Number(generator[i]), factor),
    );
  }
  return remainder;
}

/** The value followed by its BCH check bits. */
function withCheckBits(value: number, generator: number, checkBits: number): number {
  let remainder = value;
  for (let i = 0; i < checkBits; i += 1) {
    remainder = (remainder << 1) ^ ((remainder >>> (checkBits - 1)) * generator);
  }
  return (value << checkBits) | remainder;
}

/** The 15 bits of format information for 5 bits of level and mask. */
export function formatBits(data: number): number {
  return withCheckBits(data, 0x537, 10) ^ 0x5412;
}

/** The 18 bits of version information, from version 7. */
export function versionBits(version: number): number {
  return withCheckBits(version, 0x1f25, 12);
}

/** Mode, length, bytes, terminator and padding, filled to the version's data codewords. */
function dataCodewords(bytes: Uint8Array, lengthBits: number, capacity: number): number[] {
  const bits: number[] = [];
  const append = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  append(0b0100, 4);
  append(bytes.length, lengthBits);
  for (const byte of bytes) append(byte, 8);
  // The terminator, cut short where the symbol is full. Byte mode leaves a whole number of bytes after it.
  append(0, Math.min(4, capacity * 8 - bits.length));
  const words = Array.from({ length: bits.length / 8 }, (_, i) =>
    bits.slice(i * 8, i * 8 + 8).reduce((word, bit) => (word << 1) | bit, 0),
  );
  const padding = Array.from({ length: capacity - words.length }, (_, i) => (i % 2 ? 0x11 : 0xec));
  return [...words, ...padding];
}

/** Splits the data into blocks, adds error correction to each and interleaves them. */
function interleave(data: readonly number[], total: number, ec: number, count: number): number[] {
  const short = Math.floor(total / count) - ec;
  // The blocks that are one codeword longer come last.
  const firstLong = count - (total % count);
  let start = 0;
  const blocks = Array.from({ length: count }, (_, i) => {
    const block = data.slice(start, (start += short + (i < firstLong ? 0 : 1)));
    return { data: block, ec: errorCorrection(block, ec) };
  });
  const column = (lists: readonly (readonly number[])[], length: number) =>
    Array.from({ length }, (_, i) => lists.flatMap((list) => list.slice(i, i + 1))).flat();
  return [
    ...column(
      blocks.map((block) => block.data),
      short + 1,
    ),
    ...column(
      blocks.map((block) => block.ec),
      ec,
    ),
  ];
}

interface Grid {
  size: number;
  dark: boolean[][];
  /** Modules of the function patterns, which hold no data and are never masked. */
  fixed: boolean[][];
}

function fix(grid: Grid, x: number, y: number, dark: boolean): void {
  const row = grid.dark[y];
  const fixed = grid.fixed[y];
  if (row === undefined || fixed === undefined || x < 0 || x >= grid.size) return;
  row[x] = dark;
  fixed[x] = true;
}

/** Both copies of the format information, and the module that is always dark. */
function drawFormat(grid: Grid, mask: QrMask): void {
  const bits = formatBits((LEVEL_L << 3) | mask);
  const bit = (i: number) => ((bits >>> i) & 1) === 1;
  const { size } = grid;
  for (let i = 0; i < 15; i += 1) {
    // Beside the top left finder, stepping over the timing patterns.
    if (i < 8) fix(grid, 8, i < 6 ? i : i + 1, bit(i));
    else fix(grid, i < 9 ? 7 : 14 - i, 8, bit(i));
    // Split between the other two finders.
    if (i < 8) fix(grid, size - 1 - i, 8, bit(i));
    else fix(grid, 8, size - 15 + i, bit(i));
  }
  fix(grid, 8, size - 8, true);
}

/** Where the centres of the alignment patterns are, along either side. */
function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const last = version * 4 + 10;
  return [6, ...Array.from({ length: count - 1 }, (_, i) => last - (count - 2 - i) * step)];
}

/** A square around the centre, coloured by each module's distance from it. */
function square(
  grid: Grid,
  cx: number,
  cy: number,
  radius: number,
  dark: (distance: number) => boolean,
): void {
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      fix(grid, cx + dx, cy + dy, dark(Math.max(Math.abs(dx), Math.abs(dy))));
    }
  }
}

/** A symbol of this version with its function patterns, and no data yet. */
function emptyGrid(version: number): Grid {
  const size = version * 4 + 17;
  const blank = () => Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const grid: Grid = { size, dark: blank(), fixed: blank() };
  for (let i = 0; i < size; i += 1) {
    fix(grid, i, 6, i % 2 === 0);
    fix(grid, 6, i, i % 2 === 0);
  }
  // The finders, each with its light separator.
  for (const [x, y] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ] as const) {
    square(grid, x, y, 4, (distance) => distance !== 2 && distance !== 4);
  }
  const positions = alignmentPositions(version);
  const end = positions.length - 1;
  positions.forEach((x, i) => {
    positions.forEach((y, j) => {
      // Not where the finders are.
      if ((i === 0 && j === 0) || (i === 0 && j === end) || (i === end && j === 0)) return;
      square(grid, x, y, 2, (distance) => distance !== 1);
    });
  });
  // Reserves the format modules; the real bits follow the choice of mask.
  drawFormat(grid, 0);
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((bits >>> i) & 1) === 1;
      const along = size - 11 + (i % 3);
      const across = Math.floor(i / 3);
      fix(grid, along, across, dark);
      fix(grid, across, along, dark);
    }
  }
  return grid;
}

/** Two columns at a time from the right, up and down in turn. Modules left over stay light: the remainder bits. */
function placeData(grid: Grid, words: readonly number[]): void {
  const { size } = grid;
  let next = 0;
  let upwards = true;
  for (let right = size - 1; right > 0; right -= 2) {
    // The vertical timing pattern takes a column of its own.
    if (right === 6) right = 5;
    for (let i = 0; i < size; i += 1) {
      const y = upwards ? size - 1 - i : i;
      for (const x of [right, right - 1]) {
        const row = grid.dark[y];
        if (row === undefined || grid.fixed[y]?.[x] === true) continue;
        row[x] = ((Number(words[next >>> 3]) >>> (7 - (next & 7))) & 1) === 1;
        next += 1;
      }
    }
    upwards = !upwards;
  }
}

/** The data modules flipped as the mask says, with that mask's format information. */
function masked(grid: Grid, mask: QrMask, flips: (x: number, y: number) => boolean): boolean[][] {
  const dark = grid.dark.map((row, y) =>
    row.map((module, x) => (grid.fixed[y]?.[x] === true ? module : module !== flips(x, y))),
  );
  drawFormat({ size: grid.size, dark, fixed: grid.fixed }, mask);
  return dark;
}

/** Runs of five or more modules of one colour, and patterns a scanner could take for a finder, in one line. */
function linePenalty(line: readonly boolean[]): number {
  let score = 0;
  let run = 0;
  line.forEach((module, i) => {
    run = module === line[i - 1] ? run + 1 : 1;
    if (run === 5) score += 3;
    else if (run > 5) score += 1;
  });
  // Outside the symbol is the quiet zone, which is light.
  const quiet = '0000';
  const text = quiet + line.map((module) => (module ? '1' : '0')).join('') + quiet;
  // 1:1:3:1:1, dark and light in turn, with four light modules on one side or the other.
  for (let at = text.indexOf('1011101'); at >= 0; at = text.indexOf('1011101', at + 1)) {
    if (text.slice(at - 4, at) === quiet || text.slice(at + 7, at + 11) === quiet) score += 40;
  }
  return score;
}

/** The standard's four rules for how hard a masked symbol is to read; the lowest wins. */
export function penalty(dark: readonly (readonly boolean[])[]): number {
  let score = 0;
  let count = 0;
  dark.forEach((row, y) => {
    score += linePenalty(row);
    score += linePenalty(dark.map((other) => other[y] === true));
    row.forEach((module, x) => {
      if (module) count += 1;
      const below = dark[y + 1];
      // Each 2 by 2 block of one colour.
      if (module === row[x + 1] && module === below?.[x] && module === below[x + 1]) score += 3;
    });
  });
  // 10 for each full 5 % by which the share of dark modules is away from half.
  const percent = (count * 100) / (dark.length * dark.length);
  return score + Math.floor(Math.abs(percent - 50) / 5) * 10;
}

/**
 * The smallest version that holds the text, or null when it is over MAX_QR_BYTES. Without a mask the penalty rules choose
 * one; the argument is for the tests. Never throws: a lone surrogate is encoded as U+FFFD.
 */
export function encodeQr(text: string, mask?: QrMask): QrCode | null {
  const bytes = new TextEncoder().encode(text);
  const fits = BLOCKS.map(([ec, count], i) => {
    const version = i + 1;
    const lengthBits = version < 10 ? 8 : 16;
    const total = totalCodewords(version);
    return { version, lengthBits, total, ec, count, capacity: total - ec * count };
  }).find(
    ({ lengthBits, capacity }) =>
      bytes.length <= MAX_QR_BYTES && 4 + lengthBits + bytes.length * 8 <= capacity * 8,
  );
  if (fits === undefined) return null;

  const data = dataCodewords(bytes, fits.lengthBits, fits.capacity);
  const grid = emptyGrid(fits.version);
  placeData(grid, interleave(data, fits.total, fits.ec, fits.count));

  const best = MASKS.filter(([number]) => mask === undefined || number === mask)
    .map(([number, flips]) => {
      const dark = masked(grid, number, flips);
      return { dark, score: penalty(dark) };
    })
    // The first of equals.
    .reduce((chosen, next) => (next.score < chosen.score ? next : chosen));
  return { size: grid.size, dark: best.dark };
}

/** SVG path data of the dark modules, moved in by the quiet zone. Each run in a row is one rectangle. */
export function qrPath(code: QrCode): string {
  let path = '';
  code.dark.forEach((row, y) => {
    let run = 0;
    row.forEach((module, x) => {
      if (!module) return;
      run += 1;
      if (row[x + 1] === true) return;
      const left = x - run + 1 + QUIET_ZONE;
      path += `M${String(left)} ${String(y + QUIET_ZONE)}h${String(run)}v1h-${String(run)}z`;
      run = 0;
    });
  });
  return path;
}
