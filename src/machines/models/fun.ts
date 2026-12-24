import { PAL, tint } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { bump, lerp, smooth, type Kit, type ModelFn, type Part, type V3 } from '../kit';
import { colleague } from './staff';

const confettiCannon: ModelFn = (k) => {
  k.cyl(0, 0, 0, 0.86, 0.1, PAL.concreteDark, { seg: 16, bevel: 0 });
  k.box(0, 0.34, 0.06, 0.62, 0.16, 1.1, PAL.wood, { r: 0.04 }); k.box(0, 0.1, 0.62, 0.3, 0.32, 0.2, PAL.woodDark, { r: 0, rot: [0.3, 0, 0] });
  for (const s of [-1, 1]) { k.box(s * 0.33, 0.3, -0.08, 0.13, 0.52, 0.5, PAL.officeBlue, { r: 0.03, taper: [1, 0.5] }); k.cyl(s * 0.52, 0.42, -0.08, 0.34, 0.12, PAL.woodDark, { axis: 'x', seg: 12, bevel: 0 }); k.ring(s * 0.52, 0.42, -0.08, 0.33, 0.055, 'trim', { axis: 'x', seg: 14, tube: 4 }); k.box(s * 0.59, 0.38, -0.08, 0.03, 0.08, 0.56, PAL.brass, { r: 0 }); k.box(s * 0.59, 0.14, -0.08, 0.03, 0.56, 0.08, PAL.brass, { r: 0 }); }
  const T = -0.5, piv: V3 = [0, 0.74, -0.04], cy = Math.cos(T), cz = Math.sin(T), on = (d: number): V3 => [0, piv[1] + cy * d, piv[2] + cz * d], rot: V3 = [T, 0, 0];
  const barrel = k.part(piv, () => {
    const R = (d: number) => 0.27 + Math.max(0, d) * 0.12, C = [PAL.stampRed, PAL.paper, PAL.officeBlue, PAL.paper, PAL.stampRed];
    const b = on(-0.24); k.lathe(b[0], b[1], b[2], [[0, -0.12], [0.16, -0.08], [0.26, 0.06], [0.28, 0.16]], PAL.brass, { seg: 12, rot }); const n = on(-0.4); k.ball(n[0], n[1], n[2], 0.075, PAL.brass, { seg: 6 });
    C.forEach((c, i) => { const d = -0.1 + i * 0.16, p = on(d); k.lathe(p[0], p[1], p[2], [[R(d), 0], [R(d + 0.16), 0.16]], c, { seg: 12, rot }); });
    const m = on(0.7); k.lathe(m[0], m[1], m[2], [[0.34, 0], [0.45, 0.03], [0.45, 0.13], [0.33, 0.13], [0.28, -0.06], [0, -0.06]], 'trim', { seg: 12, rot });
    for (let i = 0; i < 5; i++) { const a = i * 1.257, q = on(0.68); k.box(Math.cos(a) * 0.17, q[1] - 0.02, q[2] + Math.sin(a) * 0.17, 0.12, 0.11, 0.03, [PAL.gold, PAL.stampRed, PAL.sage, PAL.officeBlue, 0xd98a8a][i]!, { r: 0, rot: [T + 0.4, a, 0.5] }); }
    k.lvl(3, 5, () => { const q = on(0.36); k.decal('star', 0, q[1] - cz * 0.0 + 0.16, q[2] + 0.285, 0.3, 0.3, PAL.paper, { rot }); });
  });
  k.pipe([[0, 0.55, 0.28], [0.06, 0.72, 0.46], [0.16, 0.6, 0.6]], 0.025, PAL.paper, { steps: 4, seg: 4 }); const spark = k.part([0.17, 0.58, 0.62], () => k.ball(0.17, 0.58, 0.62, 0.06, 0xff9a2a, { seg: 5, surf: 'glow' }));
  k.lvl(4, 5, () => { for (const s of [-1, 1]) { k.box(s * 0.62, 0.1, 0.5, 0.05, 1.0, 0.05, 'trim', { r: 0 }); k.plate(s * 0.62 + 0.15, 1.0, 0.5, [[-0.14, -0.12], [0.18, 0], [-0.14, 0.12]], 0.03, s > 0 ? PAL.brass : PAL.stampRed, { bevel: 0 }); } });
  k.lamp(0.58, 0.1, 0.4, 0.05); k.plaque(0, 0.42, 0.75);
  k.pickHeight = 1.5;
  return (a) => {
    // a.mem: 0 seconds since the shot, 1 previous mem[3]
    const m = a.mem; if (m[2] === 0) { m[2] = 1; m[0] = 9; } m[0] = m[0]! + a.dt;
    if ((a.hit(0.02) && a.run > 0.5) || (m[3]! > m[1]! + 0.2)) { m[0] = 0; const e = on(0.95); for (let i = 0; i < 4; i++) a.emit('confetti', e[0], e[1], e[2], 7 + a.level * 2, 0, 1.5 + i * 1.7, -0.6 - i * 0.6); a.emit('smoke', e[0], e[1], e[2], 3, 0, 1.4, -0.7); a.emit('ring', e[0], e[1], e[2], 1); }
    m[1] = m[3]!;
    const t = m[0]!, kick = t < 0.06 ? t / 0.06 : Math.exp(-(t - 0.06) * 5) * Math.cos((t - 0.06) * 9), swell = bump(0.9, 0.985, 0.99, 1, a.p) * a.run;
    barrel.y = -cy * kick * 0.16; barrel.z = -cz * kick * 0.16; barrel.rx = kick * 0.16; barrel.sx = barrel.sz = 1 + swell * 0.16 + kick * 0.06; barrel.sy = 1 - swell * 0.08 + kick * 0.05;
    spark.s = a.run * (0.7 + 0.5 * Math.abs(Math.sin(a.time * 13)) + swell); if (a.run > 0.5 && a.chance(1 + swell * 12)) a.emit('spark', 0.17, 0.6, 0.62, 1);
  };
};

/** Plump pigeon facing +Z turned by ry; origin = feet. */
function pigeon(k: Kit, x: number, y: number, z: number, ry: number, c: number, wings = true): void {
  const S = Math.sin(ry), C = Math.cos(ry), at = (u: number, v: number, d: number): V3 => [x + d * S + u * C, y + v, z + d * C - u * S], g = { surf: 'skin' } as const;
  let p = at(0, 0.15, 0); k.ball(...p, 0.15, c, { seg: 7, scale: [0.95, 0.95, 1.25], rot: [0, ry, 0], ...g });
  p = at(0, 0.33, 0.1); k.ball(...p, 0.09, 0x4a9a96, { seg: 6, scale: [1, 1.15, 1], ...g }); p = at(0, 0.31, 0.21); k.cyl(...p, 0.03, 0.08, PAL.brass, { axis: 'z', r2: 0, seg: 4, bevel: 0, rot: [0, ry, 0] });
  p = at(0, 0.1, -0.22); k.box(...p, 0.14, 0.04, 0.2, tint(c, -0.35), { r: 0, rot: [0, ry, 0] });
  if (wings) for (const s of [-1, 1]) { p = at(s * 0.13, 0.09, -0.04); k.box(...p, 0.05, 0.13, 0.26, tint(c, -0.25), { r: 0, rot: [0, ry, 0] }); }
  for (const s of [-1, 1]) { p = at(s * 0.08, 0.35, 0.13); k.box(...p, 0.03, 0.035, 0.03, PAL.stampRed, { r: 0, rot: [0, ry, 0] }); }
}
const pigeonLoft: ModelFn = (k, def) => {
  k.base(PAL.concreteDark, 0.14);
  const port = def.inputs[0]!, ix = -def.w + port.dx * 2 + 1, Y = 0.82, grey = 0x9aa3ad, white = 0xe9e4d8;
  // in-tray fed by the port
  k.box(ix, 0.14, 0.5, 1.3, 0.62, 1.0, PAL.wood, { r: 0.05 }); k.box(ix, 0.74, 0.42, 1.16, 0.07, 0.86, 'trim', { r: 0 }); k.slot('in', ix, 0.81, 0.42, 5);
  // stilts and tower, a little crooked
  const tx = -ix * 0.25, tz = -0.55;
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(tx + x * 0.68, 0.12, tz + z * 0.62, 0.2, Y, 0.2, PAL.woodDark, { r: 0, rot: [z * 0.05, 0, -x * 0.07] });
  k.box(tx, Y, tz, 2.0, 0.14, 1.9, PAL.wood, { r: 0.04 });
  k.cyl(tx, Y + 0.12, tz, 0.92, 1.4, PAL.paper, { seg: 8, bevel: 0, surf: 'paint', r2: 0.86, rot: [0, Math.PI / 8, 0] }); k.cyl(tx, Y + 0.75, tz, 0.98, 0.1, 'trim', { seg: 8, bevel: 0, rot: [0, Math.PI / 8, 0] });
  k.lathe(tx, Y + 1.46, tz, [[1.16, 0], [1.2, 0.08], [0.66, 0.5], [0.16, 0.86], [0, 0.92]], PAL.terracotta, { seg: 8, rot: [0, Math.PI / 8, 0] }); k.ball(tx, Y + 2.42, tz, 0.12, PAL.brass, { seg: 6 });
  // holes with perches: front, sides, back on two floors
  const spots: [number, number, number, number][] = [];
  for (const f of [0, 1]) for (const a of [0, 1.571, 3.142, -1.571]) {
    const y = Y + 0.24 + f * 0.65, r = 0.835, s = Math.sin(a), c = Math.cos(a), at = (d: number): [number, number] => [tx + s * d, tz + c * d];
    let [x, z] = at(r); k.cyl(x, y + 0.24, z, 0.19, 0.05, 0x33292a, { axis: 'z', seg: 8, bevel: 0, rot: [0, a, 0] }); [x, z] = at(r + 0.14); k.box(x, y, z, 0.42, 0.05, 0.3, PAL.wood, { r: 0, rot: [0, a, 0] }); spots.push([x, y + 0.05, z, a]);
  }
  const birds: Part[] = []; const sit = (n: number, c: number, d: number) => { const [x, y, z, a] = spots[n]!; birds.push(k.part([x, y, z], () => pigeon(k, x, y, z, a + d, c))); };
  sit(0, grey, 0.3); sit(5, white, -0.4); sit(3, grey, 0.2); sit(6, grey, 0); k.lvl(3, 5, () => sit(4, white, 0.5));
  { const y = Y + 2.15; birds.push(k.part([tx + 0.42, y - 0.24, tz + 0.3], () => k.lvl(4, 5, () => pigeon(k, tx + 0.5, y - 0.28, tz + 0.36, 0.7, PAL.brass)))); }
  // the courier
  const fx = ix, fy = 1.02, fz = 0.42, flyer = k.part([fx, fy, fz], () => pigeon(k, fx, fy, fz, Math.PI, white, false));
  const wing = [-1, 1].map((s) => k.part([fx + s * 0.1, fy + 0.2, fz], () => k.plate(fx + s * 0.3, fy + 0.2, fz + 0.02, [[-0.22, -0.12], [-0.22, 0.13], [0.02, 0.16], [0.24, -0.02], [0.05, -0.14]].map(([u, v]) => [u! * s, v!] as [number, number]), 0.03, tint(white, -0.12), { bevel: 0, rot: [-Math.PI / 2, 0, 0] }), flyer));
  const letter = k.part([fx, fy, fz], () => { k.box(fx, fy - 0.08, fz, 0.6, 0.04, 0.44, PAL.paper, { r: 0, surf: 'paper' }); k.decal('stamped', fx, fy - 0.035, fz, 0.42, 0.58, PAL.paper, { rot: [-Math.PI / 2, 0, Math.PI / 2] }); }, flyer);
  k.lvl(5, 5, () => { k.box(tx, Y + 2.5, tz, 0.06, 0.5, 0.06, PAL.gold, { r: 0 }); k.plate(tx + 0.26, Y + 2.82, tz, [[-0.24, -0.17], [0.3, 0], [-0.24, 0.17]], 0.04, PAL.gold, { bevel: 0 }); });
  k.lamp(-ix * 1.6, 0.14, 1.6); k.plaque(-ix * 0.85, 0.5, 1.02); k.box(-ix * 0.85, 0.14, 0.95, 0.7, 0.55, 0.1, PAL.wood, { r: 0 });
  k.pickHeight = 3.3;
  return (a) => {
    const p = a.p, r = a.run;
    for (let i = 0; i < birds.length; i++) { const b = birds[i]!, t = a.time * (1.1 + i * 0.13) + i * 2.1, peck = Math.pow(Math.max(0, Math.sin(t)), 6); b.rx = peck * (Math.abs(spots[i % 4]![2] - tz) > 0.5 ? 0.25 : 0.12); b.ry = Math.sin(t * 0.6) * 0.4; b.y = Math.abs(Math.sin(t * 2.4)) * 0.025; }
    // lands on the tray, grabs a form, spirals up around the tower, shrinks into the blue
    const land = smooth(0, 0.14, p), go = smooth(0.24, 1, p), up = Math.pow(go, 1.2), ang = go * 5.6, rad = Math.sin(Math.min(1, go * 1.6) * Math.PI * 0.5) * 1.5, side = ix > 0 ? 1 : -1;
    flyer.x = (Math.cos(ang) - 1) * rad * 0.75 * side; flyer.z = Math.sin(ang) * rad * 0.9; flyer.y = (1 - land) * 1.5 + up * 5;
    flyer.ry = side * (Math.PI * smooth(0.18, 0.3, p) - ang); flyer.rx = go > 0 ? -0.15 : 0; flyer.s = p < 0.06 ? p / 0.06 : 1 - smooth(0.86, 0.99, p);
    const flap = p > 0.14 && p < 0.24 ? 0.1 : Math.sin(a.time * 26), f = lerp(0.1, flap, r); wing[0]!.rz = -f * 0.95; wing[1]!.rz = f * 0.95; letter.s = a.fillIn > 0 || p > 0.2 ? smooth(0.16, 0.22, p) : 0;
    if (r > 0.5) { if (a.hit(0.25)) a.emit('feather', ix, 1.2, 0.4, 3); if (a.chance(0.25)) a.emit('feather', tx, Y + 1, tz + 1.1, 1); }
  };
};

const bouncyCastle: ModelFn = (k) => {
  const z0 = -0.45, cream = 0xf1e3c2, R = 0.56, X = 2.12, Z = 1.72, soft = { surf: 'rubber' } as const;
  // the bouncy floor: fat air tubes, surface at 0.5
  k.box(0, 0, z0, 4.9, 0.44, 4.1, PAL.officeBlue, { r: 0.18, ...soft }); const floor = k.part([0, 0.3, z0], () => { for (let i = 0; i < 5; i++) k.box(-1.6 + i * 0.8, 0.3, z0, 0.79, 0.2, 3.9, i % 2 ? cream : PAL.brass, { r: 0.09, ...soft }); });
  k.box(0, 0, 2.05, 2.3, 0.26, 1.1, PAL.terracotta, { r: 0.12, ...soft });
  const cols = [PAL.terracotta, PAL.sage, PAL.officeBlue, PAL.brass];
  const tower = [[-X, z0 - Z], [X, z0 - Z], [X, z0 + Z], [-X, z0 + Z]].map(([x, z], i) => k.part([x!, 0.2, z!], () => {
    const h = i < 2 ? 1.75 : 1.45, c = cols[i]!, n = 4, prof: [number, number][] = [[R * 0.8, 0]]; for (let j = 0; j < n; j++) prof.push([R * 1.06, ((j + 0.5) / n) * h], [R * 0.88, ((j + 1) / n) * h]);
    k.lathe(x!, 0.02, z!, prof, c, { seg: 12, ...soft }); k.lathe(x!, h, z!, [[R * 0.8, 0], [R * 1.3, 0.1], [R * 1.3, 0.24], [R * 0.7, 0.62], [0.09, 1.08], [0, 1.1]], i % 2 ? PAL.terracotta : cream, { seg: 12, ...soft }); k.ball(x!, h + 1.14, z!, 0.13, 'trim', { seg: 6 });
  }));
  // walls out of stacked sausages with crenellations
  const wall = k.part([0, 0.4, z0], () => {
    for (let j = 0; j < 3; j++) { const y = 0.66 + j * 0.42, c = j % 2 ? cream : PAL.stampRed; k.cyl(0, y, z0 - Z, 0.26, 3.5, c, { axis: 'x', seg: 8, bevel: 0, ...soft }); if (j < 2) for (const s of [-1, 1]) k.cyl(s * X, y, z0, 0.26, 2.7, c, { axis: 'z', seg: 8, bevel: 0, ...soft }); }
    for (let i = -1; i <= 1; i++) k.box(i * 0.95, 1.62, z0 - Z, 0.55, 0.5, 0.42, PAL.sage, { r: 0.13, ...soft });
  });
  // arch over the entrance
  const arch = k.part([0, 1.6, z0 + Z], () => { k.ring(0, 0.98, z0 + Z, 1.62, 0.25, PAL.stampRed, { axis: 'z', start: Math.PI, arc: Math.PI, seg: 12, tube: 7, ...soft }); k.plate(0, 2.56, z0 + Z + 0.28, [[-0.62, -0.32], [0.62, -0.32], [0.62, 0.32], [-0.62, 0.32]], 0.1, PAL.officeBlue, { bevel: 0.03 }); k.decal('smile', 0, 2.56, z0 + Z + 0.342, 0.54, 0.54, PAL.brass); });
  k.lvl(3, 5, () => { for (const [x, z] of [[-X, z0 - Z], [X, z0 - Z]] as const) { k.box(x, 2.9, z, 0.05, 0.6, 0.05, PAL.brass, { r: 0 }); k.plate(x + 0.26, 3.32, z, [[-0.24, -0.18], [0.3, 0], [-0.24, 0.18]], 0.04, PAL.stampRed, { bevel: 0 }); } });
  k.lvl(5, 5, () => { for (let i = -1; i <= 1; i++) k.cyl(i * 0.36, 2.94, z0 + Z, 0.17, 0.42 - Math.abs(i) * 0.08, PAL.gold, { r2: 0, seg: 5, bevel: 0 }); k.box(0, 2.84, z0 + Z, 1.1, 0.16, 0.34, PAL.gold, { r: 0 }); });
  k.lvl(4, 5, () => { for (const [x, z, c] of [[-0.9, 0.5, PAL.stampRed], [0.95, -1.4, PAL.brass], [0.2, -1.5, PAL.sage]] as const) k.ball(x, 0.68, z, 0.2, c, { seg: 7 }); });
  // blower: small, loud, essential
  const bx = 2.2, bz = 2.3; k.box(bx, 0, bz, 0.9, 0.12, 0.8, PAL.woodDark, { r: 0 }); k.cyl(bx, 0.46, bz, 0.36, 0.42, PAL.sage, { axis: 'z', seg: 12 }); k.pipe([[bx - 0.2, 0.3, bz], [bx - 0.55, 0.22, bz - 0.1], [bx - 0.6, 0.25, bz - 0.8]], 0.14, PAL.rubber, { steps: 5, seg: 6 });
  const fan = k.part([bx, 0.46, bz + 0.22], () => { for (let i = 0; i < 2; i++) k.box(bx, 0.41, bz + 0.225, 0.54, 0.1, 0.03, PAL.paper, { r: 0, rot: [0, 0, i * 1.571] }); });
  const kid = [colleague(k, -0.75, 0.5, -0.35, { seed: 5, scale: 0.95, look: { hat: 'none', hair: 'bun', outfit: 'tie' } }), colleague(k, 0.8, 0.5, -0.7, { seed: 12, scale: 0.95, look: { hat: 'none', hair: 'mohawk', outfit: 'plain' } })];
  k.lamp(bx, 0.8, bz, 0.07); k.plaque(0, 0.13, 2.61); k.pickHeight = 3;
  return (a) => {
    const r = a.run, t = a.time;
    let press = 0;
    for (let i = 0; i < 2; i++) {
      const u = (a.t * (0.82 + i * 0.11) + i * 0.47) % 1, h = 4 * u * (1 - u), g = kid[i]!, sq = Math.max(0, 1 - Math.min(u, 1 - u) * 9) * r; press = Math.max(press, sq);
      g.body.y = h * (0.85 + i * 0.25) * r - sq * 0.05; g.body.sy = 1 - sq * 0.2 + h * 0.06 * r; g.body.sx = g.body.sz = 1 + sq * 0.12; g.body.ry = Math.sin(t * 0.5 + i * 2) * 0.7 + (i ? a.t * 0.6 : 0); g.body.rz = Math.sin(a.t * 2.1 + i) * 0.12 * r;
      g.handL.y = g.handR.y = (0.15 + h * 0.6) * r; g.handL.x = 0.1 * r; g.handR.x = -0.1 * r;
    }
    const sag = 1 - (1 - r) * 0.07;
    for (let i = 0; i < 4; i++) { const w = tower[i]!, q = t * 2.1 + i * 1.7; w.rz = Math.sin(q) * 0.028 + press * 0.02 * (i % 3 ? 1 : -1); w.rx = Math.cos(q * 0.8) * 0.025; w.sy = (1 + Math.sin(q * 1.6) * 0.015 - press * 0.03) * sag; w.sx = w.sz = 1 + press * 0.03 + Math.sin(q * 1.6 + 2) * 0.012; }
    floor.sy = 1 - press * 0.12; wall.sy = 1 + Math.sin(t * 2.6) * 0.012 - press * 0.025; arch.rx = Math.sin(t * 1.8) * 0.03; arch.sy = 1 + Math.sin(t * 2.9) * 0.015 - press * 0.03; fan.rz = a.t * 18; if (r > 0.5 && a.chance(0.15)) a.emit('heart', 0, 2.2, -0.4, 1);
  };
};

const gong: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.12, 0.12); const cy = 1.02, R = 0.62;
  for (const s of [-1, 1]) { k.box(s * 0.79, 0.12, 0, 0.2, 1.68, 0.24, PAL.stampRed, { r: 0.04 }); k.box(s * 0.79, 0.12, 0, 0.27, 0.22, 0.94, PAL.woodDark, { r: 0.04 }); k.box(s * 0.79, 1.36, 0, 0.25, 0.1, 0.29, 'trim', { r: 0 }); }
  // temple beam with raised ends
  k.box(0, 1.74, 0, 1.76, 0.15, 0.34, PAL.stampRed, { r: 0.04 }); k.plate(0, 1.9, 0, [[-0.96, 0.17], [-0.98, 0.05], [-0.7, -0.02], [0.7, -0.02], [0.98, 0.05], [0.96, 0.17], [0.6, 0.09], [-0.6, 0.09]], 0.44, PAL.woodDark, { bevel: 0 });
  const disc = k.part([0, 1.72, 0], () => {
    for (const s of [-1, 1]) k.box(s * 0.3, cy + 0.46, 0, 0.05, 0.3, 0.05, PAL.paper, { r: 0 });
    k.lathe(0, cy, -0.05, [[0, 0], [R - 0.04, 0], [R, 0.03], [R, 0.09], [R - 0.05, 0.12], [R - 0.14, 0.08], [0.24, 0.1], [0.2, 0.17], [0.1, 0.2], [0, 0.2]], PAL.brass, { axis: 'z', seg: 18 });
    k.ring(0, cy, 0.05, 0.38, 0.018, PAL.woodDark, { axis: 'z', seg: 14, tube: 3 }); k.lvl(3, 5, () => k.ring(0, cy, 0.0, R, 0.045, 'trim', { axis: 'z', seg: 18, tube: 3 })); k.decal('stampMark', 0, cy, -0.06, 0.7, 0.7, PAL.brass, { rot: [0, Math.PI, 0] });
  });
  // the mallet hangs from a bracket in front
  k.box(0.0, 1.76, 0.36, 0.13, 0.1, 0.5, PAL.woodDark, { r: 0 });
  const mal = k.part([0, 1.78, 0.56], () => { k.box(0, cy, 0.56, 0.06, 0.76, 0.06, PAL.wood, { r: 0 }); k.cyl(0, cy, 0.54, 0.14, 0.36, PAL.officeBlue, { axis: 'z', seg: 9 }); k.cyl(0, cy, 0.35, 0.12, 0.05, PAL.paper, { axis: 'z', seg: 10, bevel: 0 }); k.ring(0, cy, 0.56, 0.14, 0.03, PAL.brass, { axis: 'z', seg: 10, tube: 3 }); });
  k.lvl(4, 5, () => { for (const s of [-1, 1]) k.ball(s * 0.97, 2.1, 0, 0.085, PAL.gold, { seg: 6 }); }); k.lvl(5, 5, () => k.cyl(0, 1.98, 0, 0.13, 0.26, PAL.gold, { r2: 0, seg: 5, bevel: 0 }));
  k.lamp(0.8, 0.34, 0.36, 0.05); k.plaque(0, 0.21, 0.84); k.box(0, 0.12, 0.72, 0.7, 0.2, 0.2, PAL.wood, { r: 0 });
  k.pickHeight = 2;
  return (a) => {
    // mem: 0 seconds since the blow, 1 previous mem[3], 2 ready, impact fired
    const m = a.mem; if (m[2] === 0) { m[2] = 2; m[0] = 60; } const before = m[0]!; m[0] = before + a.dt; const HIT = 0.24;
    if ((m[3]! > m[1]! + 0.2 || (a.hit(0.02) && a.run > 0.5)) && before > 0.6) m[0] = 0; m[1] = m[3]!;
    const t = m[0]!, s = t - HIT;
    if (before < HIT && t >= HIT) { a.emit('ring', 0, cy, 0.25, 1); a.emit('star', 0, cy, 0.3, 6, 0, 0.5, 1.2); a.emit('note', 0, cy + 0.4, 0.3, 2, 0, 0.5, 0.6); }
    mal.rx = t < HIT ? (t < 0.15 ? -0.75 * smooth(0, 0.15, t) : lerp(-0.75, 0.3, ((t - 0.15) / (HIT - 0.15)) ** 2)) : 0.3 * Math.exp(-s * 1.1) * Math.cos(s * 4.6) + Math.sin(a.time * 1.1) * 0.012;
    if (s > 0) { const e = Math.exp(-s * 0.9); disc.rx = Math.sin(s * 5.2) * 0.3 * e + Math.sin(a.time * 0.9) * 0.01; disc.sx = disc.sy = 1 + Math.sin(s * 62) * 0.022 * Math.exp(-s * 1.6); disc.ry = Math.sin(s * 3.1) * 0.06 * e; mal.rx = Math.min(mal.rx, 0.3); if (s > 0.15 && s < 1.3 && a.chance(5)) a.emit('ring', 0, cy, 0.2, 1); }
  };
};
export const funModels: Partial<Record<MachineId, ModelFn>> = { confettiCannon, pigeonLoft, bouncyCastle, gong };
