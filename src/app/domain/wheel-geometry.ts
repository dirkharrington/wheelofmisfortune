import type { WheelOption } from './options';

/** Radius of the wheel in SVG user units; the viewBox is -100..100 on both axes. */
export const WHEEL_RADIUS = 96;
/** Number of slice colour tokens (--wom-slice-0 .. --wom-slice-7). */
export const SEGMENT_COLORS = 8;
/** Longest label drawn on a slice, in code points; longer labels end in an ellipsis. */
export const SHORT_LABEL_LENGTH = 16;

/** Near the middle of the space between the hub and the rim, so long labels have room on both sides. */
const LABEL_RADIUS = 54;
/** How far below the hub a lone option's level label sits; the pointer is at the top. */
const LONE_LABEL_Y = 40;

export interface Slice {
  index: number;
  label: string;
  shortLabel: string;
  path: string;
  labelX: number;
  labelY: number;
  /** Degrees, clockwise, about (labelX, labelY). */
  labelRotation: number;
  colorIndex: number;
}

/** Remainder that is never negative: mod(-90, 360) is 270. */
export function mod(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** A point at the given angle (degrees clockwise from 12 o'clock) and radius. */
function point(angleDeg: number, radius: number): { x: number; y: number } {
  const radians = ((angleDeg - 90) * Math.PI) / 180;
  return { x: round(radius * Math.cos(radians)), y: round(radius * Math.sin(radians)) };
}

export function shortLabel(label: string, max = SHORT_LABEL_LENGTH): string {
  const codePoints = Array.from(label);
  return codePoints.length > max ? `${codePoints.slice(0, max - 1).join('')}\u2026` : label;
}

/** Largest label size in SVG units: larger when there are few slices. Long labels shrink further (wheel/label-fit.ts). */
export function labelFontSize(count: number): number {
  return round(Math.max(5, Math.min(11, 4 + 56 / Math.max(count, 1))));
}

function colorFor(index: number, count: number): number {
  const color = index % SEGMENT_COLORS;
  // The last slice touches the first; don't give them the same colour.
  const clashesWithFirst = count > 1 && index === count - 1 && color === 0;
  return clashesWithFirst ? 1 : color;
}

/**
 * One slice per option, clockwise from 12 o'clock. A single option is a full circle. Labels sit on the radius through
 * the slice centre and are turned so they never read upside down; a lone label is level, below the hub.
 */
export function buildSlices(options: readonly WheelOption[]): Slice[] {
  const count = options.length;
  const sweep = 360 / count;
  return options.map(({ label }, index) => {
    const start = index * sweep;
    const centre = start + sweep / 2;
    const from = point(start, WHEEL_RADIUS);
    const to = point(start + sweep, WHEEL_RADIUS);
    const r = String(WHEEL_RADIUS);
    const path =
      count === 1
        ? `M 0 -${r} A ${r} ${r} 0 1 1 0 ${r} A ${r} ${r} 0 1 1 0 -${r} Z`
        : `M 0 0 L ${String(from.x)} ${String(from.y)} A ${r} ${r} 0 0 1 ${String(to.x)} ${String(to.y)} Z`;
    const labelPoint = count === 1 ? { x: 0, y: LONE_LABEL_Y } : point(centre, LABEL_RADIUS);
    const rotation = count === 1 ? 0 : centre > 180 ? centre + 90 : centre - 90;
    return {
      index,
      label,
      shortLabel: shortLabel(label),
      path,
      labelX: labelPoint.x,
      labelY: labelPoint.y,
      labelRotation: round(rotation),
      colorIndex: colorFor(index, count),
    };
  });
}

/**
 * The rotation (degrees, clockwise) that brings the pointer at 12 o'clock onto the winning slice, at least `turns` full
 * turns past `currentDeg`. `jitter` moves the landing point off the slice centre, as a fraction of the slice
 * (-0.5..0.5; keep it within ±0.4 so the pointer never sits on a border).
 */
export function targetRotation(
  currentDeg: number,
  winner: number,
  count: number,
  jitter: number,
  turns: number,
): number {
  const sweep = 360 / count;
  const landing = (winner + 0.5 + jitter) * sweep;
  const base = currentDeg + turns * 360;
  const wanted = mod(-landing, 360);
  return round(base + mod(wanted - mod(base, 360), 360));
}

/** The slice under the pointer at 12 o'clock after the wheel has turned `rotationDeg` clockwise. */
export function indexAtPointer(rotationDeg: number, count: number): number {
  const sweep = 360 / count;
  return Math.min(count - 1, Math.floor(mod(-rotationDeg, 360) / sweep));
}
