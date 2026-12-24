import { PAL, tint } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { createPersonGeometry, randomLook, type PersonLook } from '@/crowd/person';
import * as THREE from 'three';
import { bump, slam, smooth, type Anim, type AnimateFn, type Kit, type ModelFn, type Part, type PersonOpt, type PersonParts } from '../kit';
import { lowPort, rubberStamp } from './stamp';

/**
 * Counters are designed with their window towards +Z and then turned half a circle: customers come from the north, goods
 * enter through the south ports behind the clerk. Bakes the turn into everything drawn so far; `south` then adds what
 * belongs to the service side in ordinary model space. Particles in the animation must use model space (x and z negated).
 */
function faceNorth(k: Kit, fn: AnimateFn, south: () => void): AnimateFn {
  const raw = k as unknown as { pos: number[]; nor: number[]; occ: { inv: THREE.Matrix4 }[] }, turn = new THREE.Matrix4().makeRotationY(Math.PI);
  for (const l of [raw.pos, raw.nor]) for (let i = 0; i < l.length; i += 3) { l[i] = -l[i]!; l[i + 2] = -l[i + 2]!; }
  for (const o of raw.occ) o.inv.multiply(turn);
  for (const p of k.parts as { px: number; pz: number }[]) { p.px = -p.px; p.pz = -p.pz; }
  for (const q of k.slots) { q.x = -q.x; q.z = -q.z; q.dx = -q.dx; q.dz = -q.dz; q.yaw += Math.PI; }
  const parts = k.parts.slice(1); south();
  return (a) => { fn(a); for (let i = 0; i < parts.length; i++) { const p = parts[i]!; p.x = -p.x; p.z = -p.z; p.rx = -p.rx; p.rz = -p.rz; } };
}
interface Clerk extends PersonParts { stamp: Part }
/** Clerk looking south with a hand stamp in the right hand (their right = -X). */
function clerk(k: Kit, x: number, y: number, z: number, o: PersonOpt = {}): Clerk {
  const p = o.detail === 'mid' ? lightPerson(k, x, y, z, o.seed ?? 1, o.look ?? {}, 0) : k.person(x, y, z, o);
  return withStamp(k, p, o.detail === 'mid' ? 6 : 8);
}
/** Mid-detail colleague (ry = 0 or PI) with simple round hands; triangles entirely below `cut` (hidden by a desk) are dropped. */
export function lightPerson(k: Kit, x: number, y: number, z: number, seed: number, l: Partial<PersonLook>, cut: number, ry = 0): PersonParts {
  const look: PersonLook = { ...randomLook(seed), hat: 'visor', cloth: PAL.officeBlue, hatColor: PAL.stampRed, trim: 0xefe3c4, glasses: 'round', bag: 'none', height: 1, girth: 1, ...l };
  const raw = createPersonGeometry(look, 'mid', { hands: false }), g = raw.index ? raw.toNonIndexed() : raw, P = g.getAttribute('position'), keep: number[] = [];
  for (let i = 0; i < P.count; i += 3) if (Math.max(P.getY(i), P.getY(i + 1), P.getY(i + 2)) > cut) keep.push(i, i + 1, i + 2);
  g.setIndex(keep);
  const body = k.part([x, y, z], () => k.geo(g, x, y, z, 0xffffff, { surf: 'skin', rot: [0, ry, 0] })), f = Math.cos(ry);
  const hand = (e: number, s = e * f) => k.part([x + s * 0.43, y + 0.66, z + 0.1 * f], () => k.ball(x + s * 0.43, y + 0.66, z + 0.1 * f, 0.1, look.skin, { seg: 6, surf: 'skin', scale: [0.9, 1.1, 1] }), body);
  return { body, handL: hand(1), handR: hand(-1) };
}
function withStamp(k: Kit, p: PersonParts, seg: number): Clerk {
  const h = p.handR;
  const stamp = k.part([h.px, h.py, h.pz], () => {
    const X = h.px, Y = h.py, Z = h.pz + 0.03;
    k.cyl(X, Y - 0.33, Z, 0.15, 0.05, PAL.stampRed, { seg, bevel: 0 }); k.cyl(X, Y - 0.28, Z, 0.17, 0.14, PAL.wood, { r2: 0.08, seg, bevel: 0 }); k.cyl(X, Y - 0.14, Z, 0.045, 0.2, PAL.woodDark, { seg: 5, bevel: 0 });
  }, h);
  return { ...p, stamp };
}
/** Stamping loop on a desk `up` metres above the resting hands; joy (0..1) throws both hands into the air. */
function work(c: Clerk, p: number, run: number, joy: number, time: number, up: number, reach = 0.34): void {
  const h = slam(p, 0.6) * run, hit = bump(0.62, 0.68, 0.72, 0.86, p) * run, j = joy * joy * (3 - 2 * joy), w = 1 - j;
  c.handR.x = 0.16 * w; c.handR.y = (up + 0.33 + h * 0.42) * w + j * 1.05; c.handR.z = reach * w; c.handR.rx = -h * 0.35 * w; c.handR.rz = -j * 0.5;
  c.handL.x = -0.14 * w + Math.sin(p * Math.PI * 2) * 0.05 * run; c.handL.y = (up + 0.05 + bump(0.05, 0.15, 0.2, 0.35, p) * 0.12 * run) * w + j * 1.05; c.handL.z = (reach + 0.04 - bump(0.05, 0.2, 0.25, 0.45, p) * 0.14 * run) * w; c.handL.rz = j * 0.5;
  c.body.rx = (0.05 + hit * 0.13) * w - j * 0.07; c.body.sy = 1 - hit * 0.05 + j * 0.05 + Math.sin(time * 2.1) * 0.008; c.body.y = j * 0.12;
  c.body.ry = Math.sin(time * 0.6) * 0.3 * (1 - run); c.body.rz = Math.sin(time * 0.9) * 0.03;
}
function bell(k: Kit, x: number, y: number, z: number, s = 1): Part {
  k.cyl(x, y, z, 0.19 * s, 0.05, PAL.woodDark, { seg: 12, bevel: 0 });
  return k.part([x, y + 0.05, z], () => { k.lathe(x, y + 0.05, z, [[0.16 * s, 0], [0.15 * s, 0.07 * s], [0.09 * s, 0.14 * s], [0, 0.16 * s]], PAL.brass, { seg: 12 }); k.cyl(x, y + 0.05 + 0.15 * s, z, 0.03 * s, 0.06 * s, PAL.stampRed, { seg: 6, bevel: 0 }); });
}
function ding(b: Part, a: Anim): void { b.rz = Math.sin(a.time * 60) * 0.12 * a.pulse; b.sy = 1 - 0.25 * smooth(0.8, 1, a.pulse); }
/** Flap of a number display: both sides carry a digit, half a turn per flip. */
const DIG = ['one', 'two', 'three'] as const;
function flap(k: Kit, x: number, y: number, z: number, w: number, h: number, i: number): Part {
  return k.part([x, y, z], () => {
    k.box(x, y - h / 2, z, w, h, 0.05, PAL.paper, { r: 0, surf: 'paint' });
    k.decal(DIG[i % 3]!, x, y, z + 0.031, w * 0.92, h * 0.94, PAL.paper); k.decal(DIG[(i + 1) % 3]!, x, y, z - 0.031, w * 0.92, h * 0.94, PAL.paper, { rot: [Math.PI, 0, 0] });
  });
}
/** Counts finished cycles in mem[slot]; turn = eased half turns for flap i. */
function count(a: Anim, slot = 1): void { if (a.hit(0.7) && a.run > 0.3) a.mem[slot] = (a.mem[slot]! + 1) % 64; }
function flip(f: Part, a: Anim, every: number, slot = 1): void {
  const n = a.mem[slot]!, k = Math.floor(n / every), fresh = n % every === 0 ? smooth(0.7, 0.95, a.p >= 0.7 ? a.p : 1) : 1; f.rx = Math.PI * (k - 1 + fresh);
}
/** Striped awning sloping down towards +Z. */
function awning(k: Kit, x: number, y: number, z: number, w: number, d: number, n: number, a: number, b: number = PAL.paper): void {
  const s = w / n, t = 0.42, len = d / Math.cos(t);
  for (let i = 0; i < n; i++) { const c = i % 2 ? b : a, px = x - w / 2 + s * (i + 0.5); k.box(px, y, z, s, 0.06, len, c, { r: 0, rot: [t, 0, 0], surf: 'fabric' }); k.box(px, y - Math.sin(t) * len / 2 - 0.17, z + d / 2 - 0.02, s, 0.2, 0.05, c, { r: 0, surf: 'fabric' }); }
}
function crown(k: Kit, x: number, y: number, z: number, s: number): void { k.plate(x, y, z, [[-0.4 * s, 0], [0.4 * s, 0], [0.5 * s, 0.42 * s], [0.22 * s, 0.2 * s], [0, 0.55 * s], [-0.22 * s, 0.2 * s], [-0.5 * s, 0.42 * s]], 0.09, PAL.gold); }

const foldingTable: ModelFn = (k) => {
  k.autoPorts = false; const T = 0.85;
  k.box(1, T - 0.09, -0.66, 1.66, 0.07, 0.58, 'trim', { r: 0.02 }); k.box(1, T - 0.02, -0.68, 1.6, 0.025, 0.5, PAL.sage, { r: 0, surf: 'fabric' });
  // table: bent tube legs, checked cloth hanging over the front
  for (const x of [-1.86, 1.86]) { k.pipe([[x, 0, -0.42], [x, 0.76, -0.1]], 0.045, PAL.metal, { straight: true }); k.pipe([[x, 0, 0.72], [x, 0.76, 0.35]], 0.045, PAL.metal, { straight: true }); }
  k.box(0, T - 0.09, 0.24, 3.94, 0.07, 1.42, 'trim', { r: 0.02 });
  k.box(0.0, T - 0.02, 0.24, 3.86, 0.025, 1.4, PAL.sage, { r: 0, surf: 'fabric' });
  for (let i = 0; i < 11; i++) k.box(-1.75 + i * 0.35, T - 0.52, 0.955, 0.35, 0.51, 0.03, i % 2 ? PAL.paper : PAL.sage, { r: 0, surf: 'fabric', rot: [-0.05 - (i % 2) * 0.03, 0, 0] });
  k.sheet(-0.45, T + 0.01, 0.2, 'stamped', { rot: [0, 0.08, 0], w: 0.6, d: 0.76, h: 0.03 });
  // sign on a post
  k.cyl(-1.6, 0, -0.62, 0.05, 2.0, PAL.woodDark, { seg: 7 }); k.box(-1.6, 0, -0.62, 0.5, 0.07, 0.5, PAL.woodDark);
  const sign = k.part([-1.6, 2.35, -0.62], () => { k.box(-1.45, 1.72, -0.56, 0.98, 0.64, 0.09, PAL.wood); k.box(-1.45, 1.77, -0.52, 0.88, 0.54, 0.04, PAL.paper, { r: 0, surf: 'paint' }); k.decal('next', -1.45, 2.04, -0.495, 0.6, 0.56, PAL.paper); k.decal('next', -1.45, 2.04, -0.61, 0.6, 0.56, PAL.wood, { rot: [0, Math.PI, 0] }); });
  // cash tin with an opening lid
  k.box(1.2, T, 0.35, 0.56, 0.2, 0.4, PAL.officeBlue, { r: 0.03 });
  const lid = k.part([1.2, T + 0.2, 0.15], () => { k.box(1.2, T + 0.2, 0.35, 0.58, 0.07, 0.42, 'trim', { r: 0.02 }); k.ball(1.2, T + 0.3, 0.35, 0.05, PAL.brass, { seg: 6 }); });
  k.lvl(2, 5, () => { k.cyl(1.7, T, 0.0, 0.11, 0.2, PAL.terracotta, { seg: 9 }); k.ball(1.7, T + 0.3, 0.0, 0.17, PAL.leaf, { seg: 7 }); });
  k.lvl(3, 5, () => { for (const s of [-1, 1]) k.cyl(s * 1.84, 0, -0.9, 0.05, 3.1, PAL.wood, { seg: 6 }); awning(k, 0, 3.05, -0.4, 3.9, 1.2, 9, PAL.terracotta); });
  k.lvl(5, 5, () => crown(k, 0, 3.26, -0.75, 1));
  const c = clerk(k, -0.45, 0.06, -0.62, { seed: 4, look: { hair: 'short', glasses: 'none', outfit: 'tie' } }), b = bell(k, 0.72, T, 0.55, 0.8);
  k.slot('in', 0.95, T + 0.01, -0.45, 3);
  k.pickHeight = 1.75;
  return faceNorth(k, (a) => {
    work(c, a.p, a.run, a.pulse, a.time, 0.12, 0.42); ding(b, a); lid.rx = -1.1 * smooth(0, 0.7, a.pulse); sign.rz = Math.sin(a.time * 1.1) * 0.03 + 0.03;
  }, () => {
    lowPort(k, -1, 0, true, 0.76); k.lamp(-1.7, T, 0.84, 0.07); k.plaque(-1, 0.9, 0.96);
  });
};

const counter: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.14);
  const T = 1.2;
  // desk
  k.box(0, 0.14, 0.92, 3.7, 0.95, 1.1, PAL.wood, { r: 0.05 }); k.box(0, 0.14, 0.92, 3.78, 0.14, 1.18, PAL.woodDark, { r: 0.03 });
  for (const x of [-1.32, -0.44, 0.44, 1.32]) k.box(x, 0.36, 1.48, 0.76, 0.6, 0.05, tint(PAL.wood, 0.18), { r: 0.02, surf: 'wood' });
  k.box(0, 1.08, 1.02, 3.84, 0.12, 1.42, 'trim', { r: 0.04 });
  // partition: brass posts, side panes, header with the number
  for (const x of [-1.76, 1.76]) { k.box(x, 0.14, 0.42, 0.24, 2.4, 0.3, PAL.wood, { r: 0.05 }); k.box(x, 0.14, -0.6, 0.16, 1.3, 1.7, PAL.officeBlue, { r: 0.04 }); k.box(x, 1.42, -0.6, 0.22, 0.08, 1.76, 'trim', { r: 0.02 }); }
  k.cyl(-0.42, T, 0.62, 0.055, 1.2, PAL.brass, { seg: 8 });
  k.box(-1.05, 1.42, 0.62, 1.2, 0.92, 0.04, 0xcfe6e4, { r: 0, surf: 'glass' }); k.box(-1.04, 1.38, 0.62, 1.24, 0.06, 0.08, PAL.brass, { r: 0 });
  for (let i = 0; i < 3; i++) k.cyl(-1.4 + i * 0.36, T, 0.62, 0.03, 0.2, PAL.brass, { seg: 5, bevel: 0 });
  k.box(0, 2.42, 0.5, 3.8, 0.7, 0.44, PAL.officeBlue, { r: 0.07 }); k.box(0, 3.08, 0.5, 3.9, 0.1, 0.56, 'trim', { r: 0.03 });
  k.decal('next', -1.12, 2.77, 0.726, 0.62, 0.62, PAL.officeBlue); k.box(-1.12, 2.46, 0.7, 0.86, 0.6, 0.05, PAL.paper, { r: 0.015, surf: 'paint' }); k.decal('next', -1.12, 2.76, 0.727, 0.62, 0.58, PAL.paper);
  k.box(0.68, 2.44, 0.68, 1.62, 0.64, 0.1, PAL.ink, { r: 0.03 });
  const f = [0, 1, 2].map((i) => flap(k, 0.18 + i * 0.5, 2.76, 0.76, 0.43, 0.52, 2 - i));
  // back shelf with folders
  k.box(-0.82, 0.14, -1.5, 1.9, 1.15, 0.6, PAL.wood, { r: 0.04 }); k.box(1, 0.14, -1.24, 1.5, 0.95, 0.6, PAL.woodDark, { r: 0.04 });
  [PAL.stampRed, PAL.sage, PAL.officeBlue, PAL.brass, PAL.terracotta].forEach((c, i) => k.box(-1.4 + i * 0.24, 1.28, -1.5, 0.2, 0.46 - (i % 2) * 0.07, 0.34, c, { r: 0, surf: 'paper', rot: [0, 0, i === 4 ? -0.16 : 0] }));
  k.box(0.72, 0.14, -0.35, 1.3, 0.16, 1.1, PAL.woodDark, { r: 0.03 });
  const c = clerk(k, 0.72, 0.3, -0.12, { seed: 9, look: { hair: 'fringe', hairColor: 0x4a3022, outfit: 'tie' } }), b = bell(k, 1.5, T, 1.3, 1.1);
  k.sheet(0.72, T, 0.72, 'stamped', { w: 0.62, d: 0.74, h: 0.03 });
  k.lvl(3, 5, () => { awning(k, 0, 3.58, 0.85, 3.84, 1.3, 9, PAL.stampRed); for (const s of [-1, 1]) k.box(s * 1.7, 3.1, 0.45, 0.12, 0.6, 0.12, PAL.brass, { r: 0 }); });
  k.lvl(4, 5, () => { for (const s of [-1, 1]) k.ball(s * 1.76, 3.98, 0.3, 0.17, 'trim', { seg: 9 }); });
  k.lvl(5, 5, () => crown(k, 0, 3.8, 0.3, 1.4));
  k.slot('in', 1, 1.1, -1.4, 4); k.pickHeight = 3.2;
  return faceNorth(k, (a) => { work(c, a.p, a.run, a.pulse, a.time, 0.22, 0.42); ding(b, a); count(a); flip(f[2]!, a, 1); flip(f[1]!, a, 4); flip(f[0]!, a, 16); }, () => {
    k.lamp(1.4, 1.29, 1.6, 0.08); k.plaque(0.85, 0.8, 1.83); k.decal('gear', 0.3, 0.8, 1.806, 0.34, 0.34, PAL.wood);
  });
};

const doubleCounter: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.14);
  const T = 1.2;
  k.box(0, 0.14, 0.92, 5.7, 0.95, 1.1, PAL.officeBlue, { r: 0.05 }); k.box(0, 0.14, 0.92, 5.78, 0.14, 1.18, PAL.officeBlueDark, { r: 0.03 });
  for (const x of [-2.1, -0.7, 0.7, 2.1]) k.box(x, 0.36, 1.48, 1.16, 0.58, 0.05, PAL.wood, { r: 0.02 });
  k.box(0, 1.08, 1.02, 5.84, 0.12, 1.42, 'trim', { r: 0.04 });
  // middle pier with the clock, outer posts
  k.box(0, 1.2, 0.5, 0.62, 1.45, 0.6, PAL.concrete, { r: 0.06 }); k.decal('two', 0, 1.75, 0.806, 0.3, 0.3, PAL.concrete);
  for (const x of [-2.72, 2.72]) { k.box(x, 0.14, 0.42, 0.28, 2.5, 0.36, PAL.wood, { r: 0.05 }); k.box(x, 0.14, -0.6, 0.16, 1.3, 1.7, PAL.terracotta, { r: 0.04 }); k.box(x, 1.42, -0.6, 0.22, 0.08, 1.76, 'trim', { r: 0.02 }); }
  for (const s of [-1, 1]) { k.box(s * 2.25, 1.42, 0.55, 0.66, 1.15, 0.04, 0xcfe6e4, { r: 0, surf: 'glass' }); k.cyl(s * 1.9, T, 0.55, 0.05, 1.4, PAL.brass, { seg: 7 }); k.box(s * 2.25, 1.38, 0.55, 0.7, 0.06, 0.08, PAL.brass, { r: 0 }); }
  k.box(0, 2.56, 0.4, 5.84, 0.3, 0.7, PAL.wood, { r: 0.06 });
  awning(k, 0, 2.98, 0.9, 5.8, 1.5, 13, PAL.stampRed);
  k.box(0, 2.84, 0.1, 5.7, 0.5, 0.16, PAL.woodDark, { r: 0.04 });
  // clock tower on the ridge
  k.box(0, 2.62, 1.3, 1.2, 1.12, 0.6, PAL.concrete, { r: 0.09 }); k.plate(0, 3.74, 1.3, [[-0.86, 0], [0.86, 0], [0, 0.55]], 0.62, 'trim');
  k.cyl(0, 3.18, 1.6, 0.5, 0.08, PAL.brass, { axis: 'z', seg: 20 }); k.cyl(0, 3.18, 1.64, 0.43, 0.04, PAL.paper, { axis: 'z', seg: 20, bevel: 0, surf: 'paint' });
  for (let i = 0; i < 4; i++) { const an = (i * Math.PI) / 2; k.box(Math.cos(an) * 0.35, 3.18 + Math.sin(an) * 0.35 - 0.04, 1.665, 0.08, 0.08, 0.02, PAL.ink, { r: 0 }); }
  const hr = k.part([0, 3.18, 1.68], () => k.box(0, 3.16, 1.68, 0.08, 0.24, 0.02, PAL.ink, { r: 0 })), mn = k.part([0, 3.18, 1.7], () => k.box(0, 3.16, 1.7, 0.05, 0.36, 0.02, PAL.stampRed, { r: 0 }));
  k.box(0, 0.14, -1.55, 2.3, 1.0, 0.5, PAL.wood, { r: 0.04 }); for (const s of [-1, 1]) k.box(s * 2, 0.14, -1.24, 1.4, 0.95, 0.6, PAL.officeBlueDark, { r: 0.04 });
  [PAL.stampRed, PAL.sage, PAL.brass, PAL.officeBlue, PAL.terracotta, PAL.sage].forEach((c, i) => k.box(-0.7 + i * 0.26, 1.14, -1.55, 0.22, 0.46 - (i % 2) * 0.07, 0.34, c, { r: 0, surf: 'paper' }));
  for (const s of [-1, 1]) { k.box(s * 1.12, 0.14, -0.35, 1.2, 0.16, 1.1, PAL.woodDark, { r: 0 }); k.sheet(s * 1.12, T, 0.74, 'stamped', { w: 0.6, d: 0.72, h: 0.03 }); }
  const c1 = clerk(k, -1.12, 0.3, -0.12, { seed: 12, detail: 'mid', look: { hair: 'curls', cloth: PAL.sage } }), c2 = clerk(k, 1.12, 0.3, -0.12, { seed: 15, detail: 'mid', look: { hair: 'short', skin: PAL.skin[3], hatColor: PAL.leaf, cloth: PAL.terracotta } });
  const b = bell(k, 0, T, 1.35, 1.2);
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 2.72, 2.9, 0.2, 0.05, 1.1, PAL.brass, { seg: 6 }); k.plate(s * 2.72 + 0.32, 3.76, 0.2, [[-0.3, -0.2], [0.35, 0], [-0.3, 0.2]], 0.04, PAL.officeBlue, { bevel: 0 }); } });
  k.lvl(5, 5, () => crown(k, 0, 4.18, 1.3, 1));
  k.slot('in', -2, 1.1, -1.4, 3); k.slot('in', 2, 1.1, -1.4, 3); k.pickHeight = 3.8;
  return faceNorth(k, (a) => {
    const q = (a.p + 0.5) % 1; work(c1, a.p, a.run, a.pulse * (a.mem[1]! % 2), a.time, 0.22, 0.42); work(c2, q, a.run, a.pulse * (1 - (a.mem[1]! % 2)), a.time + 3, 0.22, 0.42);
    count(a); ding(b, a); mn.rz = -a.time * 0.5 - a.t; hr.rz = mn.rz / 12 - 1;
  }, () => {
    k.lamp(0.95, 1.14, 1.6, 0.08); k.plaque(0, 0.72, 1.83);
  });
};

const driveIn: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.12);
  const G = 0.12;
  // lane on the right with kerb and arrows
  k.box(2.75, G, 0, 1.9, 0.03, 5.7, 0x55514f, { r: 0, surf: 'concrete' });
  for (const z of [1.5, 0, -1.6]) k.plate(2.75, G + 0.045, z, [[-0.14, -0.4], [0.14, -0.4], [0.14, 0.05], [0.36, 0.05], [0, 0.5], [-0.36, 0.05], [-0.14, 0.05]], 0.02, PAL.paper, { rot: [-Math.PI / 2, 0, 0], bevel: 0, surf: 'paint' });
  for (let i = 0; i < 8; i++) k.box(3.76, G, -2.46 + i * 0.7, 0.2, 0.18, 0.7, i % 2 ? PAL.paper : PAL.stampRed, { r: 0, surf: 'paint' });
  // booth
  k.box(-1.05, G, 0, 5.3, 1.1, 4.9, PAL.concrete, { r: 0.09 }); k.box(-1.05, G + 0.62, 0, 5.38, 0.2, 4.98, PAL.terracotta, { r: 0.04 });
  k.box(-1.95, 1.2, 0, 3.4, 1.65, 4.6, PAL.concrete, { r: 0.09 });
  k.box(1.5, 1.2, -2.1, 0.3, 1.65, 0.4, PAL.wood); k.box(1.5, 1.2, 2.1, 0.3, 1.65, 0.4, PAL.wood); k.box(0.6, 1.2, -2.1, 1.7, 1.65, 0.3, PAL.concrete);
  k.box(1.45, 1.2, 0, 0.75, 0.12, 4.0, PAL.wood, { r: 0.04 });
  k.box(-0.24, 1.3, 0.2, 0.05, 1.5, 3.6, PAL.officeBlueDark, { r: 0 });
  k.box(0.6, 1.2, 2.12, 1.6, 0.16, 0.34, 'trim', { r: 0.03 }); awning(k, 0.55, 2.72, 2.62, 1.9, 0.45, 5, PAL.stampRed);
  // swooping flat roof with neon rim
  k.box(-0.75, 2.84, 0, 6.1, 0.34, 5.3, PAL.officeBlue, { r: 0.12 }); k.box(-0.75, 3.16, 0, 5.7, 0.1, 4.9, PAL.concrete, { r: 0.04 }); k.box(0.9, 3.24, -1.1, 1.3, 0.55, 1.2, PAL.sage, { r: 0.07 }); k.decal('grille', 0.9, 3.52, -0.494, 0.9, 0.4, PAL.sage); k.cyl(0.9, 3.78, -1.1, 0.42, 0.1, 'trim', { seg: 14 });
  k.box(-0.75, 2.97, 2.66, 5.7, 0.07, 0.05, PAL.gold, { r: 0, surf: 'glow' }); k.box(2.31, 2.97, 0, 0.05, 0.07, 4.9, PAL.gold, { r: 0, surf: 'glow' });
  // front of the booth: closed second window with menu of forms
  k.box(-2.75, 1.42, 2.3, 1.5, 1.2, 0.12, PAL.wood, { r: 0.04 }); k.box(-2.75, 1.5, 2.36, 1.32, 1.04, 0.05, PAL.ink, { r: 0 });
  (['a38', '27b'] as const).forEach((d, i) => { k.box(-3.05 + i * 0.6, 1.6, 2.39, 0.52, 0.72, 0.03, PAL.paper, { r: 0 }); k.decal(d, -3.05 + i * 0.6, 2.05, 2.41, 0.46, 0.46, PAL.paper); });
  // roof sign: giant form with a stamp
  const sign = k.part([-1.9, 3.2, 1.9], () => {
    for (const s of [-1, 1]) k.box(-1.9 + s * 0.7, 3.2, 1.85, 0.12, 0.2, 0.12, PAL.woodDark, { r: 0 });
    k.box(-1.9, 3.34, 1.9, 2.3, 1.1, 0.22, PAL.stampRed, { r: 0.08 }); k.box(-1.9, 3.42, 2.0, 2.1, 0.94, 0.05, PAL.paper, { r: 0, surf: 'paint' });
    k.decal('next', -2.35, 3.89, 2.03, 0.86, 0.86, PAL.paper); k.decal('stampMark', -1.4, 3.89, 2.03, 0.76, 0.76, PAL.paper); k.decal('a38', -1.9, 3.89, 1.785, 0.96, 0.96, PAL.stampRed, { rot: [0, Math.PI, 0] });
  });
  const arrow = k.part([-0.25, 3.95, 1.9], () => { k.plate(-0.1, 3.8, 1.94, [[-0.7, 0.32], [0.3, 0.32], [0.3, 0.6], [0.95, 0.12], [0.3, -0.36], [0.3, -0.08], [-0.3, -0.08], [-0.7, -0.4]], 0.16, 'trim'); for (let i = 0; i < 4; i++) k.ball(-0.6 + i * 0.32, 3.92, 2.05, 0.07, PAL.gold, { seg: 5, surf: 'glow' }); });
  // clerk leaning out of the side window with a pair of extending tongs
  k.box(0.55, 1.2, 0.1, 1.0, 0.12, 1.3, PAL.woodDark, { r: 0 });
  const c = k.person(0.78, 1.28, 0.1, { seed: 21, ry: Math.PI / 2, scale: 0.95, look: { hair: 'bob', hat: 'cap', hatColor: PAL.stampRed, cloth: PAL.sage, outfit: 'apron', glasses: 'none', skin: PAL.skin[1], hairColor: 0xa84a2c } });
  const gx = 1.35, gy = 1.92, gz = 0.1, tele = k.part([gx, gy, gz], () => { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(gx + 0.11 + i * 0.2, gy - 0.02, gz, 0.3, 0.045, 0.05, s > 0 ? PAL.brass : PAL.metal, { r: 0, rot: [0, 0, s * 0.85] }); });
  const claw = k.part([gx, gy, gz], () => { k.box(gx + 0.02, gy - 0.05, gz, 0.1, 0.1, 0.4, PAL.stampRed, { r: 0.02 }); for (const s of [-1, 1]) k.box(gx + 0.14, gy - 0.04, gz + s * 0.17, 0.24, 0.07, 0.06, PAL.stampRed, { r: 0 }); k.sheet(gx + 0.3, gy - 0.02, gz, 'stamped', { w: 0.44, d: 0.34, h: 0.03 }); });
  // barrier
  k.box(1.98, G, -1.05, 0.36, 1.05, 0.42, PAL.officeBlue, { r: 0.05 }); k.box(1.98, 1.15, -1.05, 0.42, 0.1, 0.48, 'trim', { r: 0.03 });
  const arm = k.part([1.98, 1.0, -0.78], () => { k.box(2.8, 0.92, -0.78, 1.9, 0.16, 0.09, PAL.paper, { r: 0, surf: 'paint' }); for (let i = 0; i < 4; i++) k.box(2.3 + i * 0.44, 0.915, -0.78, 0.22, 0.17, 0.1, PAL.stampRed, { r: 0 }); k.cyl(1.98, 1.0, -0.78, 0.15, 0.16, PAL.brass, { axis: 'z', seg: 10 }); k.box(1.72, 0.86, -0.78, 0.3, 0.28, 0.16, PAL.rubber, { r: 0.03 }); });
  k.lvl(2, 5, () => { k.cyl(-3.2, 3.24, -1.4, 0.28, 0.5, PAL.terracotta, { seg: 12 }); k.ring(-3.2, 3.76, -1.4, 0.28, 0.06, 'trim', { seg: 12 }); });
  k.lvl(3, 5, () => { for (const z of [2.4, -2.4]) { k.cyl(3.72, G, z, 0.06, 2.5, PAL.brass, { seg: 6 }); k.ball(3.72, 2.75, z, 0.2, PAL.gold, { seg: 8, surf: 'glow' }); } });
  k.lvl(5, 5, () => crown(k, -1.9, 4.42, 1.9, 1.1));
  // staff door and delivery notice on the service side
  k.box(-2.7, 0.14, -2.42, 1.0, 2.2, 0.16, PAL.officeBlue, { r: 0.04 }); k.ball(-2.36, 1.2, -2.54, 0.07, PAL.brass, { seg: 6 }); k.decal('closed', -2.75, 1.72, -2.506, 0.56, 0.56, PAL.officeBlue, { rot: [0, Math.PI, 0] });
  k.box(0.1, 1.5, -2.36, 1.9, 1.0, 0.12, PAL.wood, { r: 0.04 }); (['form', 'arrowIn', 'stamped'] as const).forEach((d, i) => k.decal(d, 0.7 - i * 0.6, 2.0, -2.425, 0.52, 0.7, i === 1 ? PAL.officeBlue : PAL.paper, { rot: [0, Math.PI, 0] }));
  k.pickHeight = 4.4;
  return faceNorth(k, (a) => {
    const g = bump(0.25, 0.5, 0.62, 0.85, a.p) * a.run, open = bump(0.5, 0.64, 0.86, 0.98, a.p) * a.run, over = Math.sin(smooth(0.5, 0.8, a.p) * Math.PI * 3) * 0.05 * a.run;
    tele.sx = 0.25 + g * 0.95; tele.sy = 1.15 - g * 0.5; claw.x = 0.86 * tele.sx; claw.y = Math.sin(a.time * 3) * 0.015;
    c.body.rz = -0.1 - g * 0.22; c.body.y = a.pulse * 0.08; c.handR.x = 0.3; c.handR.y = 0.06 + g * 0.08; c.handR.z = -0.32; c.handL.x = 0.3 * (1 - a.pulse); c.handL.y = 0.05 + a.pulse * 0.8 + Math.sin(a.time * 14) * 0.08 * a.pulse; c.handL.z = 0.1;
    c.body.ry = Math.sin(a.time * 0.7) * 0.35 * (1 - a.run);
    arm.rz = open * 1.3 + over; sign.rz = Math.sin(a.time * 0.8) * 0.006;
    arrow.x = Math.max(0, Math.sin(a.time * 3.2)) * 0.16; arrow.sy = 1 + Math.sin(a.time * 6.4) * 0.03;
    if (a.hit(0.66) && a.run > 0.5) a.emit('dust', -2.75, 0.3, 1.4, 3, 0, 0, 2);
    if (a.level >= 2 && a.chance(0.8 * a.run)) a.emit('steam', 3.2, 3.95, 1.4, 1);
  }, () => {
    k.lamp(1.95, 3.26, 2.1, 0.1); k.plaque(1.9, 1.66, 2.37);
  });
};

const megaCounter: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.12); k.box(0, 0.1, 0.3, 9.5, 0.14, 6.7, PAL.concrete, { r: 0.05 });
  const T = 1.2, F = 2.05;
  // desk along the whole front
  k.box(0, 0.2, 2.75, 9.3, 0.9, 1.0, PAL.wood, { r: 0.05 }); k.box(0, 0.2, 2.75, 9.36, 0.16, 1.08, PAL.woodDark, { r: 0 });
  k.box(0, 1.08, 2.8, 9.5, 0.13, 1.3, 'trim', { r: 0.04 });
  for (const x of [-4, 4]) k.decal('seal', x, 0.72, 3.262, 0.56, 0.56, PAL.wood);
  // six columns carry the entablature
  for (let i = 0; i < 6; i++) { const x = -4.6 + i * 1.84; k.cyl(x, 0.2, F, 0.31, 0.22, PAL.concreteDark, { seg: 8, bevel: 0 }); k.cyl(x, 0.4, F, 0.24, 2.1, PAL.paper, { r2: 0.2, seg: 9, surf: 'concrete', bevel: 0 }); k.box(x, 2.42, F, 0.62, 0.2, 0.66, 'trim', { r: 0 }); }
  k.box(0, 2.6, F, 9.7, 0.78, 0.86, PAL.concrete, { r: 0.07 }); k.box(0, 3.36, F, 9.86, 0.14, 1.04, 'trim', { r: 0.04 });
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.decal(i ? 'eagle' : 'stampMark', s * (3.1 + i * 1.0), 2.98, F + 0.436, 0.54, 0.54, PAL.concrete);
  // number display
  k.box(0, 2.48, F + 0.46, 4.7, 1.02, 0.18, PAL.ink, { r: 0.05 }); k.box(0, 3.48, F + 0.48, 4.8, 0.06, 0.16, PAL.gold, { r: 0, surf: 'glow' }); k.box(0, 2.44, F + 0.48, 4.8, 0.06, 0.16, PAL.gold, { r: 0, surf: 'glow' });
  const f = [0, 1, 2, 3, 4, 5].map((i) => flap(k, -1.87 + i * 0.72 + (i > 2 ? 0.27 : 0), 2.99, F + 0.62, 0.64, 0.82, 5 - i));
  k.box(0.05, 2.62, F + 0.58, 0.1, 0.16, 0.05, PAL.paper, { r: 0 });
  // pediment with clock and brass wings
  k.plate(0, 3.5, F, [[-3.0, 0], [3.0, 0], [1.2, 0.75], [-1.2, 0.75]], 0.6, PAL.terracotta);
  k.cyl(0, 4.2, F + 0.2, 0.66, 0.5, PAL.brass, { axis: 'z', seg: 16 }); k.decal('clock', 0, 4.2, F + 0.456, 0.88, 0.88, PAL.brass);
  const wing = (s: number) => k.part([s * 0.5, 4.28, F + 0.1], () => k.plate(s * 0.5, 4.28, F + 0.1, ([[0, -0.3], [0.5, -0.42], [0.8, -0.22], [1.15, -0.2], [1.3, 0.05], [1.7, 0.15], [1.85, 0.55], [1.0, 0.5], [0, 0.3]] as [number, number][]).map(([x, y]) => [x * s, y] as [number, number]), 0.14, PAL.brass));
  const wl = wing(-1), wr = wing(1);
  const eagle = k.part([0, 4.83, F + 0.1], () => { k.ball(0, 4.98, F + 0.1, 0.25, PAL.brass, { seg: 9, scale: [0.9, 1.1, 1] }); k.cyl(0, 4.96, F + 0.42, 0.1, 0.22, PAL.gold, { axis: 'z', r2: 0.01, seg: 6, bevel: 0 }); for (const s of [-1, 1]) k.box(s * 0.1, 5.03, F + 0.33, 0.06, 0.08, 0.04, PAL.ink, { r: 0 }); });
  // hall behind with the central stamp machine
  k.box(0, 0.2, -1.27, 9.2, 0.8, 4.3, PAL.terracotta, { r: 0.1 }); k.box(0, 1.0, -1.27, 9.36, 0.14, 4.44, 'trim', { r: 0.05 });
  for (const x of [-3.7, 3.7]) k.decal('seal', x, 0.62, -3.432, 0.6, 0.6, PAL.terracotta, { rot: [0, Math.PI, 0] });
  k.box(0, 1.12, -1.1, 3.2, 0.16, 2.8, PAL.rubber, { r: 0.05 }); k.sheet(0, 1.28, -1.1, 'stamped', { w: 2.1, d: 2.5, h: 0.08 });
  for (const s of [-1, 1]) { k.box(s * 2.0, 1.1, -1.1, 0.46, 3.5, 0.74, PAL.officeBlue, { r: 0.08 }); k.box(s * 2.0, 1.1, -1.1, 0.7, 0.36, 1.0, 'trim', { r: 0 }); k.cyl(s * 3.6, 1.12, -1.1, 0.4, 1.1, PAL.brass, { r2: 0.28, seg: 9 }); }
  k.box(0, 4.5, -1.1, 4.9, 0.42, 0.9, PAL.wood, { r: 0.09 }); for (const s of [-1, 1]) { k.box(s * 2.0, 4.45, -1.1, 0.7, 0.52, 1.0, 'trim', { r: 0.05 }); k.ball(s * 2.0, 5.12, -1.1, 0.24, 'trim', { seg: 9 }); }
  const st = k.part([0, 1.37, -1.1], () => rubberStamp(k, 0, 1.37, -1.1, 2.3, 'trim', PAL.stampRed, 14));
  // clerks: ports are at x = -2, 0, 2, the windows lie between the columns
  const looks: PersonOpt['look'][] = [{ hair: 'bun', cloth: PAL.officeBlue }, { hair: 'fringe', cloth: PAL.sage, hatColor: PAL.leaf }, { hair: 'bob', cloth: PAL.stampRed, hat: 'top', hatColor: PAL.officeBlueDark }, { hair: 'short', cloth: PAL.brass, hatColor: PAL.officeBlue }, { hair: 'mohawk', cloth: PAL.terracotta }];
  const cl = looks.map((look, i) => { const x = -3.68 + i * 1.84; k.sheet(x, T + 0.01, 2.7, 'stamped', { w: 0.6, d: 0.7, h: 0.03 }); return withStamp(k, lightPerson(k, x, 0.3, 1.68, 30 + i * 3, look ?? {}, 0.45), 6); });
  k.lvl(2, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 4.6, 3.48, F, 0.05, 1.5, PAL.brass, { seg: 6 }); k.ball(s * 4.6, 5.02, F, 0.1, PAL.gold, { seg: 6 }); } });
  const flags = k.part([0, 4.6, F], () => k.lvl(2, 5, () => { for (const s of [-1, 1]) k.plate(s * 4.6 + 0.05 * s, 4.6, F, ([[0, -0.3], [1.0, -0.3], [0.75, 0], [1.0, 0.3], [0, 0.3]] as [number, number][]).map(([x, y]) => [-x * s, y] as [number, number]), 0.05, PAL.stampRed, { bevel: 0, surf: 'fabric' }); }));
  k.lvl(3, 5, () => { for (const x of [-1.5, 1.5]) k.lathe(x, 4.9, -1.1, [[0.2, 0], [0.16, 0.5], [0.24, 0.55], [0.24, 0.65], [0, 0.65]], PAL.terracotta, { seg: 9 }); });
  k.lvl(5, 5, () => crown(k, 0, 4.92, -1.1, 1.5));
  k.pickHeight = 5.2;
  for (const x of [-2, 0, 2]) k.slot('in', x, 1.15, -2.98, 4);
  return faceNorth(k, (a) => {
    for (let i = 0; i < 5; i++) { const on = (Math.floor(a.t * 2) * 3) % 5 === i ? a.run : 0, ph = (a.t * 2) % 1; work(cl[i]!, (a.t * 1.15 + i * 0.37) % 1, a.run, on * bump(0, 0.25, 0.65, 1, ph), a.time + i * 1.7, 0.22, 0.42); }
    const p = (a.t * 0.5) % 1, h = slam(p, 0.62) * a.run; st.y = h * 0.92; st.sy = 1 - bump(0.68, 0.7, 0.72, 0.84, p) * 0.12 * a.run; st.ry = p < 0.6 ? smooth(0.1, 0.5, p) * 0.5 : 0.5 * (1 - smooth(0.62, 0.68, p));
    if (p >= 0.69 && a.mem[2]! < 0.69 && a.run > 0.5) { for (let s = -1; s <= 1; s += 2) { a.emit('dust', s * 1.4, 1.4, 1.1, 5, s * 1.6, 0, 1); a.emit('paper', s * 0.9, 1.6, 1.6, 3, s, 2.5, 1); } if (a.level >= 3) { a.emit('confetti', -1.5, 5.6, 1.1, 5); a.emit('confetti', 1.5, 5.6, 1.1, 5); } }
    a.mem[2] = p;
    count(a); for (let i = 0; i < 6; i++) flip(f[i]!, a, 1 << Math.min(5, 5 - i));
    wl.rz = Math.sin(a.time * 1.6) * 0.05 - a.pulse * 0.1; wr.rz = -wl.rz; eagle.ry = Math.sin(a.time * 0.7) * 0.5; flags.sx = 1; flags.y = Math.sin(a.time * 3) * 0.02;
  }, () => {
    k.lamp(-3.0, 1.14, 3.1, 0.1); k.plaque(1, 0.62, 3.45);
  });
};
export const countersModels: Partial<Record<MachineId, ModelFn>> = { foldingTable, counter, doubleCounter, driveIn, megaCounter };
