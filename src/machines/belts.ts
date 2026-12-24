/** Belt shapes, automatic corners and side merges, and the path goods take over transport cells. */
import { MACHINES } from '@/content/machines';
import { PAL } from '@/shared/render';
import { STEP, portAt } from '@/shared/grid';
import type { Dir, Machine } from '@/shared/types';
import { BELT_TOP, type Kit, type ModelFn } from './kit';

/** Visibility bits of the straight belt. */
const ALWAYS = 1, L_SHUT = 2, L_OPEN = 4, R_SHUT = 8, R_OPEN = 16, TAIL = 32, HEAD = 64;
const RAIL = 0.74, RAIL_TOP = BELT_TOP + 0.1;

function legs(k: Kit, z: number): void {
  for (const s of [-1, 1]) k.box(s * 0.6, 0, z, 0.14, 0.3, 0.14, PAL.woodDark, { r: 0 });
  k.box(0, 0.12, z, 1.1, 0.08, 0.08, PAL.woodDark, { r: 0 });
}
export const beltStraight: ModelFn = (k) => {
  k.autoPorts = false;
  k.masked(ALWAYS, () => {
    k.box(0, BELT_TOP - 0.17, 0, 1.3, 0.15, 2, PAL.metal, { r: 0 });
    k.beltQuad([[-0.66, BELT_TOP, 1], [0.66, BELT_TOP, 1], [0.66, BELT_TOP, -1], [-0.66, BELT_TOP, -1]], [[-0.66, -1], [0.66, -1], [0.66, 1], [-0.66, 1]]);
    legs(k, 0.55);
  });
  for (const [s, shut, open] of [[-1, L_SHUT, L_OPEN], [1, R_SHUT, R_OPEN]] as const) {
    k.masked(shut, () => { k.box(s * RAIL, BELT_TOP - 0.2, 0, 0.16, 0.3, 1.99, PAL.wood, { r: 0.035 }); k.box(s * RAIL, RAIL_TOP - 0.004, 0, 0.07, 0.022, 1.99, 'trim', { r: 0 }); });
    k.masked(open, () => {
      for (const e of [-1, 1]) k.box(s * RAIL, BELT_TOP - 0.2, e * 0.86, 0.17, 0.32, 0.27, PAL.brass, { r: 0.035 });
      k.box(s * 0.82, BELT_TOP - 0.2, 0, 0.36, 0.17, 1.46, PAL.metal, { r: 0 });
      const a = s * 1, b = s * 0.62; // short feeder strip running inwards
      const p = s < 0 ? [[a, 0.66], [b, 0.66], [b, -0.66], [a, -0.66]] : [[b, 0.66], [a, 0.66], [a, -0.66], [b, -0.66]];
      k.beltQuad(p.map(([x, z]) => [x, BELT_TOP - 0.004, z]) as never, p.map(([x, z]) => [z, -Math.abs(x!)]) as never);
    });
  }
  k.masked(TAIL, () => { k.cyl(0, BELT_TOP - 0.085, 0.95, 0.09, 1.3, PAL.brass, { axis: 'x', seg: 8, bevel: 0 }); });
  k.masked(HEAD, () => { k.cyl(0, BELT_TOP - 0.085, -0.95, 0.09, 1.3, PAL.brass, { axis: 'x', seg: 8, bevel: 0 }); });
};
/** Goods come from the west (side = -1) or east (+1) and leave to the north. */
const corner = (side: -1 | 1): ModelFn => (k) => {
  k.autoPorts = false;
  const cx = side, cz = -1, N = 8, a0 = side < 0 ? 0 : Math.PI / 2, y = BELT_TOP;
  const at = (r: number, i: number): [number, number, number] => { const a = a0 + (i / N) * (Math.PI / 2); return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; };
  const uv = (p: [number, number, number]): [number, number] => [10 + Math.abs(p[0] - cx), p[2] - cz]; // the shader bends the chevrons in polar coordinates
  for (let i = 0; i < N; i++) { const q = [at(0.34, i + 1), at(1.66, i + 1), at(1.66, i), at(0.34, i)] as [number, number, number][]; k.beltQuad(q as never, q.map(uv)); }
  const sweep = (r0: number, r1: number, y0: number, y1: number, c: number | 'trim') => k.lathe(cx, 0, cz, [[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]], c, { start: a0, arc: Math.PI / 2, seg: 8 });
  sweep(0.34, 1.66, y - 0.17, y - 0.02, PAL.metal);
  for (const r of [1 - RAIL, 1 + RAIL]) { sweep(r - 0.08, r + 0.08, y - 0.2, RAIL_TOP, PAL.wood); sweep(r - 0.035, r + 0.035, RAIL_TOP, RAIL_TOP + 0.018, 'trim'); }
  for (const r of [1 - RAIL, 1 + RAIL]) for (const e of [0, N]) { const p = at(r, e); k.box(p[0] + (Math.abs(p[0] - cx) < 0.01 ? -side * 0.012 : 0), y - 0.2, p[2] + (Math.abs(p[2] - cz) < 0.01 ? 0.012 : 0), Math.abs(p[0] - cx) < 0.01 ? 0.02 : 0.16, 0.3, Math.abs(p[2] - cz) < 0.01 ? 0.02 : 0.16, PAL.wood, { r: 0 }); } // end caps
  k.box(-side * 0.35, 0, 0.35, 0.16, 0.3, 0.16, PAL.woodDark, { r: 0 }); k.box(side * 0.62, 0, -0.62, 0.14, 0.3, 0.14, PAL.woodDark, { r: 0 });
};
export const beltCornerW = corner(-1), beltCornerE = corner(1);

type Lookup = (x: number, y: number) => Machine | undefined;
/** Does machine n push goods into cell (x, y)? */
function feeds(n: Machine | undefined, x: number, y: number, get: (uid: number) => Machine | undefined): boolean {
  if (!n) return false;
  const def = MACHINES[n.def];
  if (n.def === 'tunnel' && n.link !== null) { const p = get(n.link), s = STEP[n.dir]!; if (p && (p.x - n.x) * s.x + (p.y - n.y) * s.y > 0) return false; }
  for (const p of def.outputs) { const q = portAt(def, n.x, n.y, n.dir, p); if (q.next.x === x && q.next.y === y) return true; }
  return false;
}
export interface BeltShape { shape: 0 | 1 | 2; mask: number }
/** shape 0 straight, 1 corner from the west, 2 corner from the east (relative to the belt's direction). */
export function beltShape(m: Machine, at: Lookup, get: (uid: number) => Machine | undefined, out: BeltShape): void {
  const side = (r: number) => { const s = STEP[(r + m.dir) % 4]!; return feeds(at(m.x + s.x, m.y + s.y), m.x, m.y, get); };
  const back = side(2), west = side(3), east = side(1), f = STEP[m.dir]!, next = at(m.x + f.x, m.y + f.y);
  out.shape = !back && west !== east ? (west ? 1 : 2) : 0;
  out.mask = out.shape ? 127 : ALWAYS | (west ? L_OPEN : L_SHUT) | (east ? R_OPEN : R_SHUT) | (back ? 0 : TAIL) | (next ? 0 : HEAD);
}

export interface Pose { x: number; y: number; z: number; yaw: number }
/** World pose of an item at t (0..1) on a one-cell transporter, relative to the cell centre. */
export function beltPose(kind: 'belt' | 'splitter' | 'merger' | 'tunnelIn' | 'tunnelOut', dir: Dir, from: Dir, t: number, o: Pose): void {
  const f = STEP[from]!, d = STEP[dir]!; o.y = 0;
  const straight = (from + 2) % 4 === dir || from === dir;
  if (kind === 'splitter') { const k = 1 - Math.min(1, t * 1.1); o.x = f.x * k; o.z = f.y * k; }
  else if (kind === 'merger') { if (t < 0.5) { const k = 1 - t * 2; o.x = f.x * k; o.z = f.y * k; } else { const k = t * 2 - 1; o.x = d.x * k; o.z = d.y * k; } }
  else if (straight) { const k = t * 2 - 1; o.x = d.x * k; o.z = d.y * k; }
  else { const a = t * Math.PI / 2, c = 1 - Math.sin(a), s = 1 - Math.cos(a); o.x = f.x * c + d.x * s; o.z = f.y * c + d.y * s; }
  if (kind === 'tunnelIn') o.y = -0.75 * Math.max(0, t - 0.3) * 1.4; else if (kind === 'tunnelOut') o.y = -0.75 * Math.max(0, 0.7 - t) * 1.4;
  // heading along the path; shortest way for corners
  const ya = -((from + 2) % 4) * Math.PI / 2, yb = -dir * Math.PI / 2; let dy = yb - ya; if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
  o.yaw = straight ? yb : ya + dy * t;
}
