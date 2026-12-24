import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { HAND_REST, createPersonGeometry, randomLook, type PersonLook } from '@/crowd/person';
import { bump, smooth, type Colour, type Kit, type ModelFn, type PersonParts, type V3 } from '../kit';

const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
/** Curved, folded leaf (both sides) growing from a point: heading yaw, starting pitch above the horizon, droop along its length. */
function leaf(k: Kit, x: number, y: number, z: number, len: number, w: number, yaw: number, pitch: number, droop: number, color: Colour, notched = false): void {
  const N = 4, pos: number[] = [], idx: number[] = [], c = Math.cos(yaw), s = Math.sin(yaw); let r = 0, h = 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = pitch - droop * t; if (i) { r += (Math.cos(a) * len) / N; h += (Math.sin(a) * len) / N; }
    const hw = (i === N ? 0.02 : Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)), 0.7)) * w * 0.5 * (notched && i === 2 ? 0.75 : 1), up = hw * 0.32;
    for (const e of [-1, 0, 1]) { const o = e * hw, fold = e ? up : 0; pos.push(x + s * (r - Math.sin(a) * fold) + c * o, y + h + Math.cos(a) * fold, z + c * (r - Math.sin(a) * fold) - s * o); }
  }
  for (let i = 0; i < N; i++) for (const e of [0, 1]) { const p = i * 3 + e, q = p + 3; idx.push(p, p + 1, q + 1, p, q + 1, q); }
  const mk = (flip: boolean) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const id = idx.slice(); if (flip) for (let i = 0; i < id.length; i += 3) { const t = id[i]!; id[i] = id[i + 1]!; id[i + 1] = t; } g.setIndex(id); g.computeVertexNormals(); return g; };
  k.geo(mk(false), 0, 0, 0, color); k.geo(mk(true), 0, 0, 0, color);
}

/** Like k.person at medium detail, but with mitten hands (the kit's hands cost as much as a whole body). */
export function colleague(k: Kit, x: number, y: number, z: number, o: { ry?: number; scale?: number; seed?: number; look?: Partial<PersonLook> }): PersonParts {
  const ry = o.ry ?? 0, s = o.scale ?? 1, look: PersonLook = { ...randomLook(o.seed ?? 3), bag: 'none', glasses: 'none', height: 1, girth: 1, ...o.look }, c = Math.cos(ry), n = Math.sin(ry), w = look.height * look.girth;
  const body = k.part([x, y, z], () => k.geo(createPersonGeometry(look, 'mid', { hands: false }), x, y, z, 0xffffff, { rot: [0, ry, 0], scale: [s, s, s], surf: 'skin' }));
  const hand = (f: 1 | -1) => { const dx = HAND_REST.x * w * f * s, dz = HAND_REST.z * look.height * s, p: V3 = [x + dx * c + dz * n, y + HAND_REST.y * look.height * s, z - dx * n + dz * c]; return k.part(p, () => k.ball(p[0], p[1], p[2], 0.1 * s, look.skin, { seg: 6, scale: [0.85, 1.1, 1], surf: 'skin' }), body); };
  return { body, handL: hand(1), handR: hand(-1) };
}

const internOffice: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.14);
  const W = 2.9, X = -0.2, zf = 0.85, zb = -1.6, wall = PAL.sage, y0 = 0.14, H = 1.75, cz = (zf + zb) / 2, D = zf - zb;
  // plank floor, walls with a real window so that somebody can look out
  k.box(X, y0, cz, W + 0.2, 0.14, D + 0.2, PAL.woodDark, { r: 0.04 });
  k.box(X, y0, zb, W, H, 0.12, wall, { r: 0 }); for (const s of [-1, 1]) k.box(X + s * (W / 2 - 0.06), y0, cz, 0.12, H, D, wall, { r: 0 });
  const wl = X + 0.1, wr = X + W / 2 - 0.22; // window
  k.box((X - W / 2 + wl) / 2, y0, zf, wl - X + W / 2, H, 0.14, wall, { r: 0 }); k.box((wl + wr) / 2, y0, zf, wr - wl, 0.78, 0.14, wall, { r: 0 }); k.box((wl + wr) / 2, 1.62, zf, wr - wl, 0.27, 0.14, wall, { r: 0 }); k.box(wr + 0.11, y0, zf, 0.22, H, 0.14, wall, { r: 0 });
  for (const s of [-1, 1]) for (const z of [zf, zb]) k.box(X + s * (W / 2), y0, z, 0.2, H, 0.22, 'trim', { r: 0.03 });
  k.box((wl + wr) / 2, 0.88, zf + 0.12, wr - wl + 0.24, 0.1, 0.3, PAL.wood, { r: 0.02 }); k.box((wl + wr) / 2, 1.6, zf + 0.06, wr - wl + 0.2, 0.1, 0.16, PAL.wood, { r: 0.02 });
  k.box((wl + wr) / 2, 0.3, zf - 0.75, wr - wl + 0.5, 1.55, 0.06, 0x3a2f2c, { r: 0 });
  // tiny desk lamp glow in the dark
  k.ball(wr - 0.14, 1.5, zf - 0.55, 0.1, PAL.gold, { surf: 'glow', seg: 6 });
  // door
  const dx = X - 0.72; k.box(dx, y0, zf + 0.06, 0.94, 1.62, 0.12, PAL.wood, { r: 0.03 }); k.box(dx, y0 + 0.1, zf + 0.12, 0.72, 1.4, 0.1, PAL.terracotta, { r: 0.03 }); k.ball(dx + 0.26, 0.85, zf + 0.2, 0.05, PAL.brass, { seg: 6 });
  k.box(dx, y0, zf + 0.42, 0.9, 0.12, 0.5, PAL.concrete, { r: 0.03 }); k.decal('closed', dx, 1.22, zf + 0.176, 0.4, 0.4, PAL.paper);
  // gabled roof, ridge front to back; paper-thin budget, thick shingles
  const rise = 0.8, half = W / 2 + 0.28, ang = Math.atan2(rise, half), sl = Math.hypot(rise, half);
  for (const z of [zf - 0.02, zb]) k.plate(X, y0 + H, z, [[-W / 2, 0], [W / 2, 0], [0, 0.72]], 0.12, PAL.concrete, { bevel: 0 });
  for (const s of [-1, 1]) {
    k.box(X + (s * half) / 2, y0 + H - 0.1 + rise / 2, cz + 0.08, sl + 0.05, 0.14, D + 0.6, PAL.terracotta, { rot: [0, 0, -s * ang], r: 0.03 });
    for (const t of [0.3, 0.68]) k.box(X + s * half * t, y0 + H + 0.06 + rise * (1 - t) - 0.1, cz + 0.08, 0.16, 0.06, D + 0.64, tint(PAL.terracotta, -0.2), { rot: [0, 0, -s * ang], r: 0 });
  }
  k.box(X, y0 + H + rise - 0.08, cz + 0.08, 0.26, 0.14, D + 0.66, 'trim', { r: 0.04 });
  // the sign everybody walks past
  k.box(X, 1.94, zf + 0.46, 1.3, 0.86, 0.1, PAL.wood, { r: 0.03, rot: [0, 0, -0.05] }); k.decal('intern', X, 2.37, zf + 0.516, 1.14, 0.76, PAL.paper, { rot: [0, 0, -0.05] });
  // giant propeller cap on the ridge: the guild sign of interns
  const py = y0 + H + rise + 0.02, pz = -0.35;
  k.lathe(X, py, pz, [[0.42, 0], [0.4, 0.12], [0.28, 0.27], [0, 0.34]], PAL.stampRed, { seg: 12 }); k.lathe(X, py, pz, [[0.425, 0.01], [0.405, 0.125], [0.285, 0.275], [0, 0.348]], PAL.brass, { seg: 3, start: 0.6, arc: 1.0 }); k.lathe(X, py, pz, [[0.425, 0.01], [0.405, 0.125], [0.285, 0.275], [0, 0.348]], PAL.officeBlue, { seg: 3, start: 2.7, arc: 1.0 }); k.lathe(X, py, pz, [[0.425, 0.01], [0.405, 0.125], [0.285, 0.275], [0, 0.348]], PAL.leaf, { seg: 3, start: 4.8, arc: 1.0 });
  k.box(X, py - 0.02, pz + 0.47, 0.52, 0.07, 0.34, PAL.stampRed, { r: 0.02, rot: [0.15, 0, 0] }); k.box(X, py + 0.31, pz, 0.07, 0.12, 0.07, 'trim', { r: 0 });
  const prop = k.part([X, py + 0.46, pz], () => { for (const s of [-1, 1]) k.box(X + s * 0.3, py + 0.42, pz, 0.52, 0.05, 0.2, s > 0 ? PAL.brass : PAL.officeBlue, { r: 0.015, rot: [s * 0.35, 0, 0] }); k.ball(X, py + 0.46, pz, 0.08, PAL.stampRed, { seg: 6 }); });
  // coat rack with the uniform
  const cx = 1.62, cr = 1.35; k.cyl(cx, y0, cr, 0.24, 0.08, PAL.woodDark, { seg: 8, bevel: 0 }); k.box(cx, y0, cr, 0.1, 1.5, 0.1, PAL.woodDark, { r: 0 }); for (const s of [-1, 1]) k.box(cx + s * 0.16, 1.45, cr, 0.32, 0.07, 0.07, PAL.woodDark, { rot: [0, 0, s * 0.5], r: 0 });
  const cap = k.part([cx, 1.64, cr], () => { k.lathe(cx, 1.62, cr, [[0.2, 0], [0.18, 0.1], [0, 0.18]], PAL.officeBlue, { seg: 8 }); k.box(cx, 1.61, cr + 0.2, 0.24, 0.035, 0.16, PAL.stampRed, { r: 0 }); k.box(cx, 1.82, cr, 0.34, 0.03, 0.08, PAL.brass, { r: 0 }); });
  k.box(cx - 0.02, 0.72, cr + 0.09, 0.4, 0.62, 0.12, PAL.officeBlue, { r: 0.04, taper: [0.7, 1] });
  // extras: flower box, mail, second bunk under its own little roof
  k.lvl(2, 5, () => { k.box((wl + wr) / 2, 0.62, zf + 0.2, 0.9, 0.2, 0.24, PAL.terracotta, { r: 0.03 }); for (const [o, c] of [[-0.3, PAL.leaf], [0, PAL.leafDark], [0.3, PAL.leaf]] as const) { k.ball((wl + wr) / 2 + o, 0.88, zf + 0.23, 0.13, c, { seg: 6 }); k.ball((wl + wr) / 2 + o + 0.04, 0.98, zf + 0.3, 0.05, PAL.stampRed, { seg: 4 }); } });
  k.lvl(3, 5, () => { k.box(X - W / 2 - 0.12, 0.75, -0.5, 0.26, 0.9, 1.0, PAL.wood, { r: 0.03 }); k.sheet(X - W / 2 - 0.26, 1.18, -0.5, 'form', { rot: [0, 0, 1.35], w: 0.5, d: 0.7 }); });
  k.lvl(4, 5, () => { k.box(X + 0.86, 2.05, -0.9, 0.36, 0.75, 0.36, PAL.concrete, { r: 0.04 }); k.box(X + 0.86, 2.78, -0.9, 0.48, 0.12, 0.48, 'trim', { r: 0.03 }); });
  k.lvl(5, 5, () => { for (const s of [-1, 1]) { k.box(X + s * 1.45, 1.75, zf + 0.35, 0.07, 1.1, 0.07, PAL.gold, { r: 0 }); k.plate(X + s * 1.45 + 0.28, 2.65, zf + 0.35, [[-0.25, -0.18], [0.25, 0], [-0.25, 0.18]], 0.04, PAL.stampRed, { bevel: 0 }); } });
  const intern = colleague(k, (wl + wr) / 2, 0.08, zf - 0.38, { scale: 0.92, seed: 21, look: { hat: 'propeller', hatColor: PAL.stampRed, glasses: 'none', hair: 'fringe', cloth: PAL.brass, outfit: 'tie' } });
  k.lamp(wr - 0.05, 0.98, zf + 0.18, 0.06); k.plaque(dx, 1.85, zf + 0.12);
  return (a) => {
    const u = (a.time * 0.11 + a.seed) % 1, up = bump(0.05, 0.1, 0.42, 0.47, u) + bump(0.6, 0.63, 0.7, 0.72, u) * 0.5, w = bump(0.14, 0.18, 0.34, 0.38, u);
    intern.body.y = -1.15 * (1 - up); intern.body.z = -0.12 * (1 - up); intern.body.ry = Math.sin(a.time * 1.1) * 0.5 * up; intern.body.rz = Math.sin(a.time * 1.7) * 0.06;
    intern.handL.y = 0.5 * w; intern.handL.x = 0.02; intern.handL.rz = Math.sin(a.time * 11) * 0.5 * w; intern.handL.z = 0.08 * w; intern.handR.y = 0.32 * up; intern.handR.z = 0.15 * up;
    prop.ry = a.t * 2.2; cap.rz = Math.sin(a.time * 1.4) * 0.07;
  };
};

const coffeeMachine: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.1, 0.12);
  k.box(0, 0.1, 0, 1.42, 0.5, 1.2, PAL.wood, { r: 0 }); k.box(0, 0.58, 0, 1.56, 0.1, 1.34, 'trim', { r: 0.03 });
  const by = 0.68, bz = -0.14;
  const pot = k.part([0, by, bz], () => {
    k.lathe(0, by, bz, [[0.4, 0], [0.44, 0.05], [0.3, 0.14], [0.36, 0.24], [0.5, 0.42], [0.47, 0.6], [0.32, 0.72], [0.36, 0.78], [0.3, 0.86], [0.1, 0.98], [0.07, 1.02], [0, 1.02]], PAL.brass, { seg: 14 });
    k.ring(0, by + 0.42, bz, 0.5, 0.035, PAL.stampRed, { seg: 14, tube: 3 });
    // eagle: proud, slightly overweight
    const ey = by + 1.02; k.ball(0, ey + 0.13, bz, 0.13, PAL.brass, { seg: 7, scale: [0.95, 1.2, 1] }); k.ball(0, ey + 0.31, bz + 0.05, 0.085, PAL.paper, { seg: 6 }); k.cyl(0, ey + 0.3, bz + 0.15, 0.04, 0.1, PAL.terracotta, { axis: 'z', r2: 0, seg: 4, bevel: 0, rot: [0.4, 0, 0] });
    for (const s of [-1, 1]) k.plate(s * 0.24, ey + 0.16, bz - 0.02, [[-s * 0.16, -0.08], [-s * 0.14, 0.08], [s * 0.06, 0.26], [s * 0.3, 0.24], [s * 0.2, 0.06], [s * 0.04, -0.06]], 0.06, PAL.brass, { bevel: 0, rot: [0, -s * 0.3, 0] });
  });
  // group head, portafilter, levers
  k.cyl(0, by + 0.36, bz + 0.5, 0.13, 0.32, PAL.brass, { axis: 'z', seg: 8 }); k.cyl(0, by + 0.2, bz + 0.62, 0.13, 0.16, 'trim', { seg: 8, bevel: 0 }); k.box(0, by + 0.23, bz + 0.84, 0.08, 0.08, 0.36, PAL.woodDark, { r: 0.02 });
  const lever = k.part([0, by + 0.45, bz + 0.56], () => { k.box(0, by + 0.44, bz + 0.58, 0.06, 0.42, 0.06, PAL.metal, { r: 0 }); k.ball(0, by + 0.9, bz + 0.58, 0.08, PAL.stampRed, { seg: 6 }); });
  k.cyl(-0.36, by + 0.55, bz + 0.33, 0.12, 0.05, PAL.paper, { axis: 'z', seg: 8, bevel: 0, rot: [0, -0.8, 0] }); k.decal('gauge', -0.38, by + 0.55, bz + 0.351, 0.2, 0.2, PAL.paper, { rot: [0, -0.8, 0] });
  k.box(0, by, bz + 0.66, 0.62, 0.05, 0.42, PAL.rubber, { r: 0 });
  const drip = k.part([0, by + 0.21, bz + 0.62], () => { for (const s of [-1, 1]) k.box(s * 0.04, by + 0.05, bz + 0.62, 0.025, 0.16, 0.025, 0x4a2a18, { r: 0 }); });
  const cup = k.part([0, by + 0.05, bz + 0.62], () => { k.lathe(0, by + 0.05, bz + 0.62, [[0.06, 0], [0.12, 0.08], [0.125, 0.14], [0.1, 0.13], [0, 0.12]], PAL.paper, { seg: 8 }); k.ring(0.14, by + 0.12, bz + 0.62, 0.04, 0.016, PAL.paper, { axis: 'z', seg: 6, tube: 3 }); });
  // cups in waiting
  for (const [x, z, n] of [[0.58, 0.32, 2], [-0.58, 0.32, 1], [0.6, -0.1, 1]] as const) for (let i = 0; i < n; i++) k.cyl(x, by + i * 0.13, z, 0.075, 0.13, i ? PAL.stampRed : PAL.paper, { r2: 0.11, seg: 6, bevel: 0 });
  k.lvl(2, 5, () => { k.box(-0.56, by, -0.3, 0.3, 0.42, 0.3, PAL.officeBlue, { r: 0.03 }); k.decal('coffee', -0.56, by + 0.22, -0.145, 0.24, 0.24, PAL.paper); });
  k.lvl(4, 5, () => { k.pipe([[0.46, by + 0.4, bz], [0.7, by + 0.5, bz], [0.7, by + 0.2, bz + 0.05]], 0.03, 'trim', { steps: 4, seg: 4 }); });
  k.lvl(5, 5, () => k.cyl(0, by + 1.4, bz + 0.05, 0.07, 0.1, PAL.gold, { r2: 0.1, seg: 5, bevel: 0 }));
  k.box(0, 0.16, 0.6, 0.44, 0.34, 0.03, PAL.paper, { r: 0 }); k.decal('coffee', 0, 0.33, 0.618, 0.32, 0.32, PAL.paper);
  k.lamp(0.56, by, 0.58, 0.05); k.plaque(0, 0.62, 0.67);
  k.pickHeight = 2;
  return (a) => {
    const p = a.p, r = a.run, pour = bump(0.2, 0.26, 0.7, 0.76, p) * r, hum = Math.sin(a.time * 30) * 0.004 * r;
    pot.sx = pot.sz = 1 + pour * 0.035 * (1 + Math.sin(a.time * 6)) + hum; pot.sy = 1 - pour * 0.02 + bump(0.78, 0.84, 0.86, 0.98, p) * 0.05 * r;
    lever.rx = 0.9 * bump(0.06, 0.2, 0.66, 0.8, p) * r; drip.sy = pour; drip.sx = drip.sz = pour > 0.05 ? 1 : 0;
    const out = smooth(0.8, 0.92, p) * r; cup.x = out * 0.3; cup.s = p > 0.92 ? 1 - smooth(0.92, 0.97, p) * r : p < 0.12 ? 1 - r + r * smooth(0, 0.1, p) : 1;
    if (r > 0.5) { if (a.hit(0.8)) { a.emit('steam', 0.34, by + 0.75, bz + 0.2, 4, 0.5, 0.5, 0.3); a.emit('steam', -0.34, by + 0.75, bz + 0.2, 4, -0.5, 0.5, 0.3); } if (a.chance(1.2)) a.emit('steam', 0, by + 0.25, bz + 0.62, 1); }
  };
};

const plant: ModelFn = (k) => {
  const g = [PAL.leaf, PAL.leafDark, mix(PAL.leaf, PAL.leafDark, 0.5)] as const;
  const potGeo = (c: Colour, rim: Colour) => {
    k.lathe(0, 0.06, 0, [[0.33, 0], [0.47, 0.46]], c, { seg: 11 }); k.lathe(0, 0.5, 0, [[0.5, 0], [0.54, 0.03], [0.54, 0.13], [0.5, 0.16], [0.42, 0.13]], rim, { seg: 11 });
  };
  k.cyl(0, 0, 0, 0.5, 0.07, PAL.concreteDark, { seg: 10, bevel: 0 });
  k.lvl(1, 4, () => potGeo(PAL.terracotta, tint(PAL.terracotta, 0.12))); k.lvl(5, 5, () => potGeo(PAL.gold, PAL.gold));
  k.lathe(0, 0.615, 0, [[0.47, 0], [0, 0.03]], PAL.woodDark, { seg: 12, surf: 'fabric' });
  // a friendly face
  for (const s of [-1, 1]) { k.ball(s * 0.12, 0.4, 0.45, 0.042, PAL.ink, { seg: 5, scale: [1, 1.3, 0.6] }); k.ball(s * 0.22, 0.32, 0.392, 0.045, 0xe8907c, { seg: 4, scale: [1.1, 0.7, 0.6] }); }
  k.ring(0, 0.35, 0.455, 0.055, 0.014, PAL.ink, { axis: 'z', start: 0.3, arc: 2.5, seg: 4, tube: 3 });
  const stem = (pts: V3[]) => k.pipe(pts, 0.035, PAL.leafDark, { steps: 2, seg: 4 });
  const mids: V3 = [0, 0.56, 0];
  const low = k.part(mids, () => { for (let i = 0; i < 5; i++) { const y = i * 1.257 + 0.35; leaf(k, Math.sin(y) * 0.08, 0.58, Math.cos(y) * 0.08, 0.68, 0.36, y, 1.05, 1.5, g[i % 3]!, true); } });
  const mid = k.part(mids, () => { stem([[0, 0.55, 0], [0.03, 0.8, 0.02], [0, 1.05, 0]]); for (let i = 0; i < 4; i++) { const y = i * 1.571 + 0.9; leaf(k, 0.02, 0.8 + i * 0.05, 0, 0.6, 0.34, y, 1.0, 1.15, g[(i + 1) % 3]!, true); } });
  const top = k.part([0, 0.95, 0], () => { for (let i = 0; i < 3; i++) leaf(k, 0, 1.02, 0, 0.52, 0.27, i * 2.09 + 0.2, 1.3, 0.75, g[(i * 2) % 3]!); }, mid);
  k.into(low, () => k.lvl(3, 5, () => { for (let i = 0; i < 3; i++) { const y = i * 2.09; leaf(k, Math.sin(y) * 0.1, 0.6, Math.cos(y) * 0.1, 0.86, 0.36, y, 1.25, 1.7, g[(i + 2) % 3]!, true); } }));
  const bloom = (x: number, y: number, z: number, R: number, c: Colour) => { k.pipe([[0, 1.02, 0], [x, y, z]], 0.02, PAL.leafDark, { seg: 3, steps: 1 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.ball(x + Math.cos(a) * R, y + Math.sin(a) * R * 0.75, z + Math.sin(a) * -R * 0.6, R * 0.82, c, { seg: 4, scale: [1, 0.8, 0.8] }); } k.ball(x, y + 0.03, z + 0.05, R * 0.75, PAL.gold, { seg: 5 }); };
  k.into(top, () => { k.lvl(2, 5, () => bloom(0.2, 1.42, 0.24, 0.095, 0xe07a86)); k.lvl(4, 5, () => { leaf(k, 0, 1.1, 0, 0.6, 0.3, 1.3, 1.45, 0.5, PAL.leaf); leaf(k, 0, 1.1, 0, 0.6, 0.3, 4.4, 1.45, 0.5, PAL.leaf); bloom(-0.24, 1.6, 0.1, 0.11, PAL.stampRed); }); });
  k.plaque(0, 0.14, 0.42);
  k.pickHeight = 1.5;
  return (a) => { const t = a.time; low.rx = Math.sin(t * 0.9) * 0.02; low.ry = Math.sin(t * 0.7) * 0.05; low.sy = 1 + Math.sin(t * 1.3) * 0.02; mid.rz = Math.sin(t * 0.8) * 0.045; mid.rx = Math.cos(t * 0.65) * 0.035; top.rz = Math.sin(t * 0.8 - 0.7) * 0.08; top.ry = Math.sin(t * 0.5) * 0.12; if (a.chance(0.05)) a.emit('leaf', 0.1, 1.2, 0.2, 1); };
};

const officeCat: ModelFn = (k) => {
  const fur = mix(PAL.terracotta, PAL.brass, 0.55), dark = mix(PAL.terracotta, PAL.woodDark, 0.25), cream = new THREE.Color(PAL.paper), S = { surf: 'skin' } as const;
  // throne of unfinished business
  k.box(0, 0, 0, 1.3, 0.1, 1.2, PAL.wood, { r: 0 });
  for (const [y, ry, c, x] of [[0.09, 0.06, PAL.officeBlue, 0], [0.24, -0.12, PAL.sage, 0.03], [0.39, 0.1, PAL.brass, -0.02]] as const) { k.box(x, y, 0, 1.18, 0.15, 1.0, c, { rot: [0, ry, 0], r: 0, surf: 'paint' }); k.box(x, y + 0.025, 0.012, 1.1, 0.1, 1.0, PAL.paper, { rot: [0, ry, 0], r: 0 }); }
  k.box(0, 0.54, 0, 1.24, 0.17, 1.06, PAL.stampRed, { r: 0.075, surf: 'fabric' }); k.lvl(3, 5, () => { k.box(0, 0.605, 0, 1.29, 0.045, 1.11, 'trim', { r: 0 }); });
  const y0 = 0.69;
  const body = k.part([-0.3, y0, -0.06], () => {
    k.ball(-0.06, y0 + 0.24, -0.08, 0.33, fur, { scale: [1.2, 0.86, 0.92], seg: 11, ...S }); k.ball(-0.24, y0 + 0.2, -0.04, 0.28, fur, { seg: 8, scale: [0.95, 0.9, 1.08], ...S });
    for (const [x, s] of [[-0.28, 0.9], [-0.08, 1.02], [0.12, 0.93]] as const) k.ring(x, y0 + 0.235, -0.08, 0.27 * s, 0.035, dark, { axis: 'x', start: 1.75, arc: 2.78, seg: 5, tube: 3 });
  });
  const legs = k.part([0, y0 + 0.2, 0], () => { for (const [x, z] of [[-0.32, 0.1], [-0.32, -0.22], [0.2, 0.08], [0.2, -0.22]] as const) { k.cyl(x, y0, z, 0.075, 0.32, fur, { seg: 4, bevel: 0, ...S }); k.ball(x + 0.03, y0 + 0.04, z, 0.085, cream, { seg: 4, scale: [1.2, 0.6, 1], ...S }); } });
  const paws = k.part([0.2, y0, 0.2], () => { for (const z of [0.12, 0.3]) k.ball(0.36, y0 + 0.05, z, 0.085, cream, { seg: 4, scale: [1.5, 0.65, 1], ...S }); });
  // head: big, round, looks towards the front right corner
  const hx = 0.3, hy = y0 + 0.24, hz = 0.16;
  const head = k.part([hx - 0.12, hy, hz - 0.1], () => {
    const f = 0.62, c = Math.cos(f), s = Math.sin(f), at = (u: number, v: number, d: number): V3 => [hx + d * s + u * c, hy + v, hz + d * c - u * s];
    k.ball(hx, hy, hz, 0.25, fur, { seg: 10, scale: [1.08, 0.92, 1.0], rot: [0, f, 0], ...S });
    for (const e of [-1, 1]) {
      const p = at(e * 0.15, 0.24, -0.02); k.cyl(p[0], p[1] - 0.12, p[2], 0.11, 0.24, fur, { r2: 0, seg: 4, bevel: 0, rot: [0, f + 0.785, 0], ...S });
      const q = at(e * 0.148, 0.225, 0.045); k.cyl(q[0], q[1] - 0.08, q[2], 0.065, 0.16, 0xe8a48e, { r2: 0, seg: 3, bevel: 0, rot: [0, f, 0], ...S });
      const m = at(e * 0.055, -0.075, 0.2); k.ball(m[0], m[1], m[2], 0.085, cream, { seg: 6, scale: [1, 0.8, 0.9], ...S });
      for (const w of [-0.05, -0.1]) { const b = at(e * 0.22, w, 0.17); k.box(b[0], b[1], b[2], 0.2, 0.012, 0.012, PAL.paper, { r: 0, rot: [0, f - e * 0.35, e * (w + 0.06) * 3] }); }
    }
    const n = at(0, -0.025, 0.275); k.ball(n[0], n[1], n[2], 0.032, 0xd8705e, { seg: 4, scale: [1.2, 0.8, 1] });
    for (const u of [-0.07, 0, 0.07]) { const b = at(u, 0.2 - Math.abs(u) * 0.4, 0.1); k.box(b[0], b[1] - 0.02, b[2], 0.03, 0.04, 0.17, dark, { r: 0, rot: [0.75, f, 0] }); }
    k.lvl(5, 5, () => { const p = at(0, 0.21, 0); k.cyl(p[0], p[1], p[2], 0.09, 0.12, PAL.gold, { r2: 0.13, seg: 6, bevel: 0 }); });
    k.lvl(2, 5, () => { const p = at(0, -0.21, 0.13); k.ball(p[0], p[1], p[2], 0.06, 'trim', { seg: 5 }); });
  });
  const face = (open: boolean) => k.part([hx, hy + 0.045, hz], () => {
    const f = 0.62, c = Math.cos(f), s = Math.sin(f);
    for (const e of [-1, 1]) { const u = e * 0.115, d = 0.212, x = hx + d * s + u * c, z = hz + d * c - u * s; if (open) { k.ball(x, hy + 0.045, z, 0.056, PAL.paper, { seg: 6, scale: [1, 1.15, 0.6], rot: [0, f, 0] }); k.ball(x + 0.028 * s, hy + 0.045, z + 0.028 * c, 0.043, PAL.ink, { seg: 6, scale: [0.95, 1.25, 0.5], rot: [0, f, 0] }); } else k.ring(x, hy + 0.05, z, 0.045, 0.012, PAL.ink, { axis: 'z', start: 0.35, arc: 2.44, seg: 4, tube: 3, rot: [0, f, 0] }); }
  }, head);
  const awake = face(true), asleep = face(false);
  // tail curls around the front; the tip has a life of its own
  const tail = k.part([-0.42, y0 + 0.12, -0.1], () => k.pipe([[-0.36, y0 + 0.14, -0.22], [-0.54, y0 + 0.09, 0.0], [-0.42, y0 + 0.08, 0.26], [-0.16, y0 + 0.08, 0.36]], 0.07, fur, { steps: 6, seg: 5, surf: 'skin' }));
  const tip = k.part([-0.18, y0 + 0.08, 0.36], () => { k.pipe([[-0.2, y0 + 0.08, 0.35], [-0.04, y0 + 0.08, 0.39], [0.1, y0 + 0.1, 0.38]], 0.068, dark, { steps: 3, seg: 5, surf: 'skin' }); k.ball(0.11, y0 + 0.1, 0.38, 0.072, cream, { seg: 6, ...S }); }, tail);
  k.plaque(0, 0.31, 0.545);
  k.pickHeight = 1.35;
  return (a) => {
    const T = 21, u = (a.time + a.seed * T) % T, up = bump(13, 13.8, 18.6, 19.8, u), str = bump(13.9, 14.7, 15.3, 16, u), look = bump(16, 16.4, 18.2, 18.7, u), br = Math.sin(a.time * 1.7);
    body.sy = 1 + (br * 0.035 + 0.01) * (1 - up); body.sz = 1 + br * 0.015 * (1 - up); body.y = up * 0.17 + str * 0.02; body.rz = -str * 0.3; body.sx = 1 + str * 0.14;
    legs.sy = 0.15 + up * 0.95; legs.y = up * 0.02 - (1 - up) * 0.1; legs.s = up < 0.04 ? 0 : 1; if (up >= 0.04) legs.sy = 0.2 + up * 0.8; legs.rz = str * 0.12;
    paws.s = 1 - up * 0.98; paws.x = -up * 0.15;
    head.y = up * 0.26 - (1 - up) * 0.06 - str * 0.2 + br * 0.012 * (1 - up); head.x = str * 0.1; head.rz = -(1 - up) * 0.12 - str * 0.15; head.rx = (1 - up) * 0.12 - str * 0.25;
    head.ry = look * Math.sin((u - 16) * 2.7) * 0.75; const blink = u > 13.3 && u < 19 && (u < 14.2 || u > 16) && (u * 1.3) % 1 > 0.07; awake.s = blink ? 1 : 0; asleep.s = blink ? 0 : 1;
    tail.ry = up * -0.25; tail.y = up * 0.2; tail.rx = -up * 1.15; const tw = Math.max(0, Math.sin(a.time * 0.9)) * Math.sin(a.time * 7); tip.ry = -(0.12 + 0.3 * Math.max(0, tw)) + 0.1; tip.rx = -up * 0.5 - Math.max(0, tw) * 0.25;
    if (up < 0.1 && a.chance(0.8)) a.emit('zzz', 0.42, y0 + 0.5, 0.25, 1, 0.12, 0.15, 0); if (a.chance(up > 0.5 ? 0.6 : 0.09) || a.pulse > 0.95) a.emit('heart', 0.25, y0 + 0.6, 0.15, 1);
  };
};

const elevatorMusic: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.1, 0.14);
  const bl = PAL.officeBlue;
  k.box(0, 0.1, 0, 1.36, 0.16, 1.16, PAL.brass, { r: 0.04 }); k.box(0, 0.24, 0, 1.22, 0.78, 1.0, bl, { r: 0.09 });
  for (const s of [-1, 1]) { k.box(s * 0.56, 0.24, 0.42, 0.2, 0.86, 0.26, 'trim', { r: 0.04 }); k.box(s * 0.63, 0.24, -0.1, 0.08, 0.6, 0.5, 'trim', { r: 0 }); }
  k.box(0, 1.0, 0, 1.32, 0.1, 1.1, PAL.wood, { r: 0.03 });
  // sunburst grille
  for (let i = -2; i <= 2; i++) k.box(i * 0.15, 0.34, 0.51, 0.085, 0.56 - Math.abs(i) * 0.1, 0.05, PAL.brass, { r: 0 }); k.box(0, 0.3, 0.495, 0.84, 0.64, 0.03, 0xffb84a, { r: 0, surf: 'glow' });
  // record on a plinth
  const rx = 0.2, rz = 0.14, ry = 1.1; k.cyl(rx, ry, rz, 0.36, 0.05, PAL.brass, { seg: 14, bevel: 0 });
  const rec = k.part([rx, ry, rz], () => { k.cyl(rx, ry + 0.06, rz, 0.4, 0.035, PAL.ink, { seg: 16, bevel: 0 }); k.cyl(rx, ry + 0.09, rz, 0.15, 0.015, PAL.stampRed, { seg: 10, bevel: 0 }); k.decal('note', rx, ry + 0.108, rz, 0.17, 0.17, PAL.stampRed, { rot: [-Math.PI / 2, 0, 0] }); k.box(rx + 0.27, ry + 0.085, rz, 0.18, 0.015, 0.03, 0x8a8790, { r: 0 }); });
  const armp = k.part([0.5, ry + 0.1, -0.3], () => { k.cyl(0.5, ry, -0.3, 0.07, 0.16, PAL.brass, { seg: 6, bevel: 0 }); k.box(0.45, ry + 0.13, -0.08, 0.04, 0.04, 0.46, PAL.brass, { r: 0, rot: [0, 0.22, 0] }); });
  // horn: neck from the back, fat bell to the front
  const hx = -0.24, hy = 1.86, hz = -0.08;
  k.pipe([[-0.42, 1.08, -0.3], [-0.5, 1.35, -0.42], [-0.36, 1.68, -0.46], [hx, hy - 0.1, hz - 0.3]], 0.085, PAL.brass, { steps: 7, seg: 7 });
  const horn = k.part([hx, hy - 0.1, hz - 0.3], () => {
    const rot: V3 = [Math.PI / 2 - 0.28, 0, -0.18]; k.lathe(hx, hy - 0.1, hz - 0.32, [[0.08, 0], [0.12, 0.2], [0.22, 0.42], [0.42, 0.6], [0.6, 0.68], [0.6, 0.72], [0.4, 0.64], [0.2, 0.46], [0, 0.4]], PAL.terracotta, { rot, seg: 14 });
    const u = new THREE.Vector3(0, 0.69, 0).applyEuler(new THREE.Euler(...rot)); k.ring(hx + u.x, hy - 0.1 + u.y, hz - 0.32 + u.z, 0.6, 0.045, 'trim', { rot, seg: 16, tube: 4 });
  });
  k.lvl(4, 5, () => { for (const s of [-1, 1]) k.ball(s * 0.56, 1.16, 0.42, 0.085, PAL.gold, { seg: 6, surf: 'glow' }); });
  k.lvl(3, 5, () => { for (const s of [-1, 1]) k.box(s * 0.7, 0.1, 0.42, 0.12, 0.62, 0.2, 'trim', { r: 0 }); });
  k.lamp(0.54, 1.1, 0.4, 0.05); k.plaque(0, 0.18, 0.585);
  k.pickHeight = 2.3;
  return (a) => {
    const b = a.t * 1.5 * Math.PI * 2 * 0.75, beat = Math.pow(Math.max(0, Math.sin(b)), 3) * a.run; horn.s = 1 + beat * 0.09; horn.rz = Math.sin(b * 0.5) * 0.05 * a.run; horn.rx = beat * -0.05;
    rec.ry = -a.t * 3.4; rec.rx = 0.012; armp.ry = Math.sin(a.t * 0.4) * 0.06 + (1 - a.run) * 0.5; if (a.run > 0.5 && a.chance(1.1)) a.emit('note', hx, hy, hz + 0.45, 1, 0, 0.1, 0.5);
  };
};

const brassBand: ModelFn = (k) => {
  k.box(0, 0, 0, 5.8, 0.14, 3.8, PAL.concreteDark, { r: 0 }); k.box(0, 0.12, -0.05, 5.6, 0.3, 3.4, PAL.wood, { r: 0.05 }); k.box(0, 0.16, 1.66, 5.5, 0.2, 0.06, PAL.stampRed, { r: 0 });
  for (let i = -5; i <= 5; i++) k.plate(i * 0.5, 0.35, 1.71, [[-0.22, 0], [0.22, 0], [0, -0.2]], 0.03, i % 2 ? PAL.paper : PAL.brass, { bevel: 0 });
  k.box(0.1, 0.4, -0.95, 2.0, 0.26, 1.3, PAL.officeBlue, { r: 0 }); k.box(0.1, 0.6, -0.95, 2.08, 0.08, 1.38, 'trim', { r: 0.02 });
  // posts and bunting
  for (const s of [-1, 1]) { k.box(s * 2.65, 0.4, -1.5, 0.16, 2.25, 0.16, PAL.wood, { r: 0 }); k.ball(s * 2.65, 2.74, -1.5, 0.14, 'trim', { seg: 6 }); }
  const cols = [PAL.stampRed, PAL.paper, PAL.officeBlue, PAL.brass, PAL.sage]; const bunt = k.part([0, 2.62, -1.5], () => { for (let i = 0; i < 10; i++) { const t = (i + 0.5) / 10, y = 2.62 - Math.sin(t * Math.PI) * 0.42; k.plate(-2.6 + t * 5.2, y, -1.5, [[-0.21, 0], [0.21, 0], [0, -0.42]], 0.03, cols[i % 5]!, { bevel: 0, rot: [0, 0, Math.cos(t * Math.PI) * -0.25] }); } });
  const uni = { hat: 'cap', hatColor: PAL.officeBlue, cloth: PAL.stampRed, trim: PAL.brass, outfit: 'plain' } as const;
  const tubaMan = colleague(k, 0.1, 0.68, -1.0, { seed: 4, look: { ...uni, hair: 'bald', girth: 1.14 } });
  const trumpeter = colleague(k, -1.95, 0.42, 0.1, { seed: 9, ry: 0.3, look: { ...uni, hair: 'bun', height: 0.96 } });
  const drummer = colleague(k, 1.95, 0.42, 0.05, { seed: 14, ry: -0.25, look: { ...uni, hair: 'bald', girth: 1.08 } });
  const cymbal = colleague(k, -0.75, 0.42, 0.62, { seed: 27, look: { ...uni, hair: 'bob', height: 0.9 } });
  // tuba: the big silhouette
  const tuba = k.part([0.1, 1.25, -0.62], () => {
    k.lathe(0.42, 1.55, -0.66, [[0.13, 0], [0.17, 0.35], [0.26, 0.72], [0.5, 1.06], [0.74, 1.2], [0.74, 1.25], [0.48, 1.14], [0.22, 0.84], [0, 0.78]], PAL.brass, { seg: 14, rot: [0.4, 0, -0.16] });
    k.ring(0.14, 1.4, -0.56, 0.36, 0.11, PAL.brass, { axis: 'z', seg: 12, tube: 5 }); k.ring(0.14, 1.4, -0.4, 0.2, 0.06, PAL.gold, { axis: 'z', seg: 9, tube: 3 }); k.pipe([[-0.12, 1.55, -0.48], [-0.1, 1.72, -0.55], [0.06, 1.76, -0.62]], 0.045, PAL.brass, { steps: 3, seg: 5 });
  }, tubaMan.body);
  const trumpet = k.part([-1.85, 1.42, 0.5], () => { const r = 0.3; const q: V3 = [Math.PI / 2 - 0.25, r, 0]; k.lathe(-1.84, 1.46, 0.44, [[0.035, 0], [0.04, 0.42], [0.09, 0.56], [0.2, 0.66], [0, 0.6]], PAL.gold, { seg: 9, rot: q }); k.box(-1.79, 1.36, 0.66, 0.08, 0.16, 0.24, PAL.brass, { r: 0, rot: [-0.25, r, 0] }); }, trumpeter.body);
  // bass drum on the belly, mallet in the hand
  const drum = k.part([1.8, 1.02, 0.62], () => { const R: V3 = [0, -0.25, 0]; k.cyl(1.8, 1.02, 0.62, 0.48, 0.44, PAL.officeBlue, { axis: 'z', seg: 14, rot: R, bevel: 0 }); const c = Math.cos(-0.25), s = Math.sin(-0.25); k.cyl(1.8 + s * 0.235, 1.02, 0.62 + c * 0.235, 0.44, 0.03, PAL.paper, { axis: 'z', seg: 14, rot: R, bevel: 0 }); k.ring(1.8 + s * 0.22, 1.02, 0.62 + c * 0.22, 0.48, 0.045, 'trim', { axis: 'z', seg: 14, tube: 4, rot: R }); k.decal('stampMark', 1.8 + s * 0.258, 1.02, 0.62 + c * 0.258, 0.6, 0.6, PAL.paper, { rot: R }); }, drummer.body);
  k.into(drummer.handL, () => { k.box(2.42, 1.0, 0.3, 0.05, 0.05, 0.5, PAL.wood, { r: 0 }); k.ball(2.42, 1.03, 0.58, 0.12, PAL.paper, { seg: 6 }); });
  k.into(cymbal.handL, () => k.cyl(-0.42, 1.06, 0.72, 0.34, 0.05, PAL.gold, { axis: 'x', seg: 12, bevel: 0 })); k.into(cymbal.handR, () => k.cyl(-1.08, 1.06, 0.72, 0.34, 0.05, PAL.gold, { axis: 'x', seg: 12, bevel: 0 }));
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.box(s * 2.5, 0.42, 1.25, 0.34, 0.3, 0.34, PAL.terracotta, { r: 0 }); k.ball(s * 2.5, 0.9, 1.25, 0.26, PAL.leaf, { seg: 7 }); } });
  k.lvl(4, 5, () => { for (const s of [-1, 1]) { k.box(s * 2.65, 0.4, 1.45, 0.1, 0.9, 0.1, 'trim', { r: 0 }); k.ball(s * 2.65, 1.4, 1.45, 0.14, PAL.gold, { seg: 6, surf: 'glow' }); } });
  k.lvl(5, 5, () => { k.box(0, 2.56, -1.52, 5.3, 0.09, 0.09, PAL.gold, { r: 0 }); k.plate(0, 2.62, -1.52, [[-0.9, 0], [0.9, 0], [0.6, 0.34], [0, 0.6], [-0.6, 0.34]], 0.1, PAL.gold, { bevel: 0 }); k.decal('note', 0, 2.86, -1.46, 0.42, 0.42, PAL.gold); });
  k.lamp(2.4, 0.14, 1.78, 0.07); k.plaque(0, 0.25, 1.74);
  k.pickHeight = 2.9;
  return (a) => {
    const r = a.run, b = a.t * 1.9, f = b % 1, n = Math.floor(b), hit = Math.exp(-f * 5) * r, sway = Math.sin(b * Math.PI) * r, br = Math.sin(a.time * 2) * 0.012;
    const off = Math.floor(b + 0.5), fo = (b + 0.5) % 1, hit2 = Math.exp(-fo * 5) * r;
    tubaMan.body.rz = sway * 0.09; tubaMan.body.sy = 1 + br - (n % 2 ? 0 : hit * 0.08); tuba.s = 1 + (n % 2 ? 0 : hit * 0.07); tubaMan.handL.x = -0.1; tubaMan.handL.z = 0.3; tubaMan.handL.y = 0.12; tubaMan.handR.x = 0.12; tubaMan.handR.z = 0.32; tubaMan.handR.y = 0.05;
    trumpeter.body.rx = -0.06 - hit2 * 0.14; trumpeter.body.y = hit2 * 0.05; trumpeter.body.sy = 1 + br; trumpeter.handL.x = -0.28; trumpeter.handL.z = 0.36; trumpeter.handL.y = 0.32; trumpeter.handR.x = 0.42; trumpeter.handR.z = 0.42; trumpeter.handR.y = 0.3; trumpet.rx = (1 - r) * 0.7;
    drummer.body.rz = -sway * 0.06; drummer.body.sy = 1 - br; drummer.handL.z = 0.12 + (1 - hit) * 0.05; drummer.handL.x = -0.02 + (1 - hit) * 0.14 * r; drummer.handL.ry = -0.6 + (1 - hit) * 0.9 * r; drummer.handL.z += 0.24; drummer.handR.z = 0.3; drummer.handR.y = 0.35; drum.s = 1 + hit * 0.035;
    const open = off % 2 ? Math.min(1, fo * 2.2) : 1 - fo * fo * fo, o = r * open + (1 - r) * 0.5; cymbal.handL.x = -0.27 + o * 0.22; cymbal.handR.x = 0.27 - o * 0.22; cymbal.handL.z = cymbal.handR.z = 0.3; cymbal.handL.y = 0.12 + o * 0.12; cymbal.handR.y = 0.12 - o * 0.05; cymbal.handL.rz = -o * 0.3; cymbal.handR.rz = o * 0.3; cymbal.body.y = (off % 2 ? hit2 : 0) * 0.07; cymbal.body.ry = sway * 0.12;
    bunt.rx = Math.sin(a.time * 1.6) * 0.12;
    if (r > 0.5) { const m = a.mem; if (m[0] !== n) { m[0] = n; if (n % 2 === 0) a.emit('note', 0.6, 2.75, -0.1, 1, 0, 0.6, 0.5); } if (m[1] !== off) { m[1] = off; if (off % 2) a.emit('star', -0.75, 1.25, 1.0, 2); else a.emit('note', -1.65, 1.7, 1.1, 1, 0.1, 0.3, 0.5); } }
  };
};

export const staffModels: Partial<Record<MachineId, ModelFn>> = { internOffice, coffeeMachine, plant, officeCat, elevatorMusic, brassBand };
