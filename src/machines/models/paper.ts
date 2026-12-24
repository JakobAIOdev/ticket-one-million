import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { bump, clamp01, lerp, smooth, type Colour, type Kit, type ModelFn, type Part, type Surf, type V3 } from '../kit';

export const CREAM = tint(PAL.concrete, 0.35);
const DARK = 0x17151a;

// ---------- paper webs running over drums (also used by the presses) ----------
/** [u, y, radius, turn]: turn +1 = counter-clockwise in the (u, y) plane, -1 = clockwise; radius 0 for the two ends. */
type Drum = [number, number, number, number];
export class Web {
  readonly pts: number[] = []; // u, y, direction, length so far
  length = 0;
  /** axis 'x': drums lie along x and u = -z (the web travels north); 'z': drums lie along z and u = x. */
  constructor(readonly axis: 'x' | 'z', drums: Drum[]) {
    const dirs: number[] = [];
    for (let i = 0; i < drums.length - 1; i++) {
      const [u, y, r, s] = drums[i]!, [u2, y2, r2, s2] = drums[i + 1]!;
      dirs.push(Math.atan2(y2 - y, u2 - u) - Math.asin((s2 * r2 - s * r) / Math.hypot(u2 - u, y2 - y)));
    }
    drums.forEach(([u, y, r, s], i) => {
      const a = dirs[Math.max(0, i - 1)]!, b = dirs[Math.min(dirs.length - 1, i)]!;
      let turn = r ? b - a : 0; if (r) { while (turn * s < 0) turn += s * Math.PI * 2; while (turn * s > Math.PI * 2) turn -= s * Math.PI * 2; }
      const n = r ? Math.max(1, Math.ceil(Math.abs(turn) / 0.4)) : 0;
      for (let k = 0; k <= n; k++) { const d = a + (n ? (turn * k) / n : 0); this.add(u + s * r * Math.sin(d), y - s * r * Math.cos(d), r ? d : i ? a : b); }
    });
  }
  private add(u: number, y: number, d: number): void {
    const P = this.pts, n = P.length; if (n) this.length += Math.hypot(u - P[n - 4]!, y - P[n - 3]!);
    P.push(u, y, d, this.length);
  }
  /** Draws the paper, centred at `at` along the drum axis. */
  draw(k: Kit, at: number, width: number, color: Colour = PAL.paper): void {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], P = this.pts, T = 0.012, X = this.axis === 'x', h = width / 2;
    const vert = (i: number, side: number, w: number, nu: number, ny: number, nw: number) => {
      const d = P[i + 2]!, u = P[i]! - Math.sin(d) * T * side, y = P[i + 1]! + Math.cos(d) * T * side;
      if (X) { pos.push(at + w, y, -u); nor.push(nw, ny, -nu); } else { pos.push(u, y, at + w); nor.push(nu, ny, nw); }
      uv.push(w, P[i + 3]!);
    };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const quad = (v: [number, number, number, number, number, number][]) => {
      const s = pos.length; for (const q of [0, 1, 2, 0, 2, 3]) vert(...v[q]!);
      a.fromArray(pos, s); b.fromArray(pos, s + 3).sub(a); c.fromArray(pos, s + 6).sub(a); b.cross(c); c.fromArray(nor, s);
      if (b.dot(c) < 0) for (const A of [[pos, 3], [nor, 3], [uv, 2]] as [number[], number][]) for (const t of [0, 3]) for (let j = 0; j < A[1]; j++) { const o = (s / 3) * A[1], p = o + (t + 1) * A[1] + j, q = o + (t + 2) * A[1] + j, x = A[0][p]!; A[0][p] = A[0][q]!; A[0][q] = x; }
    };
    for (let i = 0; i + 4 < P.length; i += 4) {
      const j = i + 4; if (P[j + 3]! - P[i + 3]! < 1e-4) continue;
      const n0u = -Math.sin(P[i + 2]!), n0y = Math.cos(P[i + 2]!), n1u = -Math.sin(P[j + 2]!), n1y = Math.cos(P[j + 2]!);
      for (const s of [1, -1]) quad([[i, s, -h, n0u * s, n0y * s, 0], [i, s, h, n0u * s, n0y * s, 0], [j, s, h, n1u * s, n1y * s, 0], [j, s, -h, n1u * s, n1y * s, 0]]);
      for (const e of [-1, 1]) quad([[i, 1, h * e, 0, 0, e], [i, -1, h * e, 0, 0, e], [j, -1, h * e, 0, 0, e], [j, 1, h * e, 0, 0, e]]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    k.geo(g, 0, 0, 0, color, { surf: 'paper' });
  }
  /** A printed band that can travel along the web; modelled at the origin, moved by `move`. */
  band(k: Kit, at: number, width: number, len: number, color: Colour): Part {
    return k.part([0, 0, 0], () => { if (this.axis === 'x') k.box(at, -0.02, 0, width, 0.04, len, color, { r: 0, surf: 'paper' }); else k.box(0, -0.02, at, len, 0.04, width, color, { r: 0, surf: 'paper' }); });
  }
  /** f = 0..1 along the web, wraps around; the band shrinks away at both ends. */
  move(p: Part, f: number, from = 0): void {
    f -= Math.floor(f); const P = this.pts, L = this.length * (from + (1 - from) * f); let i = 0; while (i + 8 < P.length && P[i + 7]! < L) i += 4;
    const t = clamp01((L - P[i + 3]!) / Math.max(1e-4, P[i + 7]! - P[i + 3]!)), u = lerp(P[i]!, P[i + 4]!, t), y = lerp(P[i + 1]!, P[i + 5]!, t), d = lerp(P[i + 2]!, P[i + 6]!, t);
    p.y = y; if (this.axis === 'x') { p.z = -u; p.rx = d; p.sz = bump(0, 0.04, 0.96, 1, f); } else { p.x = u; p.rz = d; p.sx = bump(0, 0.04, 0.96, 1, f); }
  }
}
/** Plain cylinder without bevels, half the triangles of k.cyl; (x, y, z) is the centre. */
export function rod(k: Kit, axis: 'x' | 'y' | 'z', x: number, y: number, z: number, r: number, len: number, color: Colour, o: { seg?: number; surf?: Surf; r2?: number } = {}): void {
  const h = len / 2; k.lathe(x, y, z, [[0, -h], [r, -h], [o.r2 ?? r, h], [0, h]], color, { axis, seg: o.seg, surf: o.surf });
}
/** Drum with coloured end caps and spokes, so that its turning is visible. */
export function drum(k: Kit, axis: 'x' | 'z', x: number, y: number, z: number, r: number, len: number, color: Colour, cap: Colour, seg = 14): Part {
  return k.part([x, y, z], () => {
    rod(k, axis, x, y, z, r, len, color, { seg });
    for (const s of [-1, 1]) {
      const at = (d: number): V3 => (axis === 'x' ? [x + s * d, y, z] : [x, y, z + s * d]), c = at(len / 2 + 0.03), h = r * 1.5;
      rod(k, axis, ...c, r * 0.34, 0.12, cap, { seg: 8 });
      for (const q of [0, 1]) k.box(c[0], c[1] - (q ? h : 0.09) / 2, c[2], axis === 'x' ? 0.05 : q ? 0.09 : h, q ? h : 0.09, axis === 'z' ? 0.05 : q ? 0.09 : h, cap, { r: 0 });
    }
  });
}

/** Crumpled paper ball with flat facets. */
function crumple(k: Kit, x: number, y: number, z: number, r: number, seed: number, detail = 1): void {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), n = Math.sin(Math.round((X / r) * 50) * 12.9 + Math.round((Y / r) * 50) * 78.2 + Math.round((Z / r) * 50) * 37.7 + seed) * 43758.5, f = 0.8 + 0.34 * (n - Math.floor(n));
    p.setXYZ(i, X * f, Y * f, Z * f);
  }
  g.deleteAttribute('normal'); g.computeVertexNormals(); k.geo(g, x, y, z, seed % 3 === 1 ? 0xf1e6cb : PAL.paper, { surf: 'paper' });
}

const wasteBin: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.1);
  const Z = 0.2;
  // slatted basket
  rod(k, 'y', 0, 0.45, Z, 0.46, 0.7, PAL.woodDark, { r2: 0.6, seg: 12 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(Math.sin(a) * 0.59, 0.1, Z + Math.cos(a) * 0.59, 0.19, 0.76, 0.06, PAL.wood, { r: 0, rot: [0.18 * Math.cos(a), 0, -0.18 * Math.sin(a)] }); }
  k.ring(0, 0.88, Z, 0.68, 0.06, 'trim', { seg: 18, tube: 5 }); k.ring(0, 0.2, Z, 0.54, 0.045, 'trim', { seg: 12, tube: 4 });
  // the basketball hoop over the outlet
  k.box(0, 1.08, -0.88, 0.14, 0.5, 0.08, PAL.woodDark, { r: 0 });
  k.box(0, 1.5, -0.9, 0.95, 0.62, 0.08, PAL.officeBlue, { r: 0.03 }); k.decal('target', 0, 1.83, -0.855, 0.46, 0.46, PAL.officeBlue);
  k.box(0, 1.07, -0.7, 0.5, 0.02, 0.36, DARK, { r: 0 });
  const hoop = k.part([0, 1.5, -0.86], () => k.ring(0, 1.5, -0.62, 0.23, 0.035, PAL.stampRed, { seg: 10, tube: 4 }));
  k.lvl(3, 5, () => k.box(0, 2.1, -0.9, 1.05, 0.1, 0.12, 'trim', { r: 0.02 }));
  k.lvl(5, 5, () => { for (const x of [-0.36, 0, 0.36]) k.cyl(x, 2.2, -0.9, 0.09, 0.2, PAL.gold, { r2: 0, seg: 6 }); });
  const heap = k.part([0, 0.85, Z], () => { crumple(k, 0.02, 0.86, Z, 0.36, 2, 1); crumple(k, -0.36, 0.92, Z + 0.12, 0.22, 4, 0); crumple(k, 0.08, 0.94, Z - 0.38, 0.22, 5, 0); });
  const b1 = k.part([0.32, 0.95, Z + 0.24], () => crumple(k, 0.32, 1.0, Z + 0.24, 0.24, 1));
  const b2 = k.part([-0.18, 0.95, Z + 0.32], () => crumple(k, -0.16, 1.06, Z + 0.3, 0.2, 3));
  const fly = k.part([0, 1.24, Z], () => crumple(k, 0, 1.24, Z, 0.19, 6));
  crumple(k, 0.72, 0.2, 0.74, 0.13, 7, 0);
  k.lamp(-0.76, 0.1, 0.76, 0.07); k.plaque(0, 0.5, Z + 0.64);
  k.pickHeight = 1.7;
  return (a) => {
    const p = a.p, w = bump(0.25, 0.5, 0.52, 0.62, p) * a.run + a.mem[3]!, j = Math.sin(a.time * 38) * w;
    heap.sy = 1 + 0.1 * j; heap.rz = j * 0.05; b1.y = Math.abs(j) * 0.07; b1.rx = j * 0.2; b2.y = Math.abs(Math.sin(a.time * 31)) * w * 0.09; b2.rz = -j * 0.25;
    // crouch, jump, drop through the hoop
    if (p < 0.55) { const g = smooth(0.02, 0.3, p); fly.s = g; fly.sy = g * (1 - 0.25 * w); fly.y = -0.14 * w; }
    else { const f = clamp01((p - 0.55) / 0.4), z = Math.min(1, f / 0.72), y = 1.24 + 3.5 * f - 4.35 * f * f; fly.z = (-0.62 - Z) * z; fly.y = Math.max(-0.3, y - 1.24); fly.rx = -f * 9; fly.s = 1 - smooth(0.93, 1, f); }
    hoop.rx = Math.sin((p - 0.86) * 60) * 0.18 * bump(0.85, 0.87, 0.87, 1, p);
    if (a.hit(0.55) && a.run > 0.5) a.emit('paper', 0, 1.2, Z, 2);
  };
};

const _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _e = new THREE.Euler();
/** Sheets sitting like big leaves on a round crown. */
function leaves(k: Kit, c: V3, r: number, n: number, off: number, size: number, color: (i: number) => Colour): void {
  for (let i = 0; i < n; i++) {
    const y = 0.95 - ((i + 0.5) / n) * 1.45, s = Math.sqrt(Math.max(0, 1 - y * y)), a = (i + off) * 2.39996; _n.set(Math.cos(a) * s, y, Math.sin(a) * s);
    _q.setFromAxisAngle(_y, Math.PI / 2 - a).premultiply(new THREE.Quaternion().setFromUnitVectors(_y, _n)); _q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.4)); _e.setFromQuaternion(_q);
    k.box(c[0] + _n.x * r, c[1] + _n.y * r * 0.85 - 0.015, c[2] + _n.z * r, size * 0.74, 0.03, size, color(i), { r: 0, rot: [_e.x, _e.y, _e.z], surf: 'paper' });
  }
}
const paperTree: ModelFn = (k) => {
  k.base();
  const X = 0.4, Z = 0.35;
  k.lathe(X, 0.12, Z, [[0.72, 0], [0.86, 0.06], [1.08, 0.66], [1.2, 0.7], [1.2, 0.9], [1.03, 0.9], [1.0, 0.76], [0, 0.8]], PAL.terracotta, { seg: 18 });
  k.ring(X, 0.36, Z, 0.95, 0.055, 'trim', { seg: 18, tube: 4 }); rod(k, 'y', X, 0.89, Z, 1.0, 0.07, PAL.woodDark, { seg: 14 });
  k.pipe([[X + 0.05, 0.8, Z], [X - 0.12, 1.4, Z], [X + 0.1, 2.0, Z - 0.05], [X, 2.7, Z]], 0.19, PAL.wood, { seg: 8, steps: 8 });
  k.pipe([[X - 0.05, 1.5, Z], [X - 0.6, 1.95, Z - 0.1], [X - 0.95, 2.3, Z - 0.25]], 0.11, PAL.wood, { seg: 6, steps: 5 }); k.pipe([[X, 1.65, Z], [X + 0.5, 2.0, Z + 0.15], [X + 0.75, 2.35, Z + 0.3]], 0.11, PAL.wood, { seg: 6, steps: 5 });
  const C: [V3, number][] = [[[X - 0.98, 2.5, Z - 0.35], 0.74], [[X + 0.84, 2.45, Z + 0.25], 0.72], [[X - 0.12, 2.4, Z + 0.85], 0.66], [[X + 0.05, 3.2, Z - 0.05], 0.88]];
  const crown = C.map(([c, r], j) => k.part([X, 1.9, Z], () => {
    k.ball(c[0], c[1], c[2], r * 0.92, j % 2 ? PAL.leaf : PAL.leafDark, { seg: 10, scale: [1, 0.85, 1] });
    leaves(k, c, r, 11, j * 3, 0.64, (i) => (i % 5 === 4 ? 0xf1e6cb : PAL.paper));
    for (let l = 2; l <= 5; l++) k.lvl(l, 5, () => leaves(k, c, r * (1.02 + l * 0.045), l < 4 ? 3 : 4, j * 5 + l * 7.3, 0.58, () => (l > 3 ? PAL.gold : l === 3 ? PAL.leaf : PAL.paper)));
  }));
  k.lvl(5, 5, () => { k.plate(X + 0.05, 4.2, Z, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.14 : 0.32; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number]; }), 0.1, PAL.gold); });
  // chute into the outlet
  k.box(-1, 0.12, -1.22, 1.36, 0.86, 0.56, CREAM); k.box(-1, 0.96, -1.22, 1.44, 0.08, 0.62, 'trim', { r: 0.02 }); k.box(-1, 1.03, -1.24, 0.95, 0.02, 0.22, DARK, { r: 0 });
  k.box(-1, 1.33, -0.62, 1.0, 0.07, 1.2, PAL.wood, { rot: [0.5, 0, 0], r: 0.02 }); for (const s of [-1, 1]) k.box(-1 + s * 0.52, 1.33, -0.62, 0.08, 0.2, 1.2, PAL.brass, { rot: [0.5, 0, 0], r: 0.02 });
  k.box(-1, 0.12, -0.2, 0.14, 1.36, 0.14, PAL.woodDark, { r: 0 });
  const grow = k.part([-1, 2.2, -0.42], () => k.box(-1, 1.74, -0.42, 0.62, 0.03, 0.82, PAL.paper, { r: 0, surf: 'paper', rot: [Math.PI / 2, 0, 0] }));
  k.lamp(1.68, 0.14, 1.68); k.plaque(X, 0.5, Z + 1.17);
  return (a) => {
    const p = a.p, sway = Math.sin(a.time * 0.9 + a.seed * 6);
    for (let i = 0; i < 4; i++) { const c = crown[i]!, w = Math.sin(a.time * 1.3 + i * 1.9 + a.seed * 6); c.rz = sway * 0.018 + w * 0.02; c.rx = Math.cos(a.time * 1.1 + i * 2.3) * 0.02; c.sx = c.sz = 1 + 0.015 * w + 0.04 * a.pulse; c.sy = 1 + 0.05 * bump(0.45, 0.55, 0.57, 0.75, p) * a.run; }
    if (p < 0.55) { grow.s = 0.12 + 0.88 * smooth(0, 0.42, p); grow.rz = Math.sin(a.time * 5) * 0.12 * smooth(0.3, 0.5, p); }
    else { // let go, flutter, slide down the chute
      const f = smooth(0.55, 0.72, p), g = smooth(0.7, 0.98, p); grow.rx = lerp(0, -Math.PI / 2 + 0.5, f); grow.y = lerp(0, -0.62, f) - g * 0.62; grow.z = lerp(0, 0.36, f) - g * 1.02;
      grow.rz = Math.sin(p * 50) * 0.3 * f * (1 - g); grow.sy = 1 - smooth(0.88, 0.99, p); grow.sx = 1;
    }
    if (a.hit(0.56) && a.run > 0.5) a.emit('leaf', -0.9, 2.1, -0.3, 2); if (a.level >= 4 && a.chance(0.6 * a.run)) a.emit('star', X, 3.2, Z, 1);
  };
};

const paperMill: ModelFn = (k) => {
  k.base();
  // cutter house above the outlet
  k.box(-0.7, 0.14, -0.62, 3.0, 1.34, 1.72, CREAM); k.box(-0.7, 1.46, -0.62, 3.16, 0.14, 1.88, 'trim', { r: 0.04 });
  k.box(-0.7, 0.14, -0.62, 3.08, 0.3, 1.8, PAL.terracotta, { r: 0.03 });
  k.box(0.35, 1.58, -0.12, 0.85, 0.34, 1.0, PAL.officeBlue); k.box(0.6, 1.9, -0.12, 0.34, 0.03, 0.8, DARK, { r: 0 });
  for (const [x, h] of [[-1.75, 0.95], [-1.05, 0.65]] as const) { k.cyl(x, 1.58, -0.85, 0.24, h, PAL.terracotta, { r2: 0.2 }); k.ring(x, 1.58 + h, -0.85, 0.2, 0.06, PAL.brass, { seg: 12, tube: 4 }); }
  k.lvl(3, 5, () => { k.cyl(-0.4, 1.58, -0.95, 0.2, 1.1, 'trim'); k.ring(-0.4, 2.68, -0.95, 0.2, 0.06, PAL.gold, { seg: 12, tube: 4 }); });
  k.lvl(4, 5, () => { k.box(0.35, 1.92, -0.45, 0.5, 0.3, 0.2, 'trim'); });
  k.lvl(5, 5, () => { k.cyl(-1.75, 2.5, -0.85, 0.34, 0.28, PAL.gold, { r2: 0.02 }); k.ball(-1.75, 2.84, -0.85, 0.09, PAL.gold); });
  // water wheel in its trough
  const wx = -1.45, wy = 1.62, wz = 0.98, R = 1.36;
  k.box(wx, 0.14, 1.46, 2.8, 0.44, 0.12, PAL.wood); k.box(wx, 0.14, 0.42, 2.8, 0.44, 0.12, PAL.wood); for (const s of [-1, 1]) k.box(wx + s * 1.38, 0.14, 0.94, 0.12, 0.5, 1.14, PAL.woodDark);
  k.box(wx, 0.2, 0.94, 2.66, 0.24, 0.96, PAL.water, { r: 0, surf: 'glass' });
  k.box(wx, 0.14, 1.6, 0.26, 1.62, 0.16, PAL.officeBlue, { taper: [0.7, 1] });
  const wheel = k.part([wx, wy, wz], () => {
    for (const s of [-1, 1]) {
      const z = wz + s * 0.33; k.ring(wx, wy, z, R - 0.09, 0.085, s > 0 ? 'trim' : PAL.wood, { axis: 'z', seg: 22, tube: 5 });
      for (let i = 0; i < 4; i++) k.box(wx, wy - 0.07, z, R * 2 - 0.2, 0.14, 0.08, PAL.wood, { r: 0, rot: [0, 0, (i * Math.PI) / 4] });
    }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(wx + Math.cos(a) * (R - 0.14), wy + Math.sin(a) * (R - 0.14) - 0.035, wz, 0.42, 0.07, 0.62, i % 3 ? PAL.woodDark : PAL.terracotta, { r: 0, rot: [0, 0, a + 0.25] }); }
    k.cyl(wx, wy, wz, 0.24, 0.98, PAL.brass, { axis: 'z', seg: 12 });
  });
  // pulp vat, drums and web
  k.box(1.98, 0.14, 0.35, 1.84, 0.62, 1.96, PAL.wood); k.box(1.98, 0.3, 0.35, 1.9, 0.1, 2.02, 'trim', { r: 0.02 }); k.box(1.98, 0.755, 0.35, 1.6, 0.02, 1.7, 0xf1e6cb, { r: 0, surf: 'paint' });
  const web = new Web('z', [[2.52, 0.74, 0, 0], [2.12, 1.62, 0.4, 1], [1.42, 1.28, 0.3, -1], [0.98, 2.25, 0.42, 1], [0.58, 1.9, 0, 0]]); web.draw(k, 0.02 + 0.12, 1.1);
  const zc = 0.14, d1 = drum(k, 'z', 2.12, 1.62, zc, 0.385, 1.4, PAL.terracotta, PAL.brass), d2 = drum(k, 'z', 1.42, 1.28, zc, 0.285, 1.4, PAL.wood, PAL.brass, 12), d3 = drum(k, 'z', 0.98, 2.25, zc, 0.405, 1.4, PAL.officeBlue, PAL.brass);
  for (const z of [zc - 0.86, zc + 0.86]) for (const [x, y] of [[2.12, 1.62], [0.98, 2.25]] as const) k.box(x, 0.7, z, 0.2, y - 0.6, 0.12, PAL.woodDark, { r: 0.03 });
  const bands = [0, 1, 2, 3].map(() => web.band(k, zc, 1.0, 0.1, PAL.water)), bub = [0, 1, 2].map((i) => k.part([1.4 + i * 0.35, 0.76, 1.02 - (i % 2) * 0.12], () => k.ball(1.4 + i * 0.35, 0.76, 1.02 - (i % 2) * 0.12, 0.15, PAL.paper, { seg: 8 })));
  k.lamp(0.85, 1.92, -0.45); k.plaque(1.98, 0.56, 1.34);
  return (a) => {
    const v = a.t * 1.1; wheel.rz = a.t * 0.9; d1.rz = v / 0.4; d2.rz = -v / 0.3; d3.rz = v / 0.42;
    for (let i = 0; i < 4; i++) web.move(bands[i]!, v / web.length + i / 4);
    for (let i = 0; i < 3; i++) { const f = (a.time * 0.7 + i * 0.37 + a.seed) % 1; bub[i]!.s = f < 0.85 ? f * 1.15 * (0.4 + 0.6 * a.run) : 0; }
    if (a.chance(2.5 * a.run)) a.emit('steam', -1.75, 2.65, -0.85, 1); if (a.chance(1.6 * a.run)) a.emit('steam', -1.05, 2.35, -0.85, 1); if (a.chance(3 * a.run)) a.emit('drop', wx - 1.0, 0.8, wz, 1);
  };
};

const pulpPlant: ModelFn = (k) => {
  k.base();
  const tank = (x: number, z: number, r: number, h: number, c: Colour, seg: number) => {
    k.lathe(x, 0.14, z, [[r * 1.04, 0], [r * 1.04, 0.22], [r, 0.26], [r, h - 0.12], [r * 1.05, h - 0.08], [r * 1.05, h + 0.08], [r * 0.9, h + 0.08], [r * 0.9, h - 0.22], [0, h - 0.22]], c, { seg });
    for (const f of [0.34, 0.68]) k.ring(x, 0.14 + h * f, z, r + 0.01, 0.07, 'trim', { seg, tube: 4 });
    rod(k, 'y', x, h - 0.07, z, r * 0.92, 0.06, 0xf1e6cb, { seg, surf: 'paint' });
  };
  tank(1.75, 0.55, 1.95, 2.35, CREAM, 28); tank(-2.6, 1.35, 1.2, 1.9, PAL.terracotta, 22);
  // gantry with the big mixer
  const mx = 1.75, mz = 0.55;
  for (const s of [-1, 1]) k.box(mx + s * 2.0, 0.14, mz, 0.26, 3.3, 0.44, PAL.officeBlue, { taper: [1, 0.8] });
  k.box(mx, 3.4, mz, 4.3, 0.34, 0.5, PAL.officeBlue); k.box(mx, 3.72, mz, 1.0, 0.42, 0.72, PAL.stampRed); k.box(mx, 4.12, mz, 1.1, 0.08, 0.82, 'trim', { r: 0.02 });
  k.decal('a38', mx - 1.35, 3.57, mz + 0.262, 0.5, 0.3, PAL.officeBlue); k.decal('warn', mx + 1.35, 3.57, mz + 0.262, 0.28, 0.28, PAL.officeBlue);
  const mixer = k.part([mx, 2.3, mz], () => {
    k.cyl(mx, 2.1, mz, 0.15, 1.35, PAL.brass, { seg: 10 });
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); k.box(mx + c * 0.8, 2.62, mz + s * 0.8, 1.55, 0.14, 0.16, PAL.woodDark, { rot: [0, -a, 0], r: 0.03 }); k.box(mx + c * 1.3, 2.05, mz + s * 1.3, 0.5, 0.72, 0.1, i % 2 ? PAL.brass : PAL.terracotta, { rot: [0, -a, 0], r: 0.03 }); }
  });
  const bub: Part[] = []; for (const [x, y, z, r] of [[2.75, 2.28, 1.2, 0.32], [0.95, 2.28, 1.35, 0.27], [1.7, 2.28, -0.7, 0.3], [-2.9, 1.83, 1.7, 0.26], [-2.2, 1.83, 1.1, 0.22], [-2.8, 1.83, 0.75, 0.2]] as const) bub.push(k.part([x, y, z], () => k.ball(x, y, z, r, PAL.paper, { seg: 9 })));
  // brick chimney
  k.box(3.05, 0.14, -2.15, 1.4, 0.8, 1.3, PAL.concrete); k.cyl(3.05, 0.9, -2.15, 0.52, 3.35, PAL.terracotta, { r2: 0.38, seg: 16 });
  for (const [y, r] of [[1.7, 0.5], [2.9, 0.45]] as const) k.ring(3.05, y, -2.15, r, 0.05, PAL.paper, { seg: 16, tube: 4 }); k.cyl(3.05, 4.2, -2.15, 0.48, 0.24, 'trim', { seg: 16 });
  k.lvl(3, 5, () => { k.cyl(2.0, 0.14, -2.3, 0.36, 3.1, PAL.terracotta, { r2: 0.28 }); k.cyl(2.0, 3.2, -2.3, 0.36, 0.2, 'trim'); });
  k.lvl(4, 5, () => { k.ring(-2.6, 2.06, 1.35, 1.2, 0.1, PAL.gold, { seg: 22, tube: 5 }); for (const s of [-1, 1]) { k.cyl(mx + s * 2.0, 3.74, mz, 0.05, 0.8, PAL.brass); k.plate(mx + s * 2.0 + 0.32, 4.34, mz, [[-0.28, -0.2], [0.3, 0], [-0.28, 0.2]], 0.05, PAL.stampRed); } });
  k.lvl(5, 5, () => { k.lathe(mx, 4.2, mz, [[0.42, 0], [0.5, 0.34], [0.42, 0.3], [0.36, 0.05], [0, 0.05]], PAL.gold, { seg: 12 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.ball(mx + Math.cos(a) * 0.47, 4.58, mz + Math.sin(a) * 0.47, 0.09, PAL.gold, { seg: 6 }); } });
  // pipes
  k.pipe([[-2.6, 1.2, 0.3], [-2.6, 1.2, -0.7], [-2.6, 2.7, -0.7], [-1.9, 2.7, -0.7]], 0.17, PAL.brass, { straight: true, steps: 9 });
  k.pipe([[-1.6, 0.62, 1.75], [-0.9, 0.62, 1.9], [-0.1, 0.62, 1.3]], 0.2, PAL.brass, { steps: 6 }); k.ring(-0.85, 0.62, 1.88, 0.22, 0.07, PAL.stampRed, { axis: 'x', seg: 12, tube: 5 });
  k.pipe([[2.2, 1.9, -1.2], [2.6, 1.9, -1.7], [3.05, 1.7, -1.95]], 0.18, PAL.brass, { steps: 6 });
  // drying frame: the web climbs out of the vat and runs down to the outlet
  k.box(-1, 0.14, -1.1, 1.7, 0.9, 1.0, PAL.wood); k.box(-1, 1.0, -1.1, 1.78, 0.1, 1.08, 'trim', { r: 0.03 });
  k.box(-1, 0.14, -2.2, 1.5, 0.96, 0.66, CREAM); k.box(-1, 1.09, -2.2, 1.2, 0.02, 0.3, DARK, { r: 0 });
  const web = new Web('x', [[0.72, 1.06, 0, 0], [1.05, 3.05, 0.42, -1], [1.62, 2.0, 0.28, 1], [2.05, 2.65, 0.3, -1], [2.2, 1.08, 0, 0]]); web.draw(k, -1, 1.15);
  const D = [drum(k, 'x', -1, 3.05, -1.05, 0.405, 1.36, PAL.officeBlue, PAL.brass, 16), drum(k, 'x', -1, 2.0, -1.62, 0.265, 1.36, PAL.wood, PAL.brass, 12), drum(k, 'x', -1, 2.65, -2.05, 0.285, 1.36, PAL.terracotta, PAL.brass, 12)];
  for (const s of [-1, 1]) { k.box(-1 + s * 0.84, 0.14, -1.05, 0.14, 3.05, 0.26, PAL.woodDark); k.box(-1 + s * 0.84, 0.14, -2.05, 0.14, 2.65, 0.22, PAL.woodDark); k.box(-1 + s * 0.84, 1.9, -1.55, 0.12, 0.2, 1.1, PAL.woodDark, { r: 0 }); }
  const bands = [0, 1, 2, 3, 4].map(() => web.band(k, -1, 1.05, 0.12, PAL.water));
  // control desk
  k.box(-0.85, 0.14, 2.4, 0.85, 0.85, 0.5, PAL.officeBlue); k.box(-0.85, 0.96, 2.36, 0.95, 0.1, 0.62, PAL.wood, { rot: [0.35, 0, 0] }); k.decal('keys', -0.95, 1.08, 2.4, 0.5, 0.36, PAL.officeBlueDark, { rot: [-Math.PI / 2 + 0.35, 0, 0] });
  k.decal('gauge', -2.6, 1.2, 2.56, 0.5, 0.5, PAL.terracotta);
  k.lamp(-0.55, 1.02, 2.25, 0.1); k.plaque(-0.85, 0.62, 2.67); k.pickHeight = 4;
  return (a) => {
    const v = a.t * 1.6; mixer.ry = -a.t * 1.1; D[0]!.rx = -v / 0.42; D[1]!.rx = v / 0.28; D[2]!.rx = -v / 0.3;
    for (let i = 0; i < 5; i++) web.move(bands[i]!, v / web.length + i / 5);
    for (let i = 0; i < 6; i++) { const f = (a.time * (0.5 + i * 0.05) + i * 0.29 + a.seed) % 1; bub[i]!.s = f < 0.88 ? Math.sqrt(f) * (0.35 + 0.75 * a.run) : 0; }
    if (a.chance(4 * a.run)) a.emit('steam', 3.05, 4.5, -2.15, 1, 0, 0.6, 0); if (a.level > 2 && a.chance(2.5 * a.run)) a.emit('steam', 2.0, 3.5, -2.3, 1);
    if (a.chance(1.5 * a.run)) a.emit('steam', -2.6, 2.1, 1.35, 1); if (a.chance(1.2 * a.run)) a.emit('drop', mx, 2.5, mz + 1, 2);
  };
};

export const paperModels: Partial<Record<MachineId, ModelFn>> = { wasteBin, paperTree, paperMill, pulpPlant };
