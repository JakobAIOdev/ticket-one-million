import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { lightPerson } from './counters';
import { bump, clamp01, lerp, smooth, type Colour, type Kit, type ModelFn, type V3 } from '../kit';

function pennants(k: Kit, a: V3, b: V3, n: number): void {
  const cols = [PAL.stampRed, PAL.paper, PAL.officeBlue, PAL.gold, PAL.sage], yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, sag = Math.sin(t * Math.PI) * 0.22; k.plate(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag, lerp(a[2], b[2], t), [[-0.14, 0], [0.14, 0], [0, -0.3]], 0.02, cols[i % 5]!, { bevel: 0, rot: [0, yaw, 0], surf: 'fabric' }); }
}
function crown(k: Kit, x: number, y: number, z: number, s: number): void { k.plate(x, y, z, [[-0.4 * s, 0], [0.4 * s, 0], [0.5 * s, 0.42 * s], [0.22 * s, 0.2 * s], [0, 0.55 * s], [-0.22 * s, 0.2 * s], [-0.5 * s, 0.42 * s]], 0.09, PAL.gold); }

const rope: ModelFn = (k) => {
  // four posts, ropes along both sides: people walk through in the middle
  for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) {
    k.cyl(x, 0, z, 0.17, 0.07, PAL.brass, { r2: 0.12, seg: 12, bevel: 0 }); k.cyl(x, 0.06, z, 0.045, 0.88, PAL.brass, { seg: 7, bevel: 0 });
    k.cyl(x, 0.78, z, 0.075, 0.1, 'trim', { seg: 8, bevel: 0 }); k.ball(x, 1.0, z, 0.1, PAL.brass, { seg: 8 });
  }
  const ropes = [-0.8, 0.8].map((x) => k.part([x, 0.86, 0], () => k.pipe([[x, 0.86, -0.76], [x, 0.68, -0.42], [x, 0.58, 0], [x, 0.68, 0.42], [x, 0.86, 0.76]], 0.055, PAL.stampRed, { surf: 'fabric', seg: 7, steps: 12 })));
  k.lvl(3, 5, () => { k.box(0, 0.0, 0, 1.2, 0.025, 1.96, PAL.stampRed, { r: 0, surf: 'fabric' }); for (const s of [-1, 1]) k.box(s * 0.56, 0.02, 0, 0.05, 0.012, 1.96, PAL.gold, { r: 0 }); });
  k.lvl(5, 5, () => { for (const x of [-0.8, 0.8]) k.ball(x, 1.14, 0.8, 0.07, PAL.gold, { seg: 6 }); });
  k.pickHeight = 1.1;
  return (a) => { ropes[0]!.rz = Math.sin(a.time * 1.7) * 0.16; ropes[1]!.rz = Math.sin(a.time * 1.5 + 2) * 0.16; };
};

const walkway: ModelFn = (k) => {
  k.box(0, 0, 0, 1.92, 0.2, 5.9, PAL.concreteDark, { r: 0.05 });
  k.conveyor(0, 0.3, 0, 1.36, 5.2, { frame: PAL.metal });
  for (const s of [-1, 1]) { k.box(0, 0.14, s * 2.74, 1.36, 0.15, 0.34, 'trim', { r: 0.03, rot: [s * 0.18, 0, 0] }); for (let i = 0; i < 5; i++) k.box(-0.52 + i * 0.26, 0.285, s * 2.6, 0.08, 0.02, 0.2, PAL.gold, { r: 0 }); }
  for (const s of [-1, 1]) {
    const x = s * 0.82;
    k.box(x, 0.16, 0, 0.16, 0.66, 5.0, PAL.officeBlue, { r: 0.04 }); k.box(x, 0.16, 0, 0.24, 0.2, 5.5, 'trim', { r: 0.04 });
    for (let i = 0; i < 4; i++) k.box(x, 0.44, -1.8 + i * 1.2, 0.18, 0.28, 0.94, tint(PAL.water, 0.35), { r: 0, surf: 'paint' });
    // rubber handrail: straight run with a moving top, round newels
    k.box(x, 0.82, 0, 0.22, 0.12, 4.9, PAL.rubber, { r: 0.04 });
    k.beltQuad([[x - 0.09, 0.945, 2.4], [x + 0.09, 0.945, 2.4], [x + 0.09, 0.945, -2.4], [x - 0.09, 0.945, -2.4]], [[-0.09, 0], [0.09, 0], [0.09, 4.8], [-0.09, 4.8]]);
    for (const z of [-2.45, 2.45]) { k.cyl(x, 0.58, z, 0.35, 0.21, PAL.rubber, { axis: 'x', seg: 13 }); k.cyl(x, 0.58, z, 0.23, 0.25, PAL.brass, { axis: 'x', seg: 9, bevel: 0 }); }
  }
  const sweep = k.part([0, 0.31, 0], () => k.plate(0, 0.315, 0, [[-0.16, -0.36], [0.16, -0.36], [0.16, 0.02], [0.4, 0.02], [0, 0.44], [-0.4, 0.02], [-0.16, 0.02]], 0.012, PAL.gold, { rot: [-Math.PI / 2, 0, 0], bevel: 0, surf: 'glow' }));
  k.lvl(3, 5, () => { for (const s of [-1, 1]) for (const z of [-2.45, 2.45]) k.ball(s * 0.82, 1.06, z, 0.13, PAL.gold, { seg: 8, surf: 'glow' }); });
  k.lvl(4, 5, () => { for (const s of [-1, 1]) k.cyl(s * 0.86, 0.2, 0, 0.05, 2.4, PAL.brass, { seg: 6 }); k.box(0, 2.45, 0, 1.96, 0.42, 0.14, 'trim', { r: 0.04 }); k.decal('queue', -0.4, 2.66, 0.076, 0.36, 0.36, PAL.paper); k.decal('arrowOut', 0.4, 2.66, 0.076, 0.36, 0.36, PAL.officeBlue); });
  k.lvl(5, 5, () => crown(k, 0, 2.86, 0, 0.8));
  k.lamp(0.82, 0.93, 1.9, 0.07); k.plaque(0.0, 0.09, 2.96); k.pickHeight = 1.2;
  return (a) => { const f = (a.t * 0.42) % 1; sweep.z = lerp(2.1, -2.1, f); sweep.s = bump(0, 0.1, 0.9, 1, f); };
};

/** Height of the chute floor at z (from the platform at z = 1.9 down to the run-out at z = -3.5). */
const chuteY = (z: number): number => { const t = clamp01((1.9 - z) / 5.4); return lerp(2.45, 0.34, smooth(-0.12, 1.06, t)) + Math.sin(t * Math.PI * 5) * 0.2 * (1 - t) * Math.min(1, t * 6); };
const chuteTilt = (z: number): number => Math.atan2(chuteY(z + 0.05) - chuteY(z - 0.05), 0.1);
/** U-shaped chute swept along chuteY. */
function chute(k: Kit, half: number, color: Colour): void {
  const N = 26, sec: [number, number, number, number][] = [[-half - 0.1, -0.12, 0, -1], [-half - 0.1, 0.4, -1, 0], [-half, 0.4, 0, 1], [-half, 0.12, 1, 0], [-half + 0.16, 0, 0.5, 0.86], [half - 0.16, 0, 0, 1], [half, 0.12, -0.5, 0.86], [half, 0.4, -1, 0], [half + 0.1, 0.4, 0, 1], [half + 0.1, -0.12, 1, 0], [-half - 0.1, -0.12, 0, -1]];
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let s = 0; s < sec.length - 1; s++) {
    const p = sec[s]!, q = sec[s + 1]!, dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
    for (let i = 0; i <= N; i++) { const z = 1.9 - (i / N) * 5.4, y = chuteY(z), t = chuteTilt(z), b = pos.length / 3; for (const c of [p, q]) { pos.push(c[0], y + c[1], z); nor.push(nx, ny * Math.cos(t), -ny * Math.sin(t)); } if (i) idx.push(b - 2, b + 1, b - 1, b - 2, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  k.geo(g, 0, 0, 0, color, { surf: 'paint' });
}
const slide: ModelFn = (k) => {
  k.box(0, 0, 2.85, 3.7, 0.12, 2.1, PAL.concreteDark, { r: 0.04 }); k.box(0, 0, -3.2, 2.7, 0.12, 1.4, PAL.concreteDark, { r: 0.04 });
  // tower with striped roof
  for (const x of [-1.05, 1.05]) for (const z of [2.0, 3.35]) k.box(x, 0.08, z, 0.24, 4.05, 0.24, PAL.wood, { r: 0.04 });
  k.box(0, 2.28, 2.67, 2.5, 0.18, 1.7, PAL.woodDark, { r: 0.04 });
  for (const s of [-1, 1]) { k.box(s * 1.05, 2.46, 2.67, 0.12, 0.72, 1.2, PAL.terracotta, { r: 0.03 }); k.box(s * 1.05, 0.3, 2.67, 0.12, 0.2, 1.9, PAL.wood, { r: 0, rot: [0.8, 0, 0] }); }
  for (let i = 0; i < 8; i++) k.lathe(0, 4.05, 2.67, [[1.85, -0.16], [1.85, 0], [0, 1.0]], i % 2 ? PAL.paper : PAL.terracotta, { seg: 1, start: (i / 8) * Math.PI * 2 + Math.PI / 8, arc: Math.PI / 4 });
  k.ball(0, 5.1, 2.67, 0.16, 'trim', { seg: 8 });
  // ladder on the south side
  for (const s of [-1, 1]) k.box(s * 0.5, 0.0, 3.6, 0.13, 3.1, 0.13, 'trim', { r: 0.03, rot: [-0.1, 0, 0] });
  for (let i = 0; i < 6; i++) k.box(0, 0.34 + i * 0.38, 3.77 - i * 0.04, 0.96, 0.09, 0.15, PAL.woodDark, { r: 0.02 });
  // chute with rolled terracotta rims and supports
  chute(k, 0.72, PAL.sage);
  for (const s of [-1, 1]) { const p: V3[] = []; for (let i = 0; i <= 11; i++) { const z = 1.9 - (i / 11) * 5.4; p.push([s * 0.77, chuteY(z) + 0.42, z]); } k.pipe(p, 0.095, PAL.terracotta, { seg: 6, steps: 24 }); k.ball(s * 0.77, chuteY(-3.5) + 0.42, -3.52, 0.13, 'trim', { seg: 8 }); }
  for (const z of [0.55, -1.15]) { const y = chuteY(z) - 0.14; for (const s of [-1, 1]) k.box(s * 0.66, 0, z, 0.16, y, 0.16, PAL.wood, { r: 0 }); k.box(0, 0, z, 1.7, 0.1, 0.5, PAL.concreteDark, { r: 0 }); k.box(0, y - 0.24, z, 1.5, 0.14, 0.12, PAL.wood, { r: 0 }); }
  // landing mat and EXIT arch at the lower end
  k.box(0, 0.1, -3.62, 1.7, 0.16, 0.6, PAL.stampRed, { r: 0.06, surf: 'fabric' });
  for (const s of [-1, 1]) k.box(s * 1.12, 0.08, -3.0, 0.17, 2.75, 0.17, PAL.wood, { r: 0.03 });
  k.box(0, 2.4, -3.0, 2.6, 0.66, 0.16, PAL.leafDark, { r: 0.05 });
  for (const d of [1, -1]) k.decal('exit', 0, 2.73, -3.0 + d * 0.086, 1.0, 0.72, tint(PAL.leaf, 0.35), { rot: [0, d > 0 ? 0 : Math.PI, 0] });
  k.lvl(2, 5, () => pennants(k, [-1.05, 3.9, 2.0], [-1.12, 2.7, -2.9], 9)); k.lvl(3, 5, () => pennants(k, [1.05, 3.9, 2.0], [1.12, 2.7, -2.9], 9));
  k.lvl(4, 5, () => { for (const s of [-1, 1]) k.ball(s * 1.12, 2.95, -3.0, 0.17, PAL.gold, { seg: 8, surf: 'glow' }); }); k.lvl(5, 5, () => crown(k, 0, 5.18, 2.67, 1.1));
  k.box(1.5, 0.1, 3.5, 0.5, 0.75, 0.3, PAL.concrete, { r: 0.04 }); k.lamp(1.5, 0.85, 3.5, 0.09); k.plaque(1.5, 0.5, 3.68);
  const v = lightPerson(k, 0, 0.36, 0, 41, { hat: 'bowler', hatColor: PAL.officeBlueDark, cloth: PAL.brass, glasses: 'none' }, 0, Math.PI);
  k.pickHeight = 4;
  return (a) => {
    // the visitor queues on the platform, slides on their back with both arms up and hops off
    const q = (a.t * 0.3 + a.seed) % 1, s = smooth(0.16, 0.86, q) * 0.35 + 0.65 * clamp01((q - 0.16) / 0.7) ** 1.5, z = q < 0.16 ? lerp(2.5, 1.85, smooth(0.04, 0.14, q)) : lerp(1.85, -3.35, s);
    const lie = smooth(0.13, 0.22, q) * (1 - smooth(0.83, 0.9, q)), off = smooth(0.86, 0.96, q);
    v.body.z = z - off * 0.3; v.body.y = chuteY(Math.min(1.9, z)) - 0.36 + (q > 0.86 ? Math.sin(clamp01((q - 0.86) / 0.1) * Math.PI) * 0.4 : 0) + lie * 0.22 + 0.04;
    v.body.rx = lie * (1.05 + chuteTilt(z) * -0.4 + Math.sin(a.time * 9) * 0.04); v.body.s = smooth(0, 0.05, q) * (1 - smooth(0.95, 1, q));
    v.handL.y = v.handR.y = lie * 0.85 + off * 0.9; v.handL.rz = lie * 0.4; v.handR.rz = -lie * 0.4; v.handL.x = Math.sin(a.time * 13) * 0.05 * lie; v.handR.x = -v.handL.x;
    if (a.hit(0.5) && a.run > 0.5 && q > 0.85) a.emit('dust', 0, 0.3, -3.6, 3, 0, 0, -1);
  };
};

const trampoline: ModelFn = (k) => {
  const R = 1.62, Y = 0.44, cols = [PAL.stampRed, PAL.gold, PAL.officeBlue, PAL.sage, PAL.terracotta, PAL.water];
  for (let i = 0; i < 6; i++) { const an = ((i + 0.5) / 6) * Math.PI * 2, c = Math.cos(an) * 1.64, s = Math.sin(an) * 1.64; k.cyl(c, 0, s, 0.08, 0.4, 'trim', { seg: 7, bevel: 0 }); k.cyl(c, 0, s, 0.17, 0.06, PAL.rubber, { seg: 8, bevel: 0 }); }
  k.ring(0, 0.34, 0, 1.68, 0.075, 'trim', { seg: 24, tube: 6 });
  for (let i = 0; i < 12; i++) k.lathe(0, Y, 0, [[R + 0.25, -0.08], [R + 0.25, 0.05], [R + 0.13, 0.12], [R - 0.16, 0.12], [R - 0.27, 0.06], [R - 0.28, -0.04]], cols[i % 6]!, { seg: 2, start: (i / 12) * Math.PI * 2 + 0.025, arc: Math.PI / 6 - 0.05 });
  k.cyl(0, 0.02, 0, 1.5, 0.02, 0x2a2624, { seg: 20, bevel: 0, surf: 'rubber' });
  const mat = k.part([0, Y, 0], () => { k.lathe(0, Y, 0, [[1.4, 0], [1.05, -0.14], [0.6, -0.27], [0.0, -0.34]], PAL.officeBlueDark, { seg: 20, surf: 'fabric' }); k.lathe(0, Y + 0.006, 0, [[0.62, -0.262], [0.44, -0.29]], PAL.paper, { seg: 18, surf: 'paint' }); });
  const v = lightPerson(k, 0, Y, 0, 52, { hat: 'none', hair: 'mohawk', hairColor: PAL.stampRed, cloth: PAL.brass, outfit: 'tie', glasses: 'square' }, 0);
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 1.7, 0, -1.7, 0.06, 2.5, PAL.brass, { seg: 6 }); k.ball(s * 1.7, 2.55, -1.7, 0.13, 'trim', { seg: 8 }); } pennants(k, [-1.7, 2.45, -1.7], [1.7, 2.45, -1.7], 9); });
  k.lvl(5, 5, () => { for (const s of [-1, 1]) k.plate(s * 1.7, 2.66, -1.7, [[-0.2, 0], [0.2, 0], [0.26, 0.24], [0, 0.32], [-0.26, 0.24]], 0.06, PAL.gold, { bevel: 0 }); });
  k.box(1.6, 0, 1.68, 0.62, 0.42, 0.34, PAL.concrete, { r: 0.04 }); k.plaque(1.55, 0.24, 1.87); k.lamp(1.7, 0.42, 1.66, 0.07);
  k.pickHeight = 1.2;
  return (a) => {
    // contact phase f < 0.3 (mat goes down and springs back), flight afterwards; every third jump is a flip
    const j = a.t * 0.85 + a.seed * 3, n = Math.floor(j), f = j - n, r = a.run, c = f < 0.3 ? Math.sin((f / 0.3) * Math.PI) : 0, u = (f - 0.3) / 0.7, air = f > 0.3 ? 4 * u * (1 - u) : 0, big = n % 3 === 2 ? 2.1 : 1.45;
    const ring = f > 0.3 ? Math.cos(u * 26) * Math.exp(-u * 5) * -0.45 : 0; mat.sy = 0.12 + (c * 1.15 + ring) * r;
    const turn = n % 3 === 2 && f > 0.3 ? smooth(0.12, 0.88, u) * Math.PI * 2 * r : 0, sq = 1 - 0.26 * c * r + (f > 0.3 ? 0.14 * (1 - smooth(0, 0.3, u)) : 0) * r;
    v.body.y = -0.03 + (air * big - c * 0.34) * r + 0.75 * (1 - Math.cos(turn)); v.body.z = -0.75 * Math.sin(turn); v.body.rx = turn; v.body.sy = sq; v.body.sx = v.body.sz = 1 + (1 - sq) * 0.6;
    v.body.ry = n % 3 === 1 && f > 0.3 ? smooth(0, 1, u) * Math.PI * 2 * r : 0;
    const up = air * 0.75 * r; v.handL.y = v.handR.y = up; v.handL.x = up * 0.15; v.handR.x = -up * 0.15; v.handL.rz = up; v.handR.rz = -up;
    if (f > 0.3 && a.mem[0]! <= 0.3 && r > 0.5) { a.emit('dust', 0.9, 0.55, 0.9, 2, 0.6, 0, 0.6); a.emit('dust', -0.9, 0.55, 0.9, 2, -0.6, 0, 0.6); if (a.level >= 4) a.emit('star', 0, 0.8, 0, 3); } a.mem[0] = f;
  };
};

const peopleCannon: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.16);
  k.cyl(0, 0.14, -0.2, 2.35, 0.26, PAL.wood, { seg: 22 }); k.ring(0, 0.4, -0.2, 2.28, 0.075, 'trim', { seg: 22, tube: 4 });
  const tilt = -0.72, piv: V3 = [0, 1.45, -0.1], cy = Math.cos(tilt), sy = Math.sin(tilt), on = (d: number, r = 0): V3 => [0, piv[1] + cy * d - sy * r, piv[2] + sy * d + cy * r], R3: V3 = [tilt, 0, 0];
  // carriage and wheels
  for (const s of [-1, 1]) {
    k.box(s * 1.12, 0.36, -0.1, 0.34, 1.5, 1.9, PAL.terracotta, { taper: [1, 0.42], r: 0.07 }); k.cyl(s * 1.2, 1.5, -0.1, 0.32, 0.32, 'trim', { axis: 'x', seg: 12 });
    k.cyl(s * 1.52, 1.0, 0.2, 0.78, 0.2, PAL.woodDark, { axis: 'x', seg: 16, bevel: 0 }); k.ring(s * 1.52, 1.0, 0.2, 0.78, 0.1, PAL.brass, { axis: 'x', seg: 16, tube: 4 }); k.cyl(s * 1.6, 1.0, 0.2, 0.18, 0.24, PAL.brass, { axis: 'x', seg: 9 });
    for (let i = 0; i < 3; i++) k.box(s * 1.64, 0.93, 0.2, 0.05, 0.14, 1.4, PAL.wood, { rot: [(i * Math.PI) / 3 + 0.3, 0, 0], r: 0 });
  }
  const barrel = k.part(piv, () => {
    const b = on(-1.05); k.lathe(b[0], b[1], b[2], [[0, -0.1], [0.45, -0.04], [0.8, 0.2], [0.94, 0.6], [0.9, 1.1], [0.76, 1.9], [0.74, 2.7], [0.6, 2.7], [0.58, 1.8], [0, 1.8]], PAL.officeBlue, { rot: R3, seg: 18 });
    for (const [d, r] of [[-0.5, 0.95], [0.35, 0.86], [1.1, 0.77]] as const) { const p = on(d); k.ring(p[0], p[1], p[2], r, 0.085, 'trim', { rot: R3, seg: 18, tube: 4 }); }
    const m = on(1.72); for (let i = 0; i < 10; i++) k.ring(m[0], m[1], m[2], 0.7, 0.2, i % 2 ? PAL.paper : PAL.stampRed, { rot: R3, start: (i / 10) * Math.PI * 2, arc: Math.PI / 5, seg: 2, tube: 6, surf: 'fabric' });
    const e = on(-1.28); k.ball(e[0], e[1], e[2], 0.24, PAL.brass, { seg: 10 }); const q = on(0.72, 0.83); k.decal('queue', q[0], q[1], q[2], 0.66, 0.66, PAL.paper, { rot: R3 });
  });
  // stairs up to the breech on the south side
  for (let i = 0; i < 4; i++) k.box(-1.35, 0.14, 2.6 - i * 0.36, 1.1, 0.3 + i * 0.27, 0.4, i % 2 ? PAL.concrete : tint(PAL.concrete, -0.12), { r: 0.03, surf: 'concrete' });
  k.box(-1.35, 0.14, 1.12, 1.16, 1.14, 0.56, PAL.concrete, { r: 0.04 });
  k.pipe([[-1.9, 1.05, 2.7], [-1.9, 2.05, 1.3], [-1.9, 2.05, 0.9]], 0.05, PAL.brass, { straight: true, seg: 6 }); for (const [z, y, h] of [[2.65, 0.3, 0.8], [0.95, 1.2, 0.85]] as const) k.cyl(-1.9, y, z, 0.045, h, PAL.brass, { seg: 6, bevel: 0 });
  // target sign: this is where you are going
  k.cyl(1.95, 0.14, 1.95, 0.075, 2.0, PAL.woodDark, { seg: 7 });
  const sign = k.part([1.95, 2.1, 1.95], () => { k.cyl(1.95, 2.35, 2.02, 0.62, 0.1, PAL.wood, { axis: 'z', seg: 18 }); k.decal('target', 1.95, 2.35, 2.075, 0.84, 0.84, PAL.wood); k.plate(1.95, 3.08, 2.02, [[-0.2, -0.05], [0.2, -0.05], [0, 0.26]], 0.08, PAL.stampRed); });
  // crate of spare helmets
  k.box(1.1, 0.16, 2.4, 0.8, 0.42, 0.62, PAL.wood, { r: 0.03 }); for (const [x, z, c] of [[0.92, 2.36, PAL.gold], [1.28, 2.48, PAL.stampRed]] as const) k.lathe(x, 0.56, z, [[0.2, 0], [0.17, 0.12], [0, 0.2]], c, { seg: 10 });
  k.lvl(2, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 2.6, 0.14, -2.6, 0.06, 2.2, PAL.brass, { seg: 6 }); k.plate(s * 2.6 + 0.36, 2.1, -2.6, [[-0.34, -0.22], [0.4, 0], [-0.34, 0.22]], 0.04, s > 0 ? PAL.stampRed : PAL.gold, { bevel: 0 }); } });
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 2.45, 0.14, 0.9, 0.24, 0.9, PAL.sage, { seg: 10 }); k.ball(s * 2.45, 1.08, 0.9, 0.2, 'trim', { seg: 8 }); } });
  k.lvl(5, 5, () => { const c = on(0.2, -1.02); k.plate(c[0], c[1], c[2], [[-0.5, 0], [0.5, 0], [0.62, 0.5], [0.26, 0.24], [0, 0.66], [-0.26, 0.24], [-0.62, 0.5]], 0.1, PAL.gold); });
  k.lamp(-0.4, 0.16, 2.62, 0.1); k.box(-0.0, 0.14, 2.6, 0.7, 0.36, 0.2, PAL.concrete, { r: 0.03 }); k.plaque(0, 0.34, 2.73);
  const o = on(1.0), v = lightPerson(k, 0, 0, 0, 63, { hat: 'none', hair: 'bald', cloth: PAL.terracotta, glasses: 'square', outfit: 'plain' }, 0, Math.PI);
  k.into(v.body, () => { k.lathe(0, 1.3, 0, [[0.34, 0], [0.33, 0.14], [0.22, 0.29], [0, 0.35]], PAL.gold, { seg: 12 }); k.box(0, 1.5, 0, 0.09, 0.2, 0.62, PAL.stampRed, { r: 0 }); });
  k.pickHeight = 3.4;
  return (a) => {
    // own slow loop: helmet peeks out, ducks, bang, long arc, next one
    const q = (a.t * 0.28 + a.seed) % 1, S = 0.5, r = a.run, rec = bump(S, S + 0.02, S + 0.03, S + 0.2, q), swell = bump(0.36, S - 0.02, S, S + 0.03, q);
    barrel.y = -cy * rec * 0.5; barrel.z = -sy * rec * 0.5; barrel.rx = Math.sin(a.time * 0.8) * 0.02; barrel.sx = 1 + swell * 0.1; barrel.sz = 1 + swell * 0.1; barrel.sy = 1 - swell * 0.08;
    const b = v.body; b.rx = tilt;
    if (q < S) {
      const d = smooth(0.06, 0.2, q) * 1.05 - smooth(0.36, 0.44, q) * 0.75; b.y = o[1] + cy * (d - 0.75); b.z = o[2] + sy * (d - 0.75); b.s = q < 0.02 ? 0 : 0.92; b.ry = Math.sin(a.time * 2.2) * 0.5 * bump(0.16, 0.22, 0.32, 0.38, q);
    } else {
      const u = (q - S) / (1 - S), w = u * 1.15; b.y = o[1] + 0.4 + 7.6 * w - 6.9 * w * w; b.z = o[2] - 0.4 - 9 * w; b.rx = tilt - u * 7; b.s = 0.92 * (1 - smooth(0.72, 0.95, u)); v.handL.y = v.handR.y = 0.75; v.handL.x = Math.sin(a.time * 20) * 0.08; v.handR.x = -v.handL.x;
    }
    if (a.mem[0]! < S && q >= S && r > 0.5) { const y = piv[1] + cy * 1.9, z = piv[2] + sy * 1.9; a.emit('smoke', 0, y, z, 7, 0, 1.6, -2); a.emit('spark', 0, y, z, 8, 0, 3, -3); a.emit('dust', -1.6, 0.4, 0.8, 3); a.emit('dust', 1.6, 0.4, 0.8, 3); if (a.level >= 3) a.emit('confetti', 0, y, z, 8 + a.level * 3, 0, 3, -3); }
    a.mem[0] = q; sign.rx = Math.sin(a.time * 30) * 0.08 * rec; sign.rz = Math.sin(a.time * 1.2) * 0.02;
  };
};
export const flowModels: Partial<Record<MachineId, ModelFn>> = { rope, walkway, slide, trampoline, peopleCannon };
