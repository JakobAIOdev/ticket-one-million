import { PAL } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { bump, lerp, smooth, type Kit, type ModelFn } from '../kit';
import { CREAM, Web, rod } from './paper';

const DARK = 0x17151a;

const handPress: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.1);
  k.box(0, 0.1, 0, 1.5, 0.56, 0.96, PAL.wood); k.box(0, 0.22, 0, 1.56, 0.1, 1.0, 'trim', { r: 0.02 });
  k.box(0, 0.66, 0, 1.0, 0.08, 0.94, PAL.metal, { r: 0.02 }); k.sheet(0, 0.74, 0, 'form', { w: 0.66, d: 0.8, h: 0.03 });
  // iron yoke
  for (const s of [-1, 1]) k.box(s * 0.64, 0.6, 0, 0.24, 0.72, 0.42, PAL.officeBlue, { taper: [0.9, 0.85] });
  k.plate(0, 1.2, 0, [[-0.78, 0], [0.78, 0], [0.74, 0.14], [0.36, 0.3], [-0.36, 0.3], [-0.74, 0.14]], 0.44, PAL.officeBlue, { bevel: 0.04 });
  k.cyl(0, 1.46, 0, 0.2, 0.08, 'trim', { seg: 12 });
  k.decal('stampMark', 0.5, 1.29, 0.226, 0.16, 0.16, PAL.officeBlue);
  const platen = k.part([0, 1.02, 0], () => { k.box(0, 0.97, 0, 0.84, 0.13, 0.78, PAL.terracotta, { r: 0.03 }); k.cyl(0, 1.1, 0, 0.17, 0.09, PAL.brass, { seg: 10 }); });
  // the fly: screw, bar and two proud balls
  const fly = k.part([0, 1.6, 0], () => {
    rod(k, 'y', 0, 1.43, 0, 0.09, 0.62, PAL.brass, { seg: 8 }); k.ball(0, 1.75, 0, 0.13, PAL.brass, { seg: 8 });
    k.box(0, 1.6, 0, 1.4, 0.1, 0.12, PAL.metal, { r: 0.03 });
    for (const s of [-1, 1]) { k.ball(s * 0.72, 1.65, 0, 0.19, s > 0 ? PAL.stampRed : 'trim', { seg: 10 }); }
    k.lvl(4, 5, () => { for (const s of [-1, 1]) k.ring(s * 0.5, 1.65, 0, 0.09, 0.035, PAL.gold, { axis: 'x', seg: 8, tube: 4 }); });
    k.lvl(5, 5, () => { k.cyl(0, 1.84, 0, 0.13, 0.16, PAL.gold, { r2: 0.2, seg: 7 }); k.ball(0, 2.04, 0, 0.08, PAL.stampRed, { seg: 6 }); });
  });
  k.lamp(-0.62, 1.38, 0, 0.07); k.plaque(0, 1.34, 0.235);
  k.pickHeight = 1.5;
  return (a) => {
    // wind up, swing home, bounce back
    const auto = (bump(0.32, 0.5, 0.56, 0.8, a.p) - 0.35 * bump(0.05, 0.25, 0.28, 0.4, a.p)) * a.run, m = a.mem[3]!, d = Math.max(auto, m > 0 ? Math.sin(Math.min(1, m) * Math.PI * 0.5) : -1);
    fly.ry = 0.5 + d * 2.1; fly.y = -0.1 * d; platen.y = -0.19 * Math.max(-0.2, d);
    if (a.hit(0.5) && a.run > 0.5) a.emit('dust', 0, 0.82, 0, 2);
  };
};

const printer: ModelFn = (k) => {
  k.base();
  k.box(0, 0.14, 0, 1.66, 0.9, 2.94, CREAM, { r: 0.09 }); k.box(0, 0.3, 0, 1.72, 0.12, 2.8, 'trim', { r: 0.03 });
  // front hood with the screen
  k.plate(0, 1.02, 1.0, [[-0.45, 0], [0.45, 0], [0.45, 0.2], [0.05, 0.62], [-0.45, 0.62]], 1.62, PAL.officeBlue, { rot: [0, -Math.PI / 2, 0], bevel: 0.05 });
  const tilt = -0.76; // slope of the hood
  k.box(-0.2, 1.365, 1.245, 0.86, 0.06, 0.46, DARK, { rot: [Math.PI / 2 + tilt, 0, 0], r: 0.02 });
  const face = k.part([-0.2, 1.43, 1.29], () => { k.box(-0.2, 1.405, 1.28, 0.72, 0.04, 0.34, 0x8fd0c4, { rot: [Math.PI / 2 + tilt, 0, 0], r: 0, surf: 'glow' }); });
  k.decal('smile', -0.2, 1.445, 1.303, 0.32, 0.32, 0xf2fff8, { rot: [tilt, 0, 0] });
  k.decal('keys', 0.52, 1.425, 1.277, 0.34, 0.34, PAL.officeBlueDark, { rot: [tilt, 0, 0] });
  // carriage bay
  k.box(0, 1.0, 0.12, 1.5, 0.06, 0.76, DARK, { r: 0 }); for (const s of [-1, 1]) k.box(s * 0.76, 1.0, 0.12, 0.14, 0.3, 0.86, PAL.officeBlue, { r: 0.03 });
  k.cyl(0, 1.2, 0.2, 0.05, 1.4, PAL.brass, { axis: 'x' });
  k.box(0, 1.07, 0.1, 1.06, 0.02, 0.7, PAL.paper, { r: 0 });
  const car = k.part([0, 1.2, 0.2], () => { k.box(0, 1.1, 0.2, 0.36, 0.26, 0.42, PAL.stampRed, { r: 0.04 }); for (const [i, c] of [PAL.officeBlue, PAL.gold, PAL.leaf].entries()) k.box(-0.11 + i * 0.11, 1.35, 0.2, 0.08, 0.08, 0.3, c, { r: 0 }); });
  // the tall paper tray
  k.box(0, 1.0, -0.42, 1.5, 0.3, 0.34, PAL.officeBlue); k.box(0, 1.2, -0.62, 1.24, 1.15, 0.08, 'trim', { rot: [-0.24, 0, 0], r: 0.03 });
  for (const s of [-1, 1]) k.box(s * 0.6, 1.2, -0.56, 0.08, 0.75, 0.2, PAL.terracotta, { rot: [-0.24, 0, 0], r: 0.02 });
  k.box(0, 1.24, -0.53, 0.94, 1.22, 0.12, PAL.paper, { rot: [-0.24, 0, 0], r: 0.01 });
  const feed = k.part([0, 1.24, -0.42], () => k.box(0.02, 1.26, -0.445, 0.92, 1.18, 0.02, 0xf1e6cb, { rot: [-0.24, 0, 0], r: 0, surf: 'paper' }));
  // outlet slope
  k.box(0, 1.06, -1.12, 1.24, 0.06, 0.84, PAL.terracotta, { rot: [-0.24, 0, 0], r: 0.02 });
  const out = k.part([0, 1.13, -1.1], () => k.sheet(0, 1.14, -1.1, 'form', { w: 0.86, d: 0.8, h: 0.03, rot: [-0.24, 0, 0] }));
  k.lvl(2, 5, () => k.decal('27b', 0.832, 0.72, 0, 0.7, 0.42, CREAM, { rot: [0, Math.PI / 2, 0] }));
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 0.93, 0.72, -0.9, 0.2, 0.18, PAL.stampRed, { axis: 'x', seg: 12 }); k.cyl(s * 0.93, 0.72, 0.9, 0.2, 0.18, PAL.officeBlue, { axis: 'x', seg: 12 }); } });
  k.lvl(4, 5, () => { k.cyl(-0.62, 1.62, 0.78, 0.04, 0.6, PAL.brass, { seg: 6 }); k.ball(-0.62, 2.26, 0.78, 0.1, PAL.stampRed, { seg: 8 }); });
  k.lvl(5, 5, () => { for (const x of [-0.45, -0.15, 0.15, 0.45]) k.cyl(x, 2.3, -0.9, 0.12, 0.26, PAL.gold, { r2: 0, seg: 6 }); });
  k.lamp(0.6, 1.62, 0.8, 0.08); k.plaque(0, 1.13, 1.475);
  return (a) => {
    const p = a.p, r = a.run, f = (p * 4) % 1, tri = f < 0.5 ? f * 2 : 2 - f * 2, e = tri * tri * (3 - 2 * tri);
    car.x = lerp(0, (e - 0.5) * 1.02, r); car.rz = Math.sin(p * 50) * 0.03 * r; feed.y = -0.5 * smooth(0.05, 0.4, p) * r; feed.sy = 1 - 0.45 * smooth(0.05, 0.4, p) * r;
    const o = smooth(0.35, 0.82, p); out.z = (0.75 - 0.75 * o) - 0.35 * smooth(0.88, 1, p); out.y = (0.18 * (1 - o)) - 0.12 * smooth(0.88, 1, p); out.sz = 0.02 + 0.98 * o * (1 - smooth(0.9, 1, p));
    face.y = 0; if (a.hit(0.85) && r > 0.5) a.emit('paper', 0, 1.2, -1.4, 1);
  };
};

/** Flat gear without bevels. */
function cog(k: Kit, x: number, y: number, z: number, r: number, teeth: number, color: number): void {
  const pts: [number, number][] = []; for (let i = 0; i < teeth; i++) for (const [f, q] of [[-0.3, 0.8], [-0.17, 1], [0.17, 1], [0.3, 0.8]] as const) { const a = ((i + f) / teeth) * Math.PI * 2; pts.push([Math.cos(a) * r * q, Math.sin(a) * r * q]); }
  k.plate(x, y, z, pts, 0.14, color, { rot: [0, Math.PI / 2, 0], bevel: 0 });
}
const rotaryPress: ModelFn = (k) => {
  k.base();
  // side frames
  for (const s of [-1, 1]) {
    k.plate(s * 1.72, 0.14, 0, [[-1.4, 0], [1.4, 0], [1.4, 1.0], [0.95, 2.35], [0.6, 2.7], [-0.75, 2.7], [-1.1, 2.4], [-1.4, 1.2]], 0.24, PAL.officeBlue, { rot: [0, -Math.PI / 2, 0], bevel: 0.05 });
    k.box(s * 1.72, 2.78, -0.05, 0.34, 0.12, 1.4, 'trim', { r: 0.03 }); k.box(s * 1.72, 0.14, 0, 0.36, 0.3, 2.86, PAL.terracotta, { r: 0.04 });
  }
  k.box(0, 0.14, 0, 3.2, 0.78, 2.7, PAL.wood); k.box(0, 0.86, 0, 3.24, 0.1, 2.76, 'trim', { r: 0.03 });
  k.box(0, 0.96, 1.18, 2.7, 0.02, 0.26, DARK, { r: 0 }); k.box(0, 0.96, -1.22, 2.7, 0.02, 0.2, DARK, { r: 0 });
  const web = new Web('x', [[-1.2, 0.96, 0, 0], [-0.86, 1.95, 0.34, -1], [-0.32, 1.42, 0.3, 1], [0.12, 2.22, 0.42, -1], [0.62, 1.42, 0.3, 1], [0.92, 1.9, 0.26, -1], [1.24, 0.96, 0, 0]]); web.draw(k, 0, 2.5);
  const D = [[0.86, 1.95, 0.325, -1, PAL.paper], [0.32, 1.42, 0.285, 1, PAL.terracotta], [-0.12, 2.22, 0.405, -1, PAL.brass], [-0.62, 1.42, 0.285, 1, PAL.terracotta], [-0.92, 1.9, 0.245, -1, PAL.wood]] as const;
  const drums = D.map(([z, y, r, , c]) => k.part([0, y, z], () => { rod(k, 'x', 0, y, z, r, 3.1, c === PAL.paper ? CREAM : c, { seg: 16 }); for (const s of [-1, 1]) k.box(s * 1.32, y + r - 0.02, z, 0.18, 0.05, 0.12, PAL.woodDark, { r: 0 }); }));
  // ink rollers with their pots on top
  const inks = ([[0.42, 2.62, 0.26, PAL.officeBlue], [-0.62, 2.52, 0.26, PAL.stampRed]] as const).map(([z, y, r, c]) => {
    const p = k.part([0, y, z], () => { rod(k, 'x', 0, y, z, r, 2.7, c, { seg: 14 }); for (const s of [-1, 1]) { rod(k, 'x', s * 1.42, y, z, 0.1, 0.3, PAL.brass, { seg: 6 }); k.box(s * 1.36, y - 0.04, z, 0.05, 0.08, 0.42, PAL.paper, { r: 0 }); } });
    k.box(0, y + 0.26, z + (z > 0 ? 0.08 : -0.08), 2.4, 0.12, 0.34, PAL.wood, { r: 0.03 });
    for (const x of [-0.75, 0.05, 0.8]) { k.lathe(x, y + 0.36, z, [[0.2, 0], [0.23, 0.34], [0, 0.32]], c, { seg: 10 }); k.lathe(x, y + 0.64, z, [[0.26, 0], [0.26, 0.09], [0.2, 0.09], [0.19, 0]], PAL.brass, { seg: 10 }); }
    return p;
  });
  // front pages: a headline with three columns below
  const bands = [0, 1, 2, 3, 4, 5].map((i) => {
    const b = web.band(k, 0, 2.2, 0.09, i % 3 === 0 ? PAL.stampRed : i % 3 === 1 ? PAL.officeBlue : PAL.ink);
    k.into(b, () => { for (let c = 0; c < 3; c++) k.box((c - 1) * 0.76, -0.025, 0.15, 0.66, 0.045, 0.12, c === i % 3 ? PAL.terracotta : 0xb9b2a2, { r: 0, surf: 'paper' }); }); return b;
  });
  // gear train on both sides
  const gears = [k.part([1.95, 2.22, -0.12], () => cog(k, 1.95, 2.22, -0.12, 0.56, 12, PAL.brass)), k.part([1.95, 1.42, 0.42], () => cog(k, 1.95, 1.42, 0.42, 0.42, 9, PAL.terracotta)), k.part([-1.95, 2.22, -0.12], () => cog(k, -1.95, 2.22, -0.12, 0.56, 12, PAL.brass))];
  for (const s of [-1, 1]) k.ball(s * 2.03, 2.22, -0.12, 0.13, PAL.stampRed, { seg: 8 });
  // spare paper roll and ink barrels
  rod(k, 'z', -2.45, 0.7, 0.35, 0.54, 1.3, PAL.paper, { seg: 16 }); rod(k, 'z', -2.45, 0.7, 0.35, 0.16, 1.4, PAL.wood, { seg: 8 }); k.box(-2.45, 0.14, 0.35, 0.9, 0.12, 0.9, PAL.woodDark, { r: 0 });
  for (const [z, c] of [[0.95, PAL.officeBlue], [0.12, PAL.stampRed]] as const) { k.lathe(2.45, 0.14, z, [[0.34, 0], [0.36, 0.8], [0.31, 0.86], [0, 0.86]], c, { seg: 14 }); k.lathe(2.45, 0.42, z, [[0.375, 0], [0.38, 0.1]], PAL.brass, { seg: 14 }); k.pipe([[2.45, 0.95, z], [2.45, 1.7 + z * 0.3, z], [2.0, 2.75, z * 0.6]], 0.06, c, { steps: 6 }); }
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 1.72, 2.88, 0.45, 0.13, 0.42, PAL.brass); k.ball(s * 1.72, 3.38, 0.45, 0.14, PAL.stampRed, { seg: 8 }); } });
  k.lvl(4, 5, () => { k.box(-2.45, 0.14, -0.85, 0.8, 1.1, 0.7, PAL.officeBlue); k.decal('gauge', -2.45, 0.85, -0.49, 0.5, 0.5, PAL.officeBlue); k.cyl(-2.45, 1.2, -0.85, 0.14, 1.2, 'trim'); });
  k.lvl(5, 5, () => { k.plate(0, 3.35, 0.0, [[-1.2, 0], [1.2, 0], [1.0, 0.3], [0.4, 0.38], [0, 0.7], [-0.4, 0.38], [-1.0, 0.3]], 0.14, PAL.gold); k.decal('star', 0, 3.6, 0.08, 0.4, 0.4, PAL.stampRed); for (const s of [-1, 1]) k.box(s * 0.9, 2.95, 0, 0.1, 0.5, 0.1, PAL.brass, { r: 0 }); });
  k.lamp(1.72, 1.3, 1.24, 0.1); k.plaque(-1.2, 0.62, 1.38);
  return (a) => {
    const v = a.t * 2.4; for (let i = 0; i < 5; i++) drums[i]!.rx = (D[i]![3] * v) / D[i]![2];
    inks[0]!.rx = v / 0.26; inks[1]!.rx = v / 0.26; for (let i = 0; i < 6; i++) web.move(bands[i]!, v / web.length + i / 6);
    gears[0]!.rx = -v; gears[1]!.rx = (v * 12) / 9; gears[2]!.rx = -v;
    if (a.chance(1.5 * a.run)) a.emit('paper', 0, 1.2, -1.35, 1); if (a.level >= 4 && a.chance(2 * a.run)) a.emit('steam', -2.45, 2.5, -0.85, 1);
  };
};

export const printModels: Partial<Record<MachineId, ModelFn>> = { handPress, printer, rotaryPress };
