import { CELL, OFFICE, SPAWN, TOTAL_PEOPLE, ZONES } from './types';

/**
 * The main queue, in sections. Section n (index n-1) is emptied during chapter n, which frees zone n+1.
 * It empties from its start (nearest the player) towards Counter 1 at the top of the Office.
 */
export interface P3 { x: number; y: number; z: number }
export interface Section { chapter: number; from: number; to: number; points: P3[]; length: number }

/** People remaining when each chapter ends. */
export const CHAPTER_END: readonly number[] = [999_500, 990_000, 900_000, 600_000, 100_000, 0];

const GAP = 3;
type Rect = [x0: number, z0: number, x1: number, z1: number];

/** Serpentine filling a rect. axis 'x': rows along x, advancing in z from zStart to the other end. */
function snake(r: Rect, axis: 'x' | 'z', startX: 'lo' | 'hi', startZ: 'lo' | 'hi'): P3[] {
  const x0 = r[0] + 1.5, z0 = r[1] + 1.5, x1 = r[2] - 1.5, z1 = r[3] - 1.5;
  const out: P3[] = [];
  let fx = startX === 'lo', fz = startZ === 'lo';
  const span = axis === 'x' ? z1 - z0 : x1 - x0;
  const n = Math.max(1, Math.floor(span / GAP));
  for (let i = 0; i <= n; i++) {
    const k = (i / n) * span;
    if (axis === 'x') {
      const z = fz ? z0 + k : z1 - k;
      out.push({ x: fx ? x0 : x1, y: 0, z }, { x: fx ? x1 : x0, y: 0, z }); fx = !fx;
    } else {
      const x = fx ? x0 + k : x1 - k;
      out.push({ x, y: 0, z: fz ? z0 : z1 }, { x, y: 0, z: fz ? z1 : z0 }); fz = !fz;
    }
  }
  return out;
}
const zr = (i: number): Rect => { const z = ZONES[i]!; return [z.x0 * CELL, z.y0 * CELL, z.x1 * CELL, z.y1 * CELL]; };
const [c, p, k, t, f] = [zr(0), zr(1), zr(2), zr(3), zr(4)];

const plaza = [
  ...snake([c[2], c[1], p[2], p[3]], 'x', 'lo', 'hi'),
  ...snake([p[0], p[1], p[2], c[1]], 'z', 'hi', 'hi'),
  ...snake([p[0], c[1], c[0], p[3]], 'x', 'lo', 'lo'),
];
const park = [
  ...snake([k[0], p[1], p[0], p[3]], 'x', 'hi', 'hi'),
  ...snake([k[0], k[1], k[2], p[1]], 'z', 'lo', 'hi'),
];
const terrace = [
  ...snake([k[2], k[1], t[2], t[3]], 'x', 'lo', 'hi'),
  ...snake([t[0], t[1], t[2], k[1]], 'z', 'hi', 'hi'),
];
const forecourt = [
  ...snake([f[0], t[1], t[0], f[3]], 'z', 'hi', 'lo'),
  { x: f[0] + 1.5, y: 0, z: 50 }, { x: f[2] - 1.5, y: 0, z: 50 }, // one long row behind the player
  ...snake([t[2], t[1], f[2], f[3]], 'z', 'hi', 'hi'),
  ...snake([f[0], f[1], f[2], t[1]], 'z', 'hi', 'hi'),
];

/** Ramp around the Office. u 0..1 from the foot to Counter 1. The Office model must follow this. */
export const SPIRAL = { turns: 7, r0: OFFICE.radius, r1: 14, y0: 0, y1: 130, rampWidth: 5 } as const;
export function spiralPoint(u: number): P3 {
  const a = Math.PI / 2 + u * SPIRAL.turns * Math.PI * 2; // starts at the front (+Z side)
  const r = SPIRAL.r0 + (SPIRAL.r1 - SPIRAL.r0) * u;
  return { x: OFFICE.x + Math.cos(a) * r, y: SPIRAL.y0 + (SPIRAL.y1 - SPIRAL.y0) * u, z: OFFICE.z + Math.sin(a) * r };
}
const spiral = (u0: number, u1: number, n: number): P3[] => Array.from({ length: n + 1 }, (_, i) => spiralPoint(u0 + ((u1 - u0) * i) / n));
const SPLIT = 0.7;
const lower = [{ x: -60, y: 0, z: f[1] - 6 }, { x: 0, y: 0, z: f[1] - 10 }, ...spiral(0, SPLIT, 420)];
const upper = spiral(SPLIT, 1, 180);

function section(i: number, points: P3[]): Section {
  let length = 0;
  for (let j = 1; j < points.length; j++) { const a = points[j - 1]!, b = points[j]!; length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); }
  return { chapter: i + 1, from: i === 0 ? TOTAL_PEOPLE : CHAPTER_END[i - 1]!, to: CHAPTER_END[i]!, points, length };
}
export const SECTIONS: readonly Section[] = [plaza, park, terrace, forecourt, lower, upper].map((pts, i) => section(i, pts));

/** Fraction 0..1 of a section that is already empty (from its start). */
export function clearedFraction(s: Section, remaining: number): number {
  return Math.min(1, Math.max(0, (s.from - remaining) / (s.from - s.to)));
}

/**
 * Short side strand by the player's corner. Always populated while people remain: it is where you throw forms,
 * shove people, and where visitors for the counters come from. Outside every build zone.
 */
export const FEEDER: readonly P3[] = [
  { x: 14, y: 0, z: 39 }, { x: -14, y: 0, z: 39 }, { x: -14, y: 0, z: 41.5 }, { x: 14, y: 0, z: 41.5 },
];
export const FEEDER_FRONT = { x: 0, z: 38 } as const;
export { SPAWN };
