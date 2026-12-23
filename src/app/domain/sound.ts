import type { Tone } from '../platform/platform';
import { mod } from './wheel-geometry';

/** The wheel's easing, `--wom-spin-easing` in styles.css; tests/policy.test.mjs fails when the two differ. */
export const SPIN_EASING = [0.12, 0.8, 0.18, 1] as const;

const TICK_MS = 12;
const TICK_HZ = 1200;
const NOTE_MS = 90;
const NOTES_HZ = [660, 880, 1320];
/** Gain at full volume. Below 1, and no two tones sound at once, so nothing clips. */
const TICK_GAIN = 0.3;
const NOTE_GAIN = 0.5;

/** One coordinate of a CSS cubic-bezier curve from 0 to 1, at parameter s. */
function bezier(s: number, first: number, second: number): number {
  const r = 1 - s;
  return 3 * r * r * s * first + 3 * r * s * s * second + s * s * s;
}

/** The share of the spin's time at which the wheel has come the given share of its way. The curve only rises. */
function timeAt(progress: number): number {
  const [x1, y1, x2, y2] = SPIN_EASING;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i += 1) {
    const middle = (low + high) / 2;
    if (bezier(middle, y1, y2) < progress) low = middle;
    else high = middle;
  }
  return bezier(low, x1, x2);
}

/**
 * A tick each time a border between two slices passes the pointer, as the wheel turns from one rotation to the other. A
 * tick is cut short where the next one, or the end of the spin, is closer than its length.
 */
export function spinTones(
  fromDeg: number,
  toDeg: number,
  weights: readonly number[],
  durationMs: number,
  volume: number,
): Tone[] {
  const travel = toDeg - fromDeg;
  if (durationMs <= 0 || travel <= 0 || weights.length < 2) return [];
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const times: number[] = [];
  let before = 0;
  for (const weight of weights) {
    // The slice starts this far round the wheel, so it is under the pointer at minus that rotation, once a turn.
    const border = (360 * before) / total;
    before += weight;
    // Starting on a border isn't crossing it.
    const first = fromDeg + (mod(-border - fromDeg, 360) || 360);
    for (let at = first; at <= toDeg; at += 360) {
      times.push(timeAt((at - fromDeg) / travel) * durationMs);
    }
  }
  times.sort((a, b) => a - b);
  return times.map((atMs, i) => ({
    atMs,
    durationMs: Math.min(TICK_MS, (times[i + 1] ?? durationMs) - atMs),
    frequencyHz: TICK_HZ,
    gain: (TICK_GAIN * volume) / 100,
  }));
}

/** Three rising notes, one after another. */
export function resultTones(volume: number): Tone[] {
  return NOTES_HZ.map((frequencyHz, i) => ({
    atMs: i * NOTE_MS,
    durationMs: NOTE_MS,
    frequencyHz,
    gain: (NOTE_GAIN * volume) / 100,
  }));
}
