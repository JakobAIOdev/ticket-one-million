import { PAL, tint } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { bump, smooth, type ModelFn } from '../kit';

const hamsterWheel: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.14);
  const cx = -0.5, cy = 1.32, R = 1.04, fur = tint(PAL.brass, 0.12), furDark = tint(PAL.terracotta, -0.1), cream = tint(PAL.paper, 0), pink = 0xe8a48e;
  // stand behind the wheel, front rests on two rollers
  for (const s of [-1, 1]) k.box(cx + s * 0.42, 0.12, -0.72, 0.2, 1.4, 0.2, PAL.wood, { rot: [0, 0, s * 0.34], r: 0 });
  k.cyl(cx, cy, -0.7, 0.2, 0.3, 'trim', { axis: 'z', seg: 8, bevel: 0 });
  for (const s of [-1, 1]) { k.box(cx + s * 0.62, 0.12, 0.56, 0.3, 0.34, 0.3, PAL.officeBlue, { r: 0, taper: [0.6, 1] }); }
  const wheel = k.part([cx, cy, 0], () => {
    for (const z of [-0.44, 0.46]) k.ring(cx, cy, z, R, 0.07, 'trim', { axis: 'z', seg: 20, tube: 3 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(cx + Math.cos(a) * R, cy + Math.sin(a) * R - 0.03, 0.01, 0.27, 0.06, 0.86, i % 4 ? PAL.wood : PAL.brass, { rot: [0, 0, a + Math.PI / 2], r: 0 }); }
    for (let i = 0; i < 4; i++) k.box(cx, cy - 0.05, -0.5, R * 2, 0.1, 0.07, PAL.woodDark, { rot: [0, 0, (i * Math.PI) / 4], r: 0 });
  });
  // the employee: chubby, facing the dynamo (+X)
  const fy = cy - R + 0.05, hx = cx + 0.02;
  const legs = [[-0.24, 0.17], [-0.24, -0.17], [0.22, 0.17], [0.22, -0.17]] as const;
  const body = k.part([hx, fy + 0.2, 0], () => {
    k.ball(hx - 0.06, fy + 0.47, 0, 0.4, fur, { scale: [1.14, 0.98, 0.98], seg: 11, surf: 'skin' });
    k.ball(hx + 0.13, fy + 0.36, 0, 0.32, cream, { scale: [1.0, 0.9, 1.02], seg: 8, surf: 'skin' });
    k.ball(hx - 0.5, fy + 0.4, 0, 0.07, pink, { seg: 5 });
  });
  const head = k.part([hx + 0.28, fy + 0.66, 0], () => {
    const x = hx + 0.4, y = fy + 0.76;
    k.ball(x, y, 0, 0.3, fur, { seg: 10, scale: [1, 0.95, 1.05], surf: 'skin' });
    for (const s of [-1, 1]) {
      k.ball(x + 0.14, y - 0.09, s * 0.14, 0.16, cream, { seg: 6, surf: 'skin' });
      k.ball(x + 0.2, y + 0.07, s * 0.165, 0.068, PAL.ink, { seg: 6 }); k.ball(x + 0.25, y + 0.1, s * 0.185, 0.024, 0xffffff, { seg: 3 });
      k.ball(x - 0.08, y + 0.25, s * 0.2, 0.1, furDark, { seg: 5, scale: [0.5, 1, 1], surf: 'skin' });
    }
    k.ball(x + 0.3, y - 0.01, 0, 0.045, pink, { seg: 4 }); k.box(x + 0.27, y - 0.16, 0, 0.04, 0.08, 0.07, 0xffffff, { r: 0 });
    k.lvl(5, 5, () => k.cyl(x - 0.02, y + 0.24, 0, 0.12, 0.13, PAL.gold, { r2: 0.17, seg: 6, bevel: 0 }));
  }, body);
  const tie = k.part([hx + 0.45, fy + 0.52, 0], () => {
    k.box(hx + 0.47, fy + 0.46, 0.0, 0.05, 0.08, 0.1, PAL.stampRed, { r: 0 }); k.box(hx + 0.48, fy + 0.2, 0.0, 0.04, 0.27, 0.16, PAL.stampRed, { r: 0, taper: [1, 0.45] });
  }, body);
  const leg = legs.map(([x, z]) => k.part([hx + x, fy + 0.2, z], () => k.ball(hx + x + 0.05, fy + 0.06, z, 0.1, pink, { seg: 4, scale: [1.35, 0.7, 0.9], surf: 'skin' })));
  // dynamo with the big bulb
  const dx = 1.2;
  k.box(dx, 0.12, 0, 0.92, 0.5, 1.1, PAL.officeBlue, { r: 0.08 }); k.cyl(dx, 0.92, 0, 0.36, 0.86, PAL.brass, { axis: 'z', seg: 12, bevel: 0 });
  k.ring(dx, 0.92, 0.4, 0.36, 0.055, PAL.terracotta, { axis: 'z', seg: 12, tube: 3 });
  k.decal('bolt', dx, 0.92, 0.445, 0.4, 0.4, PAL.paper);
  k.pipe([[cx, cy, -0.82], [0.4, 1.5, -0.82], [dx, 1.0, -0.5]], 0.05, PAL.rubber, { steps: 4, seg: 4 });
  k.cyl(dx, 1.24, 0, 0.17, 0.2, 'trim', { seg: 8, bevel: 0 });
  const bulb = k.part([dx, 1.4, 0], () => k.ball(dx, 1.64, 0, 0.25, PAL.gold, { surf: 'glow', scale: [1, 1.12, 1], seg: 9 }));
  k.lvl(4, 5, () => { for (const s of [-1, 1]) { k.box(dx + s * 0.34, 0.6, -0.38, 0.09, 0.62, 0.09, 'trim', { r: 0 }); k.ball(dx + s * 0.34, 1.3, -0.38, 0.12, PAL.gold, { surf: 'glow', seg: 5 }); } });
  k.lamp(dx + 0.3, 0.62, 0.42, 0.07); k.plaque(dx, 0.36, 0.56);
  k.pickHeight = 2.4;
  return (a) => {
    const r = a.run, st = 1 - r, g = a.t * 15, br = Math.sin(a.time * 2.6);
    wheel.rz = -a.t * 3.6 + st * Math.sin(a.time * 0.9) * 0.02;
    body.y = Math.abs(Math.sin(g)) * 0.06 * r - st * 0.05; body.rz = Math.sin(g + 0.6) * 0.07 * r + st * 0.34; body.x = st * -0.05;
    body.sy = 1 + br * 0.025 * st; body.sz = 1 + br * 0.02 * st; head.rz = Math.sin(g + 1.6) * 0.08 * r - st * 0.3;
    head.ry = -0.8 + st * -0.2 * (1 + Math.sin(a.time * 0.6)) + r * 0.2 * Math.sin(a.time * 0.7); tie.rz = r * (-0.55 + Math.sin(g * 1.1) * 0.35); tie.ry = -0.35;
    for (let i = 0; i < 4; i++) { const q = g + (i === 0 || i === 3 ? 0 : Math.PI) + (i > 1 ? 0.5 : 0); const l = leg[i]!; l.rz = Math.sin(q) * 0.85 * r + (i > 1 ? 0 : st * 0.15); l.y = Math.max(0, Math.cos(q)) * 0.09 * r; }
    bulb.s = 1 + r * (0.05 + 0.05 * Math.sin(a.time * 11)) + a.pulse * 0.1;
    if (r > 0.5 && a.chance(0.8)) a.emit('spark', dx, 1.3, 0.2, 2); if (r > 0.6 && a.chance(0.5)) a.emit('drop', hx + 0.3, fy + 1, 0.1, 1, -1, 0.4, 0);
  };
};

const windmill: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.16);
  const HY = 3.98, HZ = 1.2;
  k.lathe(0, 0.14, 0, [[1.55, 0], [1.6, 0.12], [1.5, 0.42], [1.42, 0.46]], PAL.terracotta, { seg: 16 });
  k.lathe(0, 0.5, 0, [[1.42, 0], [1.14, 1.75], [0.92, 3.1]], PAL.concrete, { seg: 16 });
  k.ring(0, 3.58, 0, 0.93, 0.08, 'trim', { seg: 16, tube: 5 });
  k.lathe(0, 3.6, 0, [[1.06, 0], [1.02, 0.12], [0.88, 0.52], [0.52, 0.92], [0, 1.08]], PAL.terracotta, { seg: 16 }); k.ball(0, 4.74, 0, 0.13, PAL.brass, { seg: 8 });
  // balcony
  k.cyl(0, 1.98, 0, 1.3, 0.13, PAL.wood, { seg: 16, r2: 1.52 }); k.ring(0, 2.5, 0, 1.47, 0.045, 'trim', { seg: 20, tube: 4 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.31; k.box(Math.cos(a) * 1.46, 2.08, Math.sin(a) * 1.46, 0.08, 0.4, 0.08, PAL.woodDark, { r: 0 }); }
  // door, windows
  k.box(0, 0.14, 1.4, 0.98, 1.36, 0.34, PAL.wood, { r: 0.06 }); k.box(0, 0.16, 1.53, 0.7, 1.16, 0.12, PAL.officeBlue, { r: 0.04 }); k.ball(0.22, 0.72, 1.62, 0.05, PAL.brass, { seg: 6 });
  k.box(0, 0.1, 1.72, 0.9, 0.12, 0.3, PAL.concrete, { r: 0.03 });
  for (const [ry, y, r] of [[1.57, 1.15, 1.34], [-1.57, 1.15, 1.34], [0, 2.75, 1.06], [3.14, 2.75, 1.06], [3.14, 1.15, 1.34]] as const) {
    const s = Math.sin(ry), c = Math.cos(ry); k.box(s * r, y, c * r, 0.52, 0.6, 0.12, PAL.wood, { rot: [0, ry, 0], r: 0.03 }); k.box(s * (r + 0.05), y + 0.08, c * (r + 0.05), 0.36, 0.44, 0.06, 0x8fc4c8, { rot: [0, ry, 0], r: 0, surf: 'glass' });
  }
  k.cyl(0, HY, 0.95, 0.2, 0.5, PAL.woodDark, { axis: 'z', seg: 10 });
  const sail = (n: number, off: number, L: number, w: number, z: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + off, c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number): [number, number] => [-s * u + c * v, HY + c * u + s * v];
      const [bx, by] = at(L / 2, 0); k.box(bx, by - L / 2, z, 0.11, L, 0.09, PAL.wood, { rot: [0, 0, a], r: 0 });
      const [px, py] = at(L * 0.62, w * 0.5), h = L * 0.72;
      k.box(px, py - h / 2, z + 0.02, w, h, 0.05, PAL.paper, { rot: [0, 0, a], r: 0.015, surf: 'paper' });
      k.decal(i % 2 ? 'stamped' : 'form', px, py, z + 0.052, w * 0.94, h * 0.95, PAL.paper, { rot: [0, 0, a] }); k.decal('lines', px, py, z - 0.012, w * 0.9, h * 0.9, PAL.paper, { rot: [0, Math.PI, -a] });
    }
  };
  const rotor = k.part([0, HY, HZ], () => {
    sail(4, 0, 1.76, 0.72, HZ + 0.06);
    k.lvl(4, 5, () => sail(4, Math.PI / 4, 1.3, 0.42, HZ - 0.02));
    k.cyl(0, HY, HZ + 0.04, 0.24, 0.26, 'trim', { axis: 'z', seg: 12 }); k.ball(0, HY, HZ + 0.18, 0.15, PAL.brass, { seg: 8 });
  });
  k.lvl(2, 5, () => { for (const s of [-1, 1]) { k.box(s * 0.72, 0.14, 1.62, 0.34, 0.24, 0.34, PAL.terracotta, { r: 0.03 }); k.ball(s * 0.72, 0.5, 1.62, 0.2, PAL.leaf, { seg: 8 }); } });
  const flag = k.part([0, 4.8, 0], () => k.lvl(3, 5, () => { k.box(0, 4.8, 0, 0.05, 0.8, 0.05, PAL.brass, { r: 0 }); k.plate(-0.35, 5.38, 0, [[-0.35, 0], [0.35, -0.2], [0.35, 0.2]], 0.05, PAL.stampRed, { bevel: 0 }); }));
  k.lamp(-0.62, 1.38, 1.42, 0.08); k.box(-0.62, 1.2, 1.25, 0.22, 0.18, 0.4, PAL.wood, { r: 0 }); k.plaque(0, 1.72, 1.36);
  k.pickHeight = 4.9;
  return (a) => { rotor.rz = -a.t * 1.15 + Math.sin(a.time * 0.8) * 0.03; rotor.rx = Math.sin(a.t * 2.3) * 0.012; flag.ry = Math.sin(a.time * 1.3 + a.seed * 6) * 0.35; if (a.run > 0.5 && a.chance(0.12)) a.emit('paper', 0, 4, 1.5, 1, 1, 0, 0.5); };
};

const fileFurnace: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.14);
  const fx = -0.55, fz = -0.75, front = 0.55, brick = PAL.terracotta, brickD = tint(PAL.terracotta, -0.25);
  // the glutton: brick belly, gauge eyes, fiery mouth
  k.box(fx, 0.12, fz, 2.9, 0.4, 2.7, PAL.concrete, { r: 0.08 });
  k.box(fx, 0.5, fz, 2.6, 1.95, 2.4, brick, { r: 0.18 }); k.box(fx, 2.4, fz, 2.5, 0.5, 2.3, brickD, { r: 0.14, taper: [0.62, 0.62] });
  k.box(fx, 2.28, fz, 2.76, 0.18, 2.54, 'trim', { r: 0.05 });
  for (const [x, y, z, w] of [[-1.2, 0.8, front - 0.07, 0.4], [1.02, 0.7, front - 0.07, 0.44], [0.98, 1.05, front - 0.07, 0.34], [-1.12, 2.0, front - 0.07, 0.36]] as const) k.box(fx + x, y, z, w, 0.17, 0.1, brickD, { r: 0.02 });
  for (const s of [-1, 1]) for (const y of [0.8, 1.4, 1.85]) k.box(fx + s * 1.3, y, fz + (y === 1.4 ? 0.5 : -0.4) * s, 0.08, 0.17, 0.44, brickD, { r: 0.02 });
  const arch: [number, number][] = [[-0.92, 0], [-0.64, 0], [-0.64, 0.42]]; for (let i = 1; i < 6; i++) { const a = Math.PI - (i / 6) * Math.PI; arch.push([Math.cos(a) * 0.64, 0.42 + Math.sin(a) * 0.5]); }
  arch.push([0.64, 0.42], [0.64, 0], [0.92, 0], [0.92, 0.5], [0.7, 0.98], [0.3, 1.2], [-0.3, 1.2], [-0.7, 0.98], [-0.92, 0.5]);
  k.plate(fx, 0.5, front + 0.08, arch, 0.5, PAL.concrete, { bevel: 0.04 });
  k.box(fx, 0.5, front - 0.12, 1.28, 0.94, 0.1, 0xff7a1e, { r: 0, surf: 'glow' }); k.box(fx, 0.44, front + 0.14, 1.9, 0.14, 0.62, PAL.rubber, { r: 0.03 });
  for (const x of [-0.42, -0.14, 0.14, 0.42]) k.cyl(fx + x, 1.18 - Math.abs(x) * 0.35, front + 0.2, 0.0, 0.22, PAL.paper, { r2: 0.1, seg: 5, bevel: 0 });
  const flames = [-0.36, 0, 0.36].map((x, i) => k.part([fx + x, 0.56, front + 0.04], () => {
    k.lathe(fx + x, 0.56, front + 0.0, [[0, 0], [0.19, 0.1], [0.17, 0.26], [0.07, 0.5], [0, 0.68]], i === 1 ? PAL.gold : 0xff9a2a, { seg: 6, surf: 'glow' }); k.lathe(fx + x, 0.56, front + 0.12, [[0.1, 0], [0.1, 0.12], [0, 0.34]], 0xfff0a0, { seg: 5, surf: 'glow' });
  }));
  const needles = [-0.52, 0.52].map((x) => {
    k.cyl(fx + x, 2.05, front - 0.02, 0.34, 0.2, PAL.paper, { axis: 'z', seg: 14, surf: 'paint' }); k.ring(fx + x, 2.05, front + 0.07, 0.33, 0.045, PAL.brass, { axis: 'z', seg: 14, tube: 4 }); k.decal('gauge', fx + x, 2.05, front + 0.086, 0.44, 0.44, PAL.paper);
    return k.part([fx + x, 2.05, front + 0.1], () => { k.box(fx + x, 2.03, front + 0.1, 0.05, 0.22, 0.02, PAL.ink, { r: 0 }); k.cyl(fx + x, 2.05, front + 0.1, 0.06, 0.05, PAL.ink, { axis: 'z', seg: 6, bevel: 0 }); });
  });
  const chimney = k.part([fx - 0.5, 2.8, fz - 0.4], () => {
    k.cyl(fx - 0.5, 2.7, fz - 0.4, 0.4, 1.35, PAL.concrete, { r2: 0.3, seg: 12 }); k.cyl(fx - 0.5, 3.95, fz - 0.4, 0.36, 0.22, 'trim', { r2: 0.46, seg: 12 }); k.ring(fx - 0.5, 3.2, fz - 0.4, 0.36, 0.06, PAL.stampRed, { seg: 12, tube: 4 });
  });
  k.lvl(3, 5, () => { k.cyl(fx + 0.55, 2.7, fz - 0.5, 0.28, 0.85, PAL.terracotta, { r2: 0.22, seg: 10 }); k.cyl(fx + 0.55, 3.45, fz - 0.5, 0.25, 0.16, 'trim', { r2: 0.33, seg: 10 }); });
  k.lvl(5, 5, () => { for (const s of [-1, 0, 1]) k.cyl(fx + s * 0.36, 2.86, fz + 0.5, 0.17, 0.42 - Math.abs(s) * 0.1, PAL.gold, { r2: 0, seg: 5, bevel: 0 }); k.box(fx, 2.78, fz + 0.5, 1.2, 0.16, 0.3, PAL.gold, { r: 0.03 }); });
  // boiler and flywheel
  const bx = 1.95, by = 1.2;
  k.cyl(bx, by, -0.95, 0.72, 2.5, PAL.officeBlue, { axis: 'z', seg: 16, bevel: 0.16 }); for (const z of [-1.85, -0.95, -0.05]) k.ring(bx, by, z, 0.72, 0.055, PAL.brass, { axis: 'z', seg: 18, tube: 4 });
  for (const z of [-1.7, -0.2]) k.box(bx, 0.12, z, 1.2, 0.6, 0.34, PAL.wood, { r: 0.05 });
  k.pipe([[fx + 0.5, 2.6, fz], [1.3, 2.75, fz], [bx, 2.5, fz], [bx, 1.8, fz]], 0.13, PAL.brass, { steps: 9, seg: 7 });
  k.box(bx, 0.12, 1.45, 1.3, 0.62, 1.0, PAL.concrete, { r: 0.07 }); k.cyl(bx, by, 1.0, 0.2, 1.5, PAL.metal, { axis: 'z', seg: 8 });
  for (const s of [-1, 1]) k.box(bx + s * 0.42, 0.7, 1.72, 0.16, 0.5, 0.2, PAL.wood, { r: 0 });
  const fly = k.part([bx, by, 1.45], () => {
    k.ring(bx, by, 1.45, 0.8, 0.1, 'trim', { axis: 'z', seg: 20, tube: 6 }); k.cyl(bx, by, 1.45, 0.24, 0.34, PAL.brass, { axis: 'z', seg: 10 });
    for (let i = 0; i < 3; i++) k.box(bx, by - 0.08, 1.45, 1.56, 0.16, 0.1, PAL.stampRed, { rot: [0, 0, (i * Math.PI) / 3], r: 0 });
  });
  k.box(bx + 0.02, 0.2, 1.97, 0.5, 0.5, 0.06, PAL.brass, { r: 0.02 }); k.decal('bolt', bx + 0.02, 0.45, 2.006, 0.4, 0.4, PAL.paper);
  // supper: a heap of binders and the feeding arm
  const cols = [PAL.officeBlue, PAL.stampRed, PAL.sage, PAL.brass, PAL.woodDark];
  const binder = (x: number, y: number, z: number, ry: number, rz: number, c: number) => { k.box(x, y, z, 0.62, 0.17, 0.46, cols[c]!, { rot: [0, ry, rz], r: 0, surf: 'paint' }); k.box(x, y + 0.03, z + 0.01, 0.56, 0.11, 0.47, PAL.paper, { rot: [0, ry, rz], r: 0 }); };
  k.box(-2.25, 0.12, 2.0, 1.2, 0.14, 1.5, PAL.wood, { r: 0.03 });
  for (const [x, y, z, ry, rz, c] of [[-2.55, 0.26, 2.4, 0.2, 0, 0], [-1.95, 0.26, 2.35, -0.3, 0, 1], [-2.5, 0.26, 1.75, 0.5, 0, 2], [-1.95, 0.26, 1.7, 0.1, 0, 3], [-2.4, 0.44, 2.2, -0.4, 0, 4], [-2.0, 0.44, 2.0, 0.7, 0.1, 0], [-2.45, 0.44, 1.75, 0.1, 0, 1], [-2.25, 0.62, 2.05, 0.3, 0, 2], [-2.2, 0.8, 2.0, -0.5, 0.12, 1]] as const) binder(x, y, z, ry, rz, c);
  const ax = -1.35, az = 1.62;
  k.cyl(ax, 0.12, az, 0.32, 0.3, PAL.officeBlue, { seg: 10 }); k.cyl(ax, 0.4, az, 0.15, 0.62, PAL.metal, { seg: 8 });
  const arm = k.part([ax, 0.95, az], () => { k.ball(ax, 1.05, az, 0.2, PAL.brass, { seg: 8 }); k.box(ax, 0.98, az + 0.45, 0.13, 0.14, 1.0, PAL.wood, { r: 0.03 }); k.ball(ax, 1.05, az - 0.28, 0.16, PAL.rubber, { seg: 6 }); });
  const shovel = k.part([ax, 1.02, az + 0.95], () => { k.box(ax, 0.96, az + 1.25, 0.66, 0.07, 0.62, PAL.metal, { r: 0.02 }); for (const s of [-1, 1]) k.box(ax + s * 0.32, 1.0, az + 1.25, 0.05, 0.14, 0.6, PAL.metal, { r: 0 }); k.box(ax, 1.0, az + 0.96, 0.66, 0.2, 0.06, PAL.metal, { r: 0 }); }, arm);
  const load = k.part([ax, 1.05, az + 1.25], () => { binder(ax, 1.03, az + 1.25, 0.2, 0, 1); binder(ax, 1.2, az + 1.25, -0.3, 0.05, 3); }, shovel);
  k.lamp(0.75, 0.52, 0.42, 0.1); k.plaque(fx, 0.5, front + 0.47);
  k.pickHeight = 4.1;
  return (a) => {
    const r = a.run, p = (a.t * 0.3 + a.seed) % 1, fed = a.mem[0]! < 0.58 && p >= 0.58; a.mem[0] = p;
    for (let i = 0; i < 3; i++) { const f = flames[i]!; f.sy = (0.12 + r * (0.9 + 0.3 * Math.sin(a.time * (9 + i * 2.3) + i * 2) + 0.4 * bump(0.5, 0.58, 0.66, 0.85, p))); f.sx = 0.6 + r * (0.4 + 0.12 * Math.sin(a.time * 13 + i)); f.rz = Math.sin(a.time * 7 + i * 1.7) * 0.12 * r; needles[i & 1]!.rz = 1.2 - r * (1.7 + 0.35 * Math.sin(a.time * 5 + (i & 1) * 2)); }
    // scoop at the heap (angle toward -x/+z), swing round, tip into the mouth, return
    const sw = smooth(0.12, 0.45, p) - smooth(0.66, 0.98, p), ang = -0.86 + sw * 3.26; arm.ry = ang;
    const dip = bump(0, 0.04, 0.08, 0.2, p) + bump(0.86, 0.98, 0.99, 1, p); arm.rx = 0; arm.y = 0.1 - dip * 0.12 + sw * 0.12;
    const tip = bump(0.46, 0.54, 0.6, 0.7, p); shovel.rx = tip * 0.7 - dip * 0.05;
    const out = smooth(0.5, 0.58, p); load.z = out * 0.5; load.s = p < 0.05 ? smooth(0.0, 0.05, p) : p < 0.58 ? 1 - out * 0.4 : 0;
    fly.rz = -a.t * 4.2; const puff = bump(0.56, 0.62, 0.64, 0.8, p) * r; chimney.sy = 1 + puff * 0.09; chimney.sx = chimney.sz = 1 + puff * 0.05;
    if (r > 0.4) { if (fed) { a.emit('spark', fx, 0.9, front + 0.3, 9, 0, 0.6, 2); a.emit('smoke', fx - 0.5, 4.2, fz - 0.4, 3); } if (a.chance(2.2)) a.emit('smoke', fx - 0.5, 4.2, fz - 0.4, 1); if (a.level >= 3 && a.chance(1)) a.emit('smoke', fx + 0.55, 3.7, fz - 0.5, 1); }
  };
};

export const powerModels: Partial<Record<MachineId, ModelFn>> = { hamsterWheel, windmill, fileFurnace };
