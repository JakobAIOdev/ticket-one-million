/** Where everybody stands: fixed figures along every section of the queue, plus chunks for culling and a grid for picking. */
import { SECTIONS, clearedFraction, type P3 } from '@/shared/queuePath';
import type { WorldView } from '@/shared/types';
import { rng } from '@/world/kit';
import { FLAG, packLook } from './look';

/** Figures per section and how many stand side by side. Section 1 is exact: 500 people, 500 figures. */
const FIGURES = [500, 3600, 4300, 4500, 4200, 800] as const, ABREAST = [1, 3, 3, 3, 3, 3] as const, LANE = 0.74;
export const CHUNK = 24;
const G = 2, GX0 = -96, GZ0 = -232, GW = 96, GH = 150;

/** Position and heading at a distance along a polyline, corners rounded over about 1.2 m. */
export function pathSampler(points: readonly P3[]): { length: number; at(s: number, out: { x: number; y: number; z: number; dx: number; dz: number }): void } {
  const n = points.length, acc = new Float64Array(n);
  for (let i = 1; i < n; i++) { const a = points[i - 1]!, b = points[i]!; acc[i] = acc[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); }
  const length = acc[n - 1]!, p = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 }; let hint = 1;
  const raw = (s: number, o: P3) => {
    s = Math.max(0, Math.min(length, s)); if (s < acc[hint - 1]!) hint = 1; while (hint < n - 1 && acc[hint]! < s) hint++;
    const a = points[hint - 1]!, b = points[hint]!, k = (s - acc[hint - 1]!) / Math.max(1e-6, acc[hint]! - acc[hint - 1]!);
    o.x = a.x + (b.x - a.x) * k; o.y = a.y + (b.y - a.y) * k; o.z = a.z + (b.z - a.z) * k;
  };
  return { length, at(s, out) {
    raw(s - 0.6, p); raw(s + 0.6, q); const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
    raw(s, out); out.x = out.x * 0.4 + (p.x + q.x) * 0.3; out.z = out.z * 0.4 + (p.z + q.z) * 0.3; out.dx = dx / l; out.dz = dz / l;
  } };
}

export interface Layout {
  n: number; x: Float32Array; y: Float32Array; z: Float32Array; yaw: Float32Array; s: Float32Array;
  /** Look words, two per figure. */
  look: Uint32Array;
  sectionOf: Uint8Array; start: Int32Array; count: Int32Array;
  /** First visible figure per section (absolute index); equals start + count when the section is empty. */
  first: Int32Array;
  chunks: number; cx: Float32Array; cy: Float32Array; cz: Float32Array; cr: Float32Array; chunkSection: Uint8Array; chunkFrom: Int32Array; chunkTo: Int32Array;
  cell(x: number, z: number): number; cellStart: Int32Array; cellItems: Int32Array;
}
export function firstVisible(section: number, remaining: number, count: number): number {
  return Math.min(count, Math.ceil(clearedFraction(SECTIONS[section]!, remaining) * count - 1e-6));
}
export function createLayout(world: WorldView): Layout {
  const n = FIGURES.reduce((a, b) => a + b, 0), f = () => new Float32Array(n);
  const x = f(), y = f(), z = f(), yaw = f(), s = f(), look = new Uint32Array(n * 2), sectionOf = new Uint8Array(n), start = new Int32Array(6), count = Int32Array.from(FIGURES), first = new Int32Array(6);
  const o = { x: 0, y: 0, z: 0, dx: 0, dz: 1 }; let k = 0;
  const from: number[] = [], to: number[] = [], cs: number[] = [];
  for (let sec = 0; sec < 6; sec++) {
    const path = pathSampler(SECTIONS[sec]!.points), c = FIGURES[sec]!, ab = ABREAST[sec]!, rows = Math.ceil(c / ab), pitch = path.length / rows, r = rng(sec * 101 + 5); start[sec] = k;
    for (let i = 0; i < c; i++, k++) {
      const row = Math.floor(i / ab), lane = i % ab, side = lane - (ab - 1) / 2;
      // bricks, not ranks: the middle lane stands half a step ahead
      const d = (row + 0.5 + (ab === 3 && lane === 1 ? 0.5 : 0) + (r() - 0.5) * (ab === 1 ? 0.3 : 0.16)) * pitch;
      path.at(d, o); const lat = side * (sec >= 4 ? 1.05 : LANE) + (r() - 0.5) * (ab === 1 ? 0.5 : 0.14);
      x[k] = o.x - o.dz * lat; z[k] = o.z + o.dx * lat; y[k] = o.y; yaw[k] = Math.atan2(o.dx, o.dz) + (r() - 0.5) * 0.5; s[k] = d; sectionOf[k] = sec;
      if (sec < 4) { const h = world.groundHeight(x[k]!, z[k]!); if (Math.abs(h) < 1.5) y[k] = h; }
      packLook(k + 1, look, k * 2); look[k * 2 + 1]! |= (ab > 1 ? FLAG.dense : 0) | (sec >= 4 ? FLAG.ramp : 0);
      if (i % CHUNK === 0) { from.push(k); cs.push(sec); } if (i % CHUNK === CHUNK - 1 || i === c - 1) to.push(k + 1);
    }
  }
  const chunks = from.length, cx = new Float32Array(chunks), cy = new Float32Array(chunks), cz = new Float32Array(chunks), cr = new Float32Array(chunks);
  for (let c = 0; c < chunks; c++) {
    let a = 0, b = 0, d = 0; const m = to[c]! - from[c]!; for (let i = from[c]!; i < to[c]!; i++) { a += x[i]!; b += y[i]!; d += z[i]!; }
    a /= m; b = b / m + 0.8; d /= m; let q = 0; for (let i = from[c]!; i < to[c]!; i++) q = Math.max(q, Math.hypot(x[i]! - a, y[i]! + 0.8 - b, z[i]! - d));
    cx[c] = a; cy[c] = b; cz[c] = d; cr[c] = q + 1.3;
  }
  const cell = (px: number, pz: number) => { const i = Math.floor((px - GX0) / G), j = Math.floor((pz - GZ0) / G); return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i; };
  const cellStart = new Int32Array(GW * GH + 1), cellItems = new Int32Array(n);
  for (let i = 0; i < n; i++) { const c = cell(x[i]!, z[i]!); if (c >= 0) cellStart[c + 1]!++; }
  for (let c = 0; c < GW * GH; c++) cellStart[c + 1]! += cellStart[c]!;
  const fill = cellStart.slice(); for (let i = 0; i < n; i++) { const c = cell(x[i]!, z[i]!); if (c >= 0) cellItems[fill[c]!++] = i; }
  return { n, x, y, z, yaw, s, look, sectionOf, start, count, first, chunks, cx, cy, cz, cr, chunkSection: Uint8Array.from(cs), chunkFrom: Int32Array.from(from), chunkTo: Int32Array.from(to), cell, cellStart, cellItems };
}
