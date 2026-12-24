import { PAL } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { bump, lerp, slam, smooth, type ModelFn } from '../kit';
import { CREAM, Web, drum, rod } from './paper';

const DARK = 0x17151a, FILM = 0xa9dcd8, HOT = 0xff7a1e;

const laminator: ModelFn = (k) => {
  k.base();
  k.box(0, 0.14, 0, 1.66, 0.86, 2.94, PAL.sage, { r: 0.09 }); k.box(0, 0.3, 0, 1.72, 0.12, 2.8, 'trim', { r: 0.03 });
  k.box(0, 0.98, 0, 1.5, 0.06, 2.7, CREAM, { r: 0.02 });
  // cheeks that carry the film roll and the hot rollers
  for (const s of [-1, 1]) k.plate(s * 0.76, 0.98, 0.1, [[-0.95, 0], [0.95, 0], [0.95, 0.45], [0.62, 1.1], [0.2, 1.1], [-0.3, 0.62], [-0.95, 0.5]], 0.14, PAL.officeBlue, { rot: [0, -Math.PI / 2, 0] });
  const web = new Web('x', [[0.02, 1.88, 0, 0], [0.42, 1.42, 0.24, 1], [0.74, 1.07, 0, 0]]); web.draw(k, 0, 1.1, FILM);
  const film = k.part([0, 1.98, 0.5], () => {
    rod(k, 'x', 0, 1.98, 0.5, 0.52, 1.16, FILM, { seg: 18, surf: 'glass' }); for (const s of [-1, 1]) { rod(k, 'x', s * 0.62, 1.98, 0.5, 0.6, 0.08, PAL.terracotta, { seg: 18 }); rod(k, 'x', s * 0.74, 1.98, 0.5, 0.15, 0.3, PAL.brass, { seg: 8 }); for (let i = 0; i < 2; i++) k.box(s * 0.67, 1.93, 0.5, 0.04, 0.1, 0.95, PAL.paper, { rot: [i * 1.57 + 0.4, 0, 0], r: 0 }); }
  });
  const r1 = drum(k, 'x', 0, 1.62, -0.42, 0.23, 1.3, PAL.stampRed, PAL.brass, 12);
  rod(k, 'x', 0, 1.18, -0.42, 0.16, 1.3, PAL.rubber, { seg: 10 });
  // glowing heat slot
  k.box(0, 1.0, 0.98, 1.36, 0.42, 0.2, PAL.officeBlue, { r: 0.04 }); const heat = k.part([0, 1.23, 1.09], () => k.box(0, 1.16, 1.085, 1.06, 0.13, 0.03, HOT, { r: 0, surf: 'glow' }));
  for (const s of [-1, 1]) k.box(s * 0.838, 1.14, 0.1, 0.03, 0.12, 0.9, HOT, { r: 0, surf: 'glow' });
  const sheet = k.part([0, 1.08, -0.95], () => k.sheet(0, 1.06, -0.95, 'stamped', { w: 0.8, d: 0.8, h: 0.04, color: 0xe6f6f2 }));
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 0.62, 1.0, -1.2, 0.09, 0.62, PAL.brass, { seg: 8 }); k.ring(s * 0.62, 1.62, -1.2, 0.09, 0.04, 'trim', { seg: 8 }); } });
  k.lvl(4, 5, () => k.box(0, 2.6, 0.5, 1.7, 0.1, 0.5, 'trim', { r: 0.03 })); k.lvl(4, 5, () => { for (const s of [-1, 1]) k.box(s * 0.78, 2.0, 0.5, 0.08, 0.62, 0.24, 'trim', { r: 0 }); });
  k.lvl(5, 5, () => { for (const x of [-0.5, 0, 0.5]) k.ball(x, 2.78, 0.5, 0.12, PAL.gold, { seg: 8 }); });
  k.lamp(0.55, 1.42, 0.98, 0.08); k.plaque(-0.2, 1.52, 1.0);
  k.box(-0.2, 1.4, 0.95, 0.7, 0.24, 0.06, PAL.officeBlue, { r: 0 });
  return (a) => {
    const v = a.t * 0.8; film.rx = v / 0.52; r1.rx = v / 0.23; heat.sy = 1 + 0.25 * Math.sin(a.time * 6) * a.run;
    const p = a.p; sheet.z = 0.55 - 0.85 * smooth(0.1, 0.95, p); sheet.sz = bump(0.08, 0.5, 0.82, 0.97, p) + 0.001;
    if (a.chance(2 * a.run)) a.emit('steam', a.p > 0.5 ? 0.5 : -0.5, 1.5, -0.6, 1); if (a.hit(0.9) && a.run > 0.5) a.emit('star', 0, 1.3, -1.2, 1);
  };
};

const binder: ModelFn = (k) => {
  k.base();
  // lower arm of the giant stapler
  k.box(-0.05, 0.14, 0, 3.6, 0.46, 1.2, PAL.officeBlueDark, { r: 0.08 }); k.box(-1, 0.14, 0, 1.36, 0.5, 2.96, PAL.wood);
  k.box(-0.3, 0.6, 0, 3.0, 0.1, 1.0, 'trim', { r: 0.03 }); k.box(-1, 0.68, 0, 0.9, 0.05, 0.7, PAL.metal, { r: 0 });
  for (const s of [-1, 1]) { k.plate(1.42, 0.55, s * 0.62, [[-0.42, 0], [0.42, 0], [0.34, 0.75], [0.12, 0.92], [-0.12, 0.92], [-0.34, 0.75]], 0.16, PAL.officeBlue); k.cyl(1.42, 1.2, s * 0.74, 0.18, 0.12, PAL.brass, { axis: 'z', seg: 12 }); }
  const jaw = k.part([1.42, 1.2, 0], () => {
    k.plate(0, 1.0, 0, [[-1.8, 0.1], [-1.82, 0.42], [-1.6, 0.62], [-1.1, 0.72], [0.8, 0.86], [1.4, 0.78], [1.72, 0.46], [1.68, 0.1], [1.3, 0], [-1.7, 0]], 0.98, PAL.stampRed, { bevel: 0.08 });
    k.box(-0.1, 0.9, 0, 3.1, 0.12, 0.7, PAL.metal, { r: 0.02 }); k.box(-1.5, 0.78, 0, 0.42, 0.2, 0.62, PAL.brass, { r: 0.03 });
    k.box(-0.15, 1.8, 0, 1.9, 0.08, 0.5, 'trim', { r: 0.03, rot: [0, 0, 0.07] });
    for (const s of [-1, 1]) { k.ball(-1.12, 1.76, s * 0.27, 0.23, PAL.paper, { seg: 12, surf: 'paint' }); k.ball(-1.24, 1.81, s * 0.39, 0.12, PAL.ink, { seg: 8, surf: 'paint' }); }
    k.decal('27b', 0.2, 1.42, 0.497, 0.9, 0.5, PAL.stampRed); k.decal('27b', 0.2, 1.42, -0.497, 0.9, 0.5, PAL.stampRed, { rot: [0, Math.PI, 0] });
    k.lvl(4, 5, () => { for (const x of [-0.7, -0.3, 0.1, 0.5]) k.cyl(x, 1.84 + (x + 0.7) * 0.06, 0, 0.14, 0.26, PAL.gold, { r2: 0, seg: 6 }); });
  });
  const stack = k.part([-1, 0.73, 0], () => { for (let i = 0; i < 5; i++) k.box(-1 + (i % 2) * 0.03, 0.73 + i * 0.05, 0, 0.8, 0.045, 0.94, i % 2 ? 0xf1e6cb : PAL.paper, { r: 0, rot: [0, (i - 2) * 0.03, 0], surf: 'paper' }); k.decal('stamped', -1, 0.985, 0, 0.74, 0.86, PAL.paper, { rot: [-Math.PI / 2, 0, 0] }); });
  const clip = k.part([-1.25, 0.99, 0], () => { k.box(-1.3, 0.72, 0, 0.12, 0.29, 0.97, PAL.stampRed, { r: 0 }); });
  // ribbon spool in front
  k.box(1.1, 0.14, 1.35, 1.0, 0.24, 0.8, PAL.wood); k.box(1.1, 0.3, 1.0, 0.2, 0.75, 0.1, PAL.woodDark, { r: 0.02 });
  const spool = k.part([1.1, 1.0, 1.35], () => { k.cyl(1.1, 1.0, 1.35, 0.46, 0.4, PAL.gold, { axis: 'z', seg: 16, surf: 'fabric' }); for (const s of [-1, 1]) k.cyl(1.1, 1.0, 1.35 + s * 0.24, 0.58, 0.07, PAL.terracotta, { axis: 'z', seg: 18 }); k.cyl(1.1, 1.0, 1.35, 0.14, 0.66, PAL.brass, { axis: 'z', seg: 8 }); for (let i = 0; i < 2; i++) k.box(1.1, 0.95, 1.63, 0.96, 0.1, 0.03, PAL.paper, { r: 0, rot: [0, 0, i * 1.57] }); });
  k.box(0.05, 0.86, 1.3, 1.25, 0.03, 0.26, PAL.gold, { r: 0, rot: [0, 0, 0.52], surf: 'fabric' });
  // finished ring binders behind
  for (const [i, c] of [PAL.officeBlue, PAL.terracotta, PAL.sage, PAL.gold].entries()) { const go = () => { k.box(0.35 + i * 0.36, 0.14, -1.3, 0.3, 0.92, 0.76, c, { r: 0.03, rot: [0, 0, i === 3 ? 0.12 : 0] }); k.cyl(0.35 + i * 0.36, 0.8, -1.69, 0.07, 0.03, PAL.paper, { axis: 'z', seg: 8, bevel: 0 }); }; if (i < 2) go(); else k.lvl(i, 5, go); }
  k.lvl(5, 5, () => { for (const s of [-1, 1]) { k.cyl(1.42, 1.4, s * 0.62, 0.05, 1.7, PAL.brass, { seg: 6 }); k.ball(1.42, 3.14, s * 0.62, 0.12, PAL.gold, { seg: 8 }); k.plate(1.1, 2.8, s * 0.62, [[0.28, -0.24], [0.28, 0.24], [-0.34, 0]], 0.05, PAL.officeBlue); } });
  k.lamp(-0.1, 0.7, 0.42, 0.08); k.plaque(0.2, 0.38, 0.62); k.pickHeight = 2.1;
  return (a) => {
    const p = a.p, open = p < 0.5 ? smooth(0, 0.36, p) : slam(p, 0.5) * 1.02, bite = p < 0.5 ? open : Math.max(0, open), r = Math.max(a.run, 0.35);
    jaw.rz = -0.44 * bite * r - 0.03 - (1 - a.run) * 0.12; jaw.rx = Math.sin(a.t * 22) * 0.012 * bump(0.3, 0.45, 0.48, 0.5, p) * a.run;
    const hit = bump(0.58, 0.6, 0.62, 0.72, p); stack.sy = 1 - 0.2 * hit; const go = smooth(0.8, 1, p) * a.run, inn = 1 - smooth(0.02, 0.24, p) * a.run - (1 - a.run);
    stack.z = inn * 1.35 - go * 1.35; stack.s = go > 0.97 ? 0 : 1; if (hit > 0) stack.sy = 1 - 0.2 * hit; clip.z = stack.z; clip.s = p > 0.59 && go < 0.97 ? 1 : 0;
    spool.rz = a.t * 1.3 + smooth(0.6, 0.95, p) * 0.8 * a.run;
    if (a.hit(0.59) && a.run > 0.5) { a.emit('dust', -1.4, 0.8, 0.5, 3); a.emit('spark', -1.4, 1.0, 0.5, 4); }
  };
};

const SX = -1, SZ = 0, CX = 0.75, CZ = -0.5;
const goldSealer: ModelFn = (k) => {
  k.base(PAL.concrete);
  k.box(-1, 0.14, 0, 1.4, 0.5, 2.96, PAL.woodDark);
  // round altar
  k.lathe(SX, 0.14, SZ, [[0.92, 0], [0.92, 0.14], [0.76, 0.22], [0.76, 0.5], [0.94, 0.6], [0.94, 0.74], [0, 0.74]], CREAM, { seg: 20 }); k.ring(SX, 0.78, SZ, 0.94, 0.05, 'trim', { seg: 18, tube: 4 }); k.ring(SX, 0.32, SZ, 0.8, 0.05, PAL.brass, { seg: 16, tube: 4 });
  k.lathe(SX, 0.87, SZ, [[0.74, 0], [0.74, 0.03], [0, 0.03]], PAL.stampRed, { seg: 18, surf: 'fabric' });
  // column with the swivelling arm
  k.box(CX, 0.14, CZ, 1.0, 0.34, 1.0, PAL.terracotta); k.lathe(CX, 0.48, CZ, [[0.42, 0], [0.42, 0.12], [0.27, 0.26], [0.22, 1.5], [0.34, 1.66], [0.34, 1.8], [0, 1.8]], CREAM, { seg: 14 });
  for (const [y, r] of [[0.7, 0.3], [1.7, 0.25]] as const) k.ring(CX, y, CZ, r, 0.05, PAL.gold, { seg: 12, tube: 4 });
  const L = Math.hypot(SX - CX, SZ - CZ), ry = Math.atan2(-(SZ - CZ), SX - CX), ux = (SX - CX) / L, uz = (SZ - CZ) / L;
  const arm = k.part([CX, 2.3, CZ], () => {
    rod(k, 'y', CX, 2.36, CZ, 0.4, 0.24, 'trim', { seg: 14 }); k.box(CX + ux * (L / 2 - 0.2), 2.4, CZ + uz * (L / 2 - 0.2), L + 0.7, 0.26, 0.34, PAL.officeBlue, { rot: [0, ry, 0], r: 0.06 });
    k.box(CX + ux * (L / 2 - 0.2), 2.65, CZ + uz * (L / 2 - 0.2), L + 0.5, 0.06, 0.2, PAL.gold, { rot: [0, ry, 0], r: 0.02 }); k.ball(CX - ux * 0.62, 2.52, CZ - uz * 0.62, 0.36, PAL.brass, { seg: 11 });
    rod(k, 'y', SX, 2.52, SZ, 0.3, 0.44, PAL.brass, { seg: 14 });
  });
  // the heavy seal hangs from the arm
  const seal = k.part([SX, 2.0, SZ], () => {
    rod(k, 'y', SX, 2.35, SZ, 0.12, 0.9, PAL.gold, { seg: 8 }); k.ball(SX, 2.92, SZ, 0.2, PAL.stampRed, { seg: 9 });
    k.lathe(SX, 1.36, SZ, [[0, 0], [0.5, 0], [0.54, 0.05], [0.54, 0.2], [0.46, 0.27], [0.24, 0.4], [0.2, 0.62], [0, 0.62]], PAL.gold, { seg: 16 }); k.lathe(SX, 1.45, SZ, [[0.55, 0], [0.57, 0.05], [0.55, 0.1]], PAL.stampRed, { seg: 16 });
  }, arm);
  const paper = k.part([SX, 0.9, SZ], () => k.sheet(SX, 0.9, SZ, 'form', { w: 0.8, d: 1.0, h: 0.04 }));
  const wax = k.part([SX, 0.94, SZ], () => { k.lathe(SX, 0.94, SZ, [[0.3, 0], [0.26, 0.05], [0, 0.05]], PAL.stampRed, { seg: 12 }); k.decal('seal', SX, 0.996, SZ, 0.44, 0.44, PAL.stampRed, { rot: [-Math.PI / 2, 0, 0] }); }, paper);
  // melting pot at the same distance from the column, 1.43 rad further round
  const T = 1.43, dx = SX - CX, dz = SZ - CZ, px = CX + dx * Math.cos(T) + dz * Math.sin(T), pz = CZ - dx * Math.sin(T) + dz * Math.cos(T);
  k.box(px, 0.14, pz, 1.1, 0.3, 1.1, PAL.terracotta, { r: 0.05 }); k.box(px, 0.26, pz + 0.555, 0.5, 0.12, 0.02, HOT, { r: 0, surf: 'glow' });
  k.lathe(px, 0.44, pz, [[0.3, 0], [0.56, 0.12], [0.66, 0.36], [0.6, 0.56], [0.7, 0.64], [0.7, 0.72], [0.58, 0.72], [0.54, 0.58], [0, 0.58]], PAL.brass, { seg: 15 });
  for (const s of [-1, 1]) k.ring(px + s * 0.68, 0.9, pz, 0.13, 0.04, PAL.gold, { axis: 'z', seg: 8, tube: 4 });
  k.lathe(px, 1.0, pz, [[0.58, 0], [0.57, 0.07], [0, 0.07]], 0xff9a1c, { seg: 15, surf: 'glow' });
  const bub = [0, 1].map((i) => k.part([px - 0.2 + i * 0.36, 1.07, pz + 0.12 - i * 0.24], () => k.ball(px - 0.2 + i * 0.36, 1.07, pz + 0.12 - i * 0.24, 0.13, 0xffc040, { seg: 7, surf: 'glow' })));
  // gold bars, sunburst, crown
  k.lvl(2, 5, () => { for (const [x, y] of [[1.35, 0.14], [1.68, 0.14], [1.51, 0.3]] as const) k.box(x, y, -1.5, 0.28, 0.15, 0.6, PAL.gold, { taper: [0.75, 0.9], r: 0 }); });
  k.lvl(3, 5, () => { for (let i = 0; i < 9; i++) { const a = Math.PI * (i / 8); k.box(CX + Math.cos(a) * 0.78, 2.3 + Math.sin(a) * 0.78 - 0.3, CZ - 0.42, 0.12, i % 2 ? 0.5 : 0.75, 0.06, PAL.gold, { r: 0, rot: [0, 0, a - Math.PI / 2] }); } rod(k, 'z', CX, 2.3, CZ - 0.42, 0.46, 0.1, 'trim', { seg: 14 }); });
  k.lvl(5, 5, () => { k.into(arm, () => { k.lathe(CX, 2.7, CZ, [[0.3, 0], [0.42, 0.34], [0.36, 0.32], [0.26, 0.05], [0, 0.05]], PAL.gold, { seg: 12 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; k.box(CX + Math.cos(a) * 0.4, 3.02, CZ + Math.sin(a) * 0.4, 0.13, 0.13, 0.13, PAL.stampRed, { r: 0, rot: [0.6, a, 0.6] }); } }); });
  k.lamp(1.68, 0.14, 1.68, 0.08); k.plaque(px, 0.62 - 0.36 + 0.02, pz + 0.6);
  return (a) => {
    const p = a.p, r = a.run;
    // dip in the wax, swing over, slam, admire, return
    const turn = p < 0.5 ? 1 - smooth(0.12, 0.38, p) : smooth(0.74, 0.96, p); arm.ry = turn * T * r;
    const dip = 1 - smooth(0.02, 0.12, p) + smooth(0.95, 1, p), down = p < 0.5 ? 0 : p < 0.55 ? ((p - 0.5) / 0.05) ** 2 : 1 - smooth(0.62, 0.74, p), lift = bump(0.36, 0.48, 0.49, 0.52, p);
    seal.y = (-0.32 * dip - 0.415 * down + 0.14 * lift) * r; seal.ry = turn * 2 * r;
    paper.z = 1.35 * (1 - smooth(0.05, 0.3, p)) * r - 1.35 * smooth(0.8, 1, p) * r; paper.sy = 1; wax.s = p > 0.55 ? 1 : 0; wax.sy = 1;
    for (let i = 0; i < 2; i++) { const f = (a.time * 0.8 + i * 0.5) % 1; bub[i]!.s = f < 0.85 ? f * (0.3 + 0.8 * r) : 0; }
    if (r > 0.5) { if (a.hit(0.55)) { a.emit('spark', SX, 1.1, SZ, 8); a.emit('star', SX, 1.2, SZ, 5); } if (a.chance(1.2)) a.emit('steam', px, 1.2, pz, 1); if (a.level > 3 && a.chance(1)) a.emit('star', CX, 2.8, CZ, 1); }
  };
};

const copier: ModelFn = (k) => {
  k.base();
  k.box(-0.82, 0.14, 0, 2.1, 0.98, 0.94, CREAM, { r: 0.08 }); k.box(-0.82, 0.3, 0, 2.16, 0.12, 0.98, 'trim', { r: 0.03 });
  k.box(-0.82, 1.1, 0, 2.16, 0.14, 1.36, PAL.officeBlue, { r: 0.05 });
  k.box(-0.98, 1.235, -0.02, 1.62, 0.02, 1.04, 0x9fd6cc, { r: 0, surf: 'glass' });
  const bar = k.part([-0.98, 1.26, -0.02], () => { k.box(-0.98, 1.245, -0.02, 0.14, 0.03, 1.02, 0xd8ffe0, { r: 0, surf: 'glow' }); k.box(-0.98, 1.243, -0.02, 0.4, 0.02, 1.0, 0x7fd8a8, { r: 0, surf: 'glow' }); });
  // the original under the lid
  k.sheet(-1.0, 1.262, -0.02, 'form', { w: 0.62, d: 0.8, h: 0.02 });
  const lid = k.part([-0.98, 1.3, -0.62], () => {
    k.box(-0.98, 1.3, -0.04, 1.76, 0.14, 1.2, PAL.terracotta, { r: 0.05 }); k.box(-0.98, 1.29, -0.04, 1.6, 0.02, 1.04, PAL.paper, { r: 0 }); k.box(-0.98, 1.44, -0.04, 1.3, 0.05, 0.75, 'trim', { r: 0.02 }); k.box(-0.98, 1.34, 0.6, 0.5, 0.07, 0.12, PAL.brass, { r: 0.02 });
  });
  for (const x of [-1.55, -0.41]) k.cyl(x, 1.31, -0.63, 0.08, 0.24, PAL.brass, { axis: 'x', seg: 8 });
  k.box(0.04, 1.2, 0.22, 0.32, 0.12, 0.72, PAL.officeBlueDark, { r: 0.03 }); k.decal('keys', 0.04, 1.326, 0.18, 0.26, 0.3, PAL.officeBlueDark, { rot: [-Math.PI / 2, 0, 0] }); k.cyl(0.04, 1.32, 0.45, 0.08, 0.05, PAL.leaf, { seg: 8, surf: 'glow' });
  // collator
  k.box(1.15, 0.14, 0, 1.4, 0.4, 1.5, PAL.officeBlue, { r: 0.06 });
  for (const z of [-0.66, 0.66]) k.box(1.72, 0.5, z, 0.18, 1.7, 0.16, PAL.officeBlue, { r: 0.03 });
  k.box(1.72, 2.12, 0, 0.26, 0.14, 1.56, 'trim', { r: 0.03 });
  const tray = (i: number) => { const y = 0.7 + i * 0.29; k.box(1.12, y, 0, 1.16, 0.05, 1.16, i % 2 ? PAL.terracotta : PAL.wood, { r: 0.015, rot: [0, 0, 0.22] }); for (let j = 0; j < 2; j++) k.box(1.1 - j * 0.02, y + 0.055 + j * 0.05, j * 0.03, 0.86, 0.045, 0.9, j ? 0xf1e6cb : PAL.paper, { r: 0, rot: [0, j * 0.04, 0.22], surf: 'paper' }); };
  for (let i = 0; i < 3; i++) tray(i); k.lvl(2, 5, () => tray(3)); k.lvl(3, 5, () => tray(4));
  const copy = k.part([0.3, 1.0, 0], () => k.box(0.3, 1.0, 0, 0.8, 0.03, 0.85, PAL.paper, { r: 0, surf: 'paper' }));
  k.box(0.27, 0.6, 0, 0.06, 0.4, 1.0, DARK, { r: 0 });
  k.lvl(4, 5, () => { k.decal('two', 1.72, 2.45, 0.05, 0.36, 0.36, PAL.paper); k.cyl(1.72, 2.45, 0, 0.26, 0.08, 'trim', { axis: 'z', seg: 12 }); });
  k.lvl(5, 5, () => { for (const z of [-0.6, 0.6]) k.ball(1.72, 2.34, z, 0.13, PAL.gold, { seg: 8 }); k.into(lid, () => { for (const x of [-1.4, -0.98, -0.56]) k.cyl(x, 1.48, -0.04, 0.12, 0.22, PAL.gold, { r2: 0, seg: 6 }); }); });
  k.lamp(0.6, 0.54, 0.62, 0.07); k.plaque(1.15, 0.34, 0.77); k.pickHeight = 2;
  return (a) => {
    const p = a.p, r = a.run, open = 1 - smooth(0.05, 0.16, p) + smooth(0.8, 0.95, p); lid.rx = -(0.16 + 0.75 * open * r + 0.05 * Math.sin(p * 60) * bump(0.15, 0.17, 0.17, 0.3, p) * r);
    const s = p < 0.45 ? smooth(0.18, 0.45, p) : 1 - smooth(0.48, 0.75, p); bar.x = lerp(0, (s - 0.5) * 1.3, r); bar.s = 0.001 + bump(0.12, 0.18, 0.74, 0.8, p) * r;
    const f = smooth(0.5, 0.9, p), n = Math.floor(a.t * 0.7) % 3; copy.x = 0.82 * f; copy.y = -0.2 + (0.04 + n * 0.29) * f; copy.rz = 0.22 * f; copy.sx = 0.001 + bump(0.45, 0.62, 0.92, 1, p) * r;
    if (a.hit(0.46) && r > 0.5) a.emit('star', -0.98, 1.5, 0.5, 1);
  };
};

export const refineModels: Partial<Record<MachineId, ModelFn>> = { laminator, binder, goldSealer, copier };
