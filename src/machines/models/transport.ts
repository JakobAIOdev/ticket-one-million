import { PAL } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { beltStraight } from '../belts';
import { BELT_TOP, bump, slam, type Kit, type ModelFn, type V3 } from '../kit';

/** Shared bed of the one-cell junction boxes: belts on all four sides meeting under a hood. */
function junction(k: Kit, outs: ('n' | 'e' | 's' | 'w')[], accent: number): void {
  k.autoPorts = false;
  k.box(0, 0, 0, 1.98, 0.24, 1.98, PAL.concreteDark, { r: 0.05 });
  const ry = { n: 0, e: -Math.PI / 2, s: Math.PI, w: Math.PI / 2 };
  for (const s of ['n', 'e', 's', 'w'] as const) {
    const a = ry[s], c = Math.cos(a), n = Math.sin(a), out = outs.includes(s), p = (x: number, y: number, z: number): V3 => [x * c + z * n, y, -x * n + z * c];
    k.conveyor(...p(0, BELT_TOP, -0.72), 1.24, 0.56, { ry: out ? a : a + Math.PI });
    for (const e of [-1, 1]) k.box(...p(e * 0.8, 0.2, -0.8), 0.36, 0.4, 0.36, PAL.wood, { rot: [0, a, 0] });
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * 0.62, 0.2, z * 0.62, 0.2, 0.62, 0.2, accent);
  k.box(0, 0.8, 0, 1.56, 0.2, 1.56, PAL.concrete, { r: 0.07 });
  k.box(0, 0.98, 0, 1.2, 0.05, 1.2, 'trim', { r: 0.02 });
  k.box(0, 0.22, 0, 1.0, 0.1, 1.0, PAL.rubber, { r: 0 });
}
const splitter: ModelFn = (k) => {
  junction(k, ['n', 'e', 'w'], PAL.terracotta);
  const arm = k.part([0, 1.05, 0], () => {
    k.cyl(0, 1.02, 0, 0.26, 0.12, PAL.officeBlue);
    k.plate(0, 1.18, -0.08, [[-0.13, -0.3], [0.13, -0.3], [0.13, 0.1], [0.32, 0.1], [0, 0.5], [-0.32, 0.1], [-0.13, 0.1]], 0.1, PAL.paper, { rot: [-Math.PI / 2, 0, 0], surf: 'paint' });
    k.ball(0, 1.27, 0, 0.09, PAL.brass);
  });
  return (a) => { const k3 = Math.floor(a.t * 1.2) % 3, f = (a.t * 1.2) % 1, e = Math.min(1, f * 4), s = e * e * (3 - 2 * e), A = [1.57, 0, -1.57]; arm.ry = A[(k3 + 2) % 3]! + (A[k3]! - A[(k3 + 2) % 3]!) * s; };
};
const merger: ModelFn = (k) => {
  junction(k, ['n'], PAL.officeBlue);
  for (const [x, z, r] of [[-0.36, 0.12, -1.1], [0.36, 0.12, 1.1], [0, 0.42, 0]] as const) k.plate(x, 1.07, z, [[-0.06, -0.16], [0.06, -0.16], [0.06, 0.04], [0.16, 0.04], [0, 0.2], [-0.16, 0.04], [-0.06, 0.04]], 0.07, PAL.paper, { rot: [-Math.PI / 2, 0, r], surf: 'paint' });
  const roller = k.part([0, 1.08, -0.42], () => { k.cyl(0, 1.08, -0.42, 0.1, 0.8, PAL.brass, { axis: 'x' }); for (const x of [-0.25, 0, 0.25]) k.ring(x, 1.08, -0.42, 0.105, 0.025, PAL.rubber, { axis: 'x' }); });
  return (a) => { roller.rx = -a.t * 7; };
};
const tunnel: ModelFn = (k) => {
  k.autoPorts = false;
  // low brick portal, open at both ends; goods dive under the apron
  for (const s of [-1, 1]) {
    k.box(s * 0.84, 0, 0, 0.3, 1.32, 1.86, PAL.terracotta, { r: 0.05 });
    for (const z of [-0.8, 0.8]) k.box(s * 0.84, 0, z, 0.36, 1.06, 0.36, PAL.concrete, { r: 0.06 });
  }
  const arch: [number, number][] = [[-1, 0], [-0.69, 0]]; for (let i = 0; i <= 8; i++) { const a = Math.PI - (i / 8) * Math.PI; arch.push([Math.cos(a) * 0.69, 0.02 + Math.sin(a) * 0.3]); } arch.push([1, 0], [1, 0.52], [-1, 0.52]);
  for (const z of [-0.8, 0.8]) k.plate(0, 0.9, z, arch, 0.3, PAL.concrete);
  k.box(0, 1.28, 0, 1.7, 0.16, 1.34, PAL.officeBlue, { r: 0.05 }); k.box(0, 1.4, 0, 1.3, 0.06, 1.0, 'trim', { r: 0.02 });
  k.conveyor(0, BELT_TOP, 0.78, 1.24, 0.42); k.conveyor(0, BELT_TOP, -0.78, 1.24, 0.42);
  k.conveyor(0, BELT_TOP - 0.13, 0.32, 1.24, 0.62, { tilt: -0.45 }); k.conveyor(0, BELT_TOP - 0.13, -0.32, 1.24, 0.62, { tilt: 0.45 });
  k.box(0, 0.0, 0, 1.5, 0.12, 1.2, 0x17151a, { r: 0, surf: 'rubber' });
  for (const s of [-1, 1]) k.decal('arrowOut', s * 1.0, 0.55, 0, 0.5, 0.5, PAL.terracotta, { rot: [Math.PI / 2, s * Math.PI / 2, 0] });
};
const tubeMail: ModelFn = (k) => {
  k.base();
  k.cyl(0, 0.14, 0, 0.62, 0.95, PAL.officeBlue, { r2: 0.52 });
  k.ring(0, 0.3, 0, 0.62, 0.05, 'trim'); k.ring(0, 1.08, 0, 0.54, 0.06, PAL.brass);
  k.cyl(0, 1.08, 0, 0.44, 0.3, PAL.brass, { r2: 0.34 });
  k.cyl(0, 1.36, 0, 0.3, 1.5, 0x9fd0d2, { surf: 'glass', bevel: 0 });
  for (const y of [1.42, 2.05, 2.72]) k.ring(0, y, 0, 0.31, 0.045, PAL.brass);
  k.ball(0, 2.98, 0, 0.36, PAL.brass, { scale: [1, 0.85, 1] });
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.pipe([[s * 0.5, 0.7, 0.1], [s * 0.8, 0.8, 0.1], [s * 0.8, 1.6, 0.05], [s * 0.32, 2.05, 0]], 0.06, 'trim'); } });
  k.lvl(5, 5, () => k.cyl(0, 3.24, 0, 0.05, 0.5, PAL.gold, { r2: 0.01 }));
  const capsule = k.part([0, 1.6, 0], () => { k.cyl(0, 1.5, 0, 0.315, 0.32, PAL.terracotta); k.ring(0, 1.56, 0, 0.315, 0.03, PAL.gold); k.ring(0, 1.78, 0, 0.315, 0.03, PAL.gold); });
  const needle = k.part([0.0, 0.72, 0.62], () => { k.box(0, 0.72, 0.665, 0.03, 0.15, 0.02, PAL.stampRed, { r: 0 }); });
  k.decal('gauge', 0.62 * 0.7, 0.72, 0.62 * 0.72, 0.01, 0.01, PAL.officeBlue);
  k.lamp(0.72, 0.14, 0.72); k.plaque(0, 0.62, 0.0);
  k.slot('in', 0, 0.44, 0.62, 2);
  return (a) => { const p = a.p; capsule.y = bump(0.1, 0.5, 0.5, 0.5, p) * 1.05; capsule.s = p > 0.52 ? 0 : 1; capsule.ry = a.t * 3; needle.rz = Math.sin(a.t * 9) * 0.6 * a.run; if (a.hit(0.5) && a.run > 0.5) a.emit('steam', 0, 3.1, 0, 3); };
};
const formCannon: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.16);
  k.cyl(0.25, 0.14, -0.25, 1.3, 0.22, PAL.wood, { seg: 24 }); k.ring(0.25, 0.36, -0.25, 1.22, 0.06, PAL.brass);
  for (const s of [-1, 1]) {
    k.box(0.25 + s * 0.72, 0.34, -0.25, 0.22, 1.1, 1.0, PAL.officeBlue, { taper: [1, 0.5] });
    k.cyl(0.25 + s * 0.9, 1.25, -0.25, 0.2, 0.14, 'trim', { axis: 'x' });
    k.cyl(0.25 + s * 1.0, 0.72, -0.25, 0.44, 0.14, PAL.woodDark, { axis: 'x' }); k.ring(0.25 + s * 1.0, 0.72, -0.25, 0.44, 0.06, PAL.brass, { axis: 'x' });
    for (let i = 0; i < 3; i++) k.box(0.25 + s * 1.09, 0.69, -0.25, 0.04, 0.06, 0.8, PAL.brass, { rot: [(i * Math.PI) / 3, 0, 0], r: 0 });
  }
  // barrel points up and north; the recoil part slides along its axis
  const tilt = -0.62, piv: V3 = [0.25, 1.25, -0.25], dirY = Math.cos(tilt), dirZ = Math.sin(tilt);
  const on = (d: number, r = 0): V3 => [piv[0], piv[1] + dirY * d - dirZ * r, piv[2] + dirZ * d + dirY * r];
  const barrel = k.part(piv, () => {
    const b = on(-0.75);
    k.lathe(b[0], b[1], b[2], [[0, -0.12], [0.3, -0.08], [0.5, 0.1], [0.54, 0.4], [0.47, 0.9], [0.42, 1.6], [0.44, 2.0], [0.56, 2.12], [0.56, 2.28], [0.4, 2.28], [0.38, 1.5], [0, 1.5]], PAL.terracotta, { rot: [tilt, 0, 0], seg: 20 });
    for (const [d, r] of [[-0.35, 0.55], [0.3, 0.48], [0.85, 0.445]] as const) { const p = on(d); k.ring(p[0], p[1], p[2], r, 0.05, 'trim', { rot: [tilt, 0, 0] }); }
    const m = on(1.45); k.ring(m[0], m[1], m[2], 0.55, 0.06, PAL.brass, { rot: [tilt, 0, 0] });
    const e = on(-0.92); k.ball(e[0], e[1], e[2], 0.15, PAL.brass);
    const s = on(0.05, 0.53); k.decal('stampMark', s[0], s[1], s[2], 0.5, 0.5, PAL.paper, { rot: [tilt, 0, 0] });
  });
  k.box(-0.95, 0.16, 0.2, 0.3, 0.8, 0.9, PAL.wood); k.slot('in', -1, 0.44, 0.3, 5);
  k.lvl(3, 5, () => { k.box(0.95, 0.16, 1.25, 0.62, 0.46, 0.62, PAL.wood); k.ball(0.85, 0.68, 1.2, 0.13, PAL.rubber); k.ball(1.07, 0.68, 1.32, 0.13, PAL.rubber); });
  k.lamp(1.5, 0.16, 1.5); k.plaque(0.3, 0.33, 1.5);
  k.pickHeight = 2.4;
  return (a) => {
    const r = bump(0, 0.05, 0.08, 0.5, a.p) * a.run; barrel.y = -dirY * r * 0.42; barrel.z = -dirZ * r * 0.42; barrel.rx = Math.sin(a.time * 0.7 + a.seed * 6) * 0.03;
    barrel.sx = barrel.sz = 1 + 0.1 * bump(0.72, 0.96, 0.97, 1, a.p) * a.run;
    if (a.hit(0.02) && a.run > 0.5) { const m = on(1.6); a.emit('smoke', m[0], m[1], m[2], 5, 0, 1.6, -2); a.emit('spark', m[0], m[1], m[2], 6, 0, 2, -3); a.emit('paper', m[0], m[1], m[2], 4, 0, 2, -3); }
  };
};
const storage: ModelFn = (k) => {
  k.base(PAL.woodDark, 0.12, 0.06);
  // open shelf with four bays beside the pass-through
  k.box(0.98, 0.12, 0, 1.9, 0.08, 1.7, PAL.wood);
  for (const x of [0.06, 1.88]) for (const z of [-0.8, 0.8]) { k.box(x, 0.12, z, 0.14, 1.9, 0.14, PAL.officeBlue); k.ball(x, 2.08, z, 0.1, 'trim'); }
  k.box(0.97, 1.86, -0.8, 1.76, 0.12, 0.1, PAL.officeBlue); k.box(0.97, 1.86, 0.8, 1.76, 0.12, 0.1, PAL.officeBlue);
  for (const x of [0.06, 1.88]) k.box(x, 1.86, 0, 0.1, 0.12, 1.6, PAL.officeBlue);
  k.box(0.97, 0.95, -0.82, 1.7, 0.06, 0.06, PAL.brass, { r: 0 });
  k.box(0.97, 1.48, 0.86, 0.9, 0.34, 0.06, PAL.wood); k.decal('lines', 0.97, 1.65, 0.895, 0.6, 0.26, PAL.paper);
  k.box(-1, 0.12, 0, 1.5, 0.22, 0.9, PAL.concrete); k.conveyor(-1, BELT_TOP, 0, 1.16, 1.2);
  k.lvl(2, 5, () => k.box(-1, 1.06, 0, 1.36, 0.08, 1.0, 'trim'));
  k.lvl(4, 5, () => { k.plate(0.97, 2.2, 0.8, [[-0.8, 0], [0.8, 0], [0.5, 0.2], [0, 0.34], [-0.5, 0.2]], 0.1, 'trim'); });
  k.plaque(0.97, 0.18, 0.9);
  for (let i = 0; i < 4; i++) k.slot('out', 0.52 + (i % 2) * 0.86, 0.21, i < 2 ? 0.4 : -0.4, 11, { yaw: Math.PI / 2 });
  k.slots.forEach((s) => { s.yaw = Math.PI / 2; });
};
void slam;
export const transportModels: Partial<Record<MachineId, ModelFn>> = { belt: beltStraight, fastBelt: beltStraight, splitter, merger, tunnel, tubeMail, formCannon, storage };
