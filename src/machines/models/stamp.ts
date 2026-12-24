import { PAL, tint } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { BELT_TOP, bump, clamp01, lerp, slam, smooth, type Colour, type Kit, type ModelFn } from '../kit';

/** Rubber stamp standing on (x, y, z), about 1.0 * s tall: red die, block, waisted neck, round wooden knob. */
export function rubberStamp(k: Kit, x: number, y: number, z: number, s: number, block: Colour = PAL.wood, knob: Colour = PAL.wood, seg = 14): void {
  k.cyl(x, y, z, 0.3 * s, 0.08 * s, PAL.stampRed, { seg, bevel: 0 });
  k.lathe(x, y + 0.08 * s, z, [[0.36 * s, 0], [0.36 * s, 0.16 * s], [0.28 * s, 0.24 * s], [0.1 * s, 0.34 * s], [0.1 * s, 0.55 * s]], block, { seg });
  k.ball(x, y + 0.74 * s, z, 0.21 * s, knob, { seg });
}
/** Low port opening for tables whose top is under the standard frame (top = underside of the table). */
export function lowPort(k: Kit, cx: number, cz: number, input: boolean, top: number): void {
  const d = input ? 1 : -1, f = input ? PAL.officeBlue : PAL.terracotta, z = cz + d * 0.72;
  for (const s of [-1, 1]) k.box(cx + s * 0.68, 0.06, z, 0.16, top - 0.06, 0.42, f);
  k.box(cx, top - 0.16, z, 1.5, 0.16, 0.44, f);
  k.box(cx, 0.06, z, 1.24, 0.24, 0.48, PAL.rubber, { r: 0 });
  k.box(cx, 0.34, cz + d * 0.55, 1.22, top - 0.4, 0.06, 0x17151a, { r: 0, surf: 'rubber' });
  k.conveyor(cx, BELT_TOP, cz + d * 0.76, 1.16, 0.44, { ry: 0 });
  k.decal(input ? 'arrowIn' : 'arrowOut', cx, top - 0.08, cz + d * 0.951, 0.16, 0.13, f, { rot: [0, input ? 0 : Math.PI, 0] });
}

const stampDesk: ModelFn = (k) => {
  k.autoPorts = false;
  k.base(PAL.concreteDark, 0.07, 0.06);
  for (const s of [-1, 1]) k.box(s * 0.83, 0.06, 0, 0.2, 0.78, 1.5, PAL.woodDark);
  k.box(0, 0.06, 0, 1.5, 0.76, 1.0, PAL.wood, { r: 0 });
  lowPort(k, 0, 0, true, 0.82); lowPort(k, 0, 0, false, 0.82);
  k.box(0, 0.8, 0, 1.94, 0.05, 1.8, 'trim', { r: 0.02 });
  k.box(0, 0.84, 0, 1.9, 0.12, 1.84, PAL.wood, { r: 0.04 });
  k.box(-0.18, 0.955, 0.08, 1.12, 0.02, 1.2, PAL.sage, { r: 0, surf: 'fabric' });
  k.sheet(-0.18, 0.975, 0.12, 'form', { rot: [0, 0.07, 0], w: 0.7, d: 0.9, h: 0.03 });
  // ink pad with its lid open
  k.box(0.64, 0.955, 0.3, 0.52, 0.09, 0.6, PAL.officeBlueDark, { r: 0.025 }); k.box(0.64, 1.04, 0.3, 0.42, 0.02, 0.5, PAL.stampRed, { r: 0, surf: 'fabric' });
  // rack with the small stamps
  k.box(0, 0.955, -0.72, 1.5, 0.1, 0.28, PAL.woodDark, { r: 0 }); k.box(0, 1.05, -0.82, 1.5, 0.34, 0.07, PAL.wood, { r: 0.02 });
  [PAL.officeBlue, PAL.brass, PAL.sage].forEach((c, i) => { const x = -0.52 + i * 0.36; k.cyl(x, 1.05, -0.7, 0.12, 0.2, c, { seg: 7, bevel: 0, r2: 0.05 }); k.ball(x, 1.31, -0.7, 0.085, PAL.wood, { seg: 6 }); });
  k.lvl(3, 5, () => { k.pipe([[0.78, 0.95, -0.55], [0.82, 1.55, -0.55], [0.5, 1.72, -0.35]], 0.035, 'trim', { steps: 4 }); k.lathe(0.42, 1.5, -0.3, [[0.24, 0], [0.09, 0.22], [0, 0.24]], PAL.brass, { rot: [0.2, 0, -0.3], seg: 9 }); k.ball(0.43, 1.53, -0.29, 0.1, PAL.gold, { surf: 'glow', seg: 5 }); });
  k.lvl(5, 5, () => { k.plate(-0.05, 1.4, -0.82, [[-0.4, 0], [0.4, 0], [0.46, 0.34], [0.2, 0.16], [0, 0.42], [-0.2, 0.16], [-0.46, 0.34]], 0.07, PAL.gold); });
  const stamp = k.part([0.64, 1.06, 0.3], () => { rubberStamp(k, 0.64, 1.06, 0.3, 0.92, 'trim', PAL.wood, 12); });
  k.lamp(-0.8, 0.96, 0.76, 0.07); k.plaque(0.52, 0.9, 0.925);
  k.slot('in', -0.18, 1.0, 0.12, 2, { dy: 0.1 });
  k.pickHeight = 1.7;
  return (a) => {
    // resting on the pad; hovers over the form while being worked, m is the moment of a stamp by hand
    const m = a.mem[3]!, w = Math.max(a.run * 0.999, smooth(0, 0.5, m)), hand = smooth(0.25, 1, m), lift = (0.16 + 0.34 * slam(a.p, 0.8)) * a.run * (1 - hand);
    const arc = Math.sin(clamp01(w) * Math.PI) * 0.3 * (1 - hand);
    stamp.x = lerp(0, -0.8, w); stamp.z = lerp(0, -0.1, w); stamp.y = lerp(0, -0.045 + 0.06 * Math.min(1, a.fillIn * 6), w) + lift + arc;
    stamp.rz = 0.22 * lift * 2 + Math.sin(a.time * 1.3) * 0.015 * w * (1 - hand);
    stamp.sy = 1 - 0.22 * hand; stamp.sx = stamp.sz = 1 + 0.13 * hand;
  };
};

const stampBot: ModelFn = (k) => {
  k.base();
  k.box(0, 0.12, 0, 1.7, 0.92, 1.16, PAL.concrete);
  k.box(0, 1.03, 0, 1.76, 0.09, 1.5, 'trim', { r: 0.03 });
  k.box(0.46, 1.12, 0.12, 0.8, 0.07, 1.0, PAL.rubber, { r: 0 }); k.sheet(0.46, 1.19, 0.14, 'form', { w: 0.62, d: 0.8, h: 0.03 });
  for (const s of [-1, 1]) k.decal('gear', s * 0.856, 0.58, 0, 0.44, 0.44, PAL.concrete, { rot: [0, s * Math.PI / 2, 0] });
  k.cyl(-0.36, 1.1, -0.12, 0.3, 0.1, PAL.woodDark, { seg: 10, bevel: 0 });
  const body = k.part([-0.36, 1.16, -0.12], () => {
    k.box(-0.36, 1.18, -0.12, 0.72, 0.56, 0.58, PAL.sage, { r: 0.12, taper: [0.86, 0.9] });
    k.decal('stampMark', -0.38, 1.44, 0.171, 0.26, 0.26, PAL.sage, { rot: [-0.05, 0, 0] });
    k.cyl(0.02, 1.52, -0.12, 0.17, 0.16, PAL.brass, { axis: 'x', seg: 8 });
    k.cyl(-0.36, 1.72, -0.12, 0.13, 0.1, PAL.rubber, { seg: 7, bevel: 0 });
  });
  const head = k.part([-0.36, 1.8, -0.12], () => {
    k.box(-0.36, 1.8, -0.12, 0.9, 0.62, 0.66, tint(PAL.sage, 0.25), { r: 0.14, surf: 'paint' });
    k.box(-0.36, 1.9, 0.2, 0.7, 0.42, 0.05, PAL.ink, { r: 0 });
    for (const s of [-1, 1]) k.cyl(-0.36 + s * 0.47, 2.1, -0.12, 0.13, 0.08, PAL.terracotta, { axis: 'x', seg: 8, bevel: 0 });
    k.cyl(-0.3, 2.4, -0.12, 0.025, 0.26, PAL.brass, { seg: 4, bevel: 0 });
    k.ball(-0.3, 2.7, -0.12, 0.085, PAL.stampRed, { seg: 6 });
    k.box(-0.36, 1.955, 0.232, 0.2, 0.035, 0.012, PAL.gold, { r: 0, surf: 'glow' });
    k.lvl(5, 5, () => k.plate(-0.42, 2.38, 0.12, [[-0.3, 0], [0.3, 0], [0.36, 0.28], [0.15, 0.13], [0, 0.34], [-0.15, 0.13], [-0.36, 0.28]], 0.06, PAL.gold));
  }, body);
  const eyes = k.part([-0.36, 2.14, 0.23], () => { for (const s of [-1, 1]) k.cyl(-0.36 + s * 0.17, 2.14, 0.23, 0.085, 0.03, PAL.gold, { axis: 'z', seg: 10, surf: 'glow', bevel: 0 }); }, head);
  const arm = k.part([0.02, 1.52, -0.12], () => {
    k.pipe([[0.06, 1.52, -0.12], [0.3, 1.66, -0.04], [0.46, 1.74, 0.1]], 0.1, PAL.terracotta, { steps: 4, seg: 6 }); k.ball(0.46, 1.76, 0.1, 0.15, PAL.brass, { seg: 8 });
  }, body);
  const stamp = k.part([0.46, 1.76, 0.1], () => { k.cyl(0.46, 1.22, 0.1, 0.25, 0.07, PAL.stampRed, { seg: 12, bevel: 0 }); k.cyl(0.46, 1.29, 0.1, 0.3, 0.2, 'trim', { seg: 12, r2: 0.22 }); k.cyl(0.46, 1.48, 0.1, 0.09, 0.22, PAL.wood, { seg: 6, bevel: 0 }); }, arm);
  const wave = k.part([-0.74, 1.6, -0.1], () => { k.box(-0.8, 1.28, -0.1, 0.15, 0.36, 0.17, PAL.terracotta, { r: 0.05 }); k.ball(-0.8, 1.24, -0.1, 0.11, PAL.brass, { seg: 6 }); }, body);
  k.lvl(3, 5, () => { k.box(-0.36, 1.2, -0.5, 0.5, 0.44, 0.16, 'trim', { r: 0 }); });
  k.lamp(0.8, 1.12, -0.56, 0.07); k.plaque(-0.45, 1.08, 0.75);
  k.pickHeight = 2.5;
  return (a) => {
    const dead = a.status === 'noPower' ? 1 : 0; a.mem[0] = a.mem[0]! + (dead - a.mem[0]!) * Math.min(1, a.dt * 4);
    const d = a.mem[0]!, r = a.run, up = slam(a.p, 0.55) * r, idle = (1 - r) * (1 - d);
    const look = Math.sin(a.time * 0.7) + Math.sin(a.time * 1.9 + 1) * 0.5;
    arm.rz = up * 0.85 - d * 0.02; stamp.rz = -arm.rz; arm.rx = 0;
    const hit = bump(0.6, 0.63, 0.68, 0.85, a.p) * r;
    body.sy = 1 - hit * 0.09; body.rz = -hit * 0.06 + up * 0.05; body.rx = d * 0.12;
    head.ry = 0.45 * r * (1 - up * 0.4) + look * 0.5 * idle; head.rx = 0.16 * r + d * 0.5 + Math.sin(a.time * 0.5) * 0.06 * idle; head.rz = look * 0.08 * idle + up * 0.1; head.y = -hit * 0.04;
    const b = (a.time * 0.31) % 1; eyes.sy = d > 0.5 ? 0.12 : b > 0.96 ? 0.15 : 1; eyes.sx = 1;
    wave.rz = -(0.1 + a.pulse * 1.9 + 0.08 * Math.sin(a.time * 2) * (1 - d)); wave.rx = -0.2 * up;
    if (a.hit(0.64) && r > 0.5) a.emit('dust', 0.46, 1.24, 0.3, 2);
    if (d > 0.5 && a.chance(0.5)) a.emit('zzz', -0.2, 2.5, 0, 1);
  };
};

const stampHammer: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.16);
  const cx = -0.45;
  // anvil block between the ports
  k.box(-0.55, 0.14, 0, 2.5, 0.72, 2.96, PAL.concrete, { r: 0.09 });
  k.box(cx, 0.84, 0, 1.8, 0.2, 1.9, 'trim', { r: 0.05 }); k.box(cx, 1.03, 0, 1.44, 0.06, 1.5, PAL.rubber, { r: 0.02 }); k.sheet(cx, 1.09, 0.02, 'stamped', { w: 1.05, d: 1.32, h: 0.04 });
  // frame
  for (const s of [-1, 1]) {
    k.box(cx + s * 1.12, 0.14, 0, 0.32, 3.75, 0.5, PAL.officeBlue, { r: 0.06 });
    for (const z of [-1, 1]) k.box(cx + s * 1.12, 0.8, z * 0.52, 0.22, 1.7, 0.24, PAL.officeBlueDark, { rot: [-z * 0.42, 0, 0], r: 0.04 });
    k.box(cx + s * 0.93, 1.1, 0, 0.09, 2.6, 0.24, PAL.brass, { r: 0 });
  }
  const top = k.part([cx, 3.8, 0], () => {
    k.box(cx, 3.78, 0, 2.86, 0.42, 0.74, PAL.wood, { r: 0.08 });
    for (const s of [-1, 1]) k.box(cx + s * 1.12, 3.74, 0, 0.42, 0.5, 0.82, 'trim', { r: 0.05 });
    k.decal('stampMark', cx, 3.99, 0.376, 0.38, 0.38, PAL.wood);
    k.lvl(2, 5, () => { k.ball(cx - 1.12, 4.34, 0, 0.16, 'trim', { seg: 9 }); k.ball(cx + 1.12, 4.34, 0, 0.16, 'trim', { seg: 9 }); });
    k.lvl(4, 5, () => { for (const s of [-1, 1]) { k.cyl(cx + s * 0.5, 4.18, 0, 0.13, 0.5, PAL.terracotta, { r2: 0.1, seg: 9 }); k.ring(cx + s * 0.5, 4.64, 0, 0.12, 0.04, 'trim', { seg: 9 }); } });
    k.lvl(5, 5, () => k.plate(cx, 4.2, 0.2, [[-0.34, 0], [0.34, 0], [0.42, 0.42], [0.18, 0.2], [0, 0.52], [-0.18, 0.2], [-0.42, 0.42]], 0.1, PAL.gold));
  });
  const head = k.part([cx, 1.13, 0], () => {
    k.box(cx, 1.13, 0, 1.12, 0.14, 1.12, PAL.stampRed, { r: 0.03 });
    k.box(cx, 1.26, 0, 1.6, 0.78, 1.42, PAL.terracotta, { r: 0.12 });
    k.box(cx, 1.42, 0, 1.68, 0.14, 1.5, 'trim', { r: 0.04 }); k.box(cx, 1.78, 0, 1.68, 0.12, 1.5, 'trim', { r: 0.04 });
    k.cyl(cx, 2.02, 0, 0.42, 0.3, PAL.wood, { r2: 0.26, seg: 14 }); k.ring(cx, 2.42, 0, 0.13, 0.05, PAL.brass, { axis: 'z', seg: 9 });
    k.decal('a38', cx, 1.665, 0.716, 0.42, 0.26, PAL.terracotta);
  });
  const chain = k.part([cx, 3.8, 0], () => { for (let i = 0; i < 6; i++) k.box(cx, 2.52 + i * 0.215, 0, i % 2 ? 0.06 : 0.17, 0.24, i % 2 ? 0.17 : 0.06, PAL.metal, { r: 0 }); });
  // drive on the right: motor, big cam wheel
  k.box(1.32, 0.14, -0.75, 0.98, 1.0, 1.3, PAL.concrete); k.box(1.32, 1.1, -0.75, 1.02, 0.1, 1.34, 'trim', { r: 0.03 }); k.decal('grille', 1.32, 0.66, -0.092, 0.56, 0.5, PAL.concrete);
  k.box(1.2, 0.14, 0.62, 0.4, 1.6, 0.5, PAL.officeBlue, { taper: [0.8, 0.6] });
  const wheel = k.part([1.5, 1.62, 0.62], () => {
    k.cyl(1.5, 1.62, 0.62, 0.78, 0.16, PAL.woodDark, { axis: 'x', seg: 18 }); k.ring(1.5, 1.62, 0.62, 0.78, 0.075, PAL.brass, { axis: 'x', seg: 18, tube: 6 });
    k.cyl(1.5, 1.62, 0.62, 0.17, 0.34, PAL.brass, { axis: 'x', seg: 10 });
    for (let i = 0; i < 3; i++) k.box(1.6, 1.62 - 0.06, 0.62, 0.05, 0.12, 1.36, PAL.wood, { rot: [(i * Math.PI) / 3, 0, 0], r: 0 });
    k.cyl(1.64, 2.12, 0.62, 0.1, 0.18, PAL.stampRed, { axis: 'x', seg: 8 });
  });
  const splash = k.part([cx, 1.1, 0], () => {
    const o: [number, number][] = []; for (let i = 0; i < 18; i++) { const an = (i / 18) * Math.PI * 2, r = i % 2 ? 0.62 : 0.98 - (i % 4) * 0.07; o.push([Math.cos(an) * r, Math.sin(an) * r]); }
    k.plate(cx, 1.12, 0, o, 0.03, PAL.stampRed, { rot: [-Math.PI / 2, 0, 0], bevel: 0 });
  });
  k.lamp(1.65, 1.2, -0.3); k.plaque(0.75, 0.5, 1.5); k.box(0.75, 0.14, 1.36, 0.8, 0.5, 0.22, PAL.concrete);
  k.pickHeight = 4.2;
  return (a) => {
    const at = 0.62, h = slam(a.p, at) * a.run, q = a.p - at - 0.07, jolt = q > 0 ? Math.exp(-q * 14) * Math.sin(q * 90) * a.run : 0;
    head.y = h * 1.18; head.sy = 1 - bump(at + 0.05, at + 0.075, at + 0.09, at + 0.2, a.p) * 0.14 * a.run; head.rz = Math.sin(a.p * 12) * 0.02 * h;
    chain.sy = (3.8 - 2.5 - head.y) / 1.3; top.y = jolt * 0.06; top.rz = jolt * 0.02;
    wheel.rx = -(a.p < at ? smooth(0, at, a.p) * 0.7 : 0.7 + 0.3 * smooth(at, at + 0.3, a.p)) * Math.PI * 2;
    const s = bump(at + 0.06, at + 0.1, at + 0.16, at + 0.34, a.p) * a.run; splash.s = s < 0.02 ? 0 : 0.6 + s * 0.42; splash.sy = 1;
    if (a.hit(at + 0.07) && a.run > 0.5) { a.emit('dust', cx - 0.9, 0.95, 0.7, 4, -1, 0, 1); a.emit('dust', cx + 0.9, 0.95, 0.7, 4, 1, 0, 1); a.emit('paper', cx, 1.2, 0.8, 2, 0, 0.5, 1); a.emit('spark', cx, 1.3, 0.8, 3, 0, 0, 1); }
    if (a.level >= 4 && a.chance(2 * a.run)) a.emit('steam', cx + 0.5, 4.75, 0, 1);
  };
};

const stampCarousel: ModelFn = (k) => {
  k.base(PAL.concreteDark, 0.14);
  k.cyl(0, 0.12, 0, 2.5, 0.66, PAL.officeBlue, { seg: 28, r2: 2.42 }); k.ring(0, 0.76, 0, 2.42, 0.09, 'trim', { seg: 28, tube: 5 });
  for (let i = 0; i < 12; i++) { const an = ((i + 0.5) / 12) * Math.PI * 2; if (Math.abs(Math.sin(an)) > 0.95) continue; k.decal(i % 2 ? 'star' : 'seal', Math.cos(an) * 2.485, 0.44, Math.sin(an) * 2.485, 0.4, 0.4, PAL.officeBlue, { rot: [0, Math.PI / 2 - an, 0] }); }
  const N = 6, R = 1.72, spin = k.part([0, 0.8, 0], () => {
    k.cyl(0, 0.78, 0, 2.28, 0.12, PAL.wood, { seg: 24 });
    k.cyl(0, 0.88, 0, 0.72, 2.3, PAL.paper, { seg: 10, surf: 'paint' }); k.ring(0, 0.98, 0, 0.72, 0.09, 'trim', { seg: 12, tube: 5 }); k.ring(0, 2.1, 0, 0.72, 0.07, 'trim', { seg: 12, tube: 5 });
    for (let i = 0; i < 5; i++) { const an = (i / 5) * Math.PI * 2; k.decal(i % 2 ? 'stampMark' : 'eagle', Math.cos(an) * 0.725, 1.55, Math.sin(an) * 0.725, 0.5, 0.5, PAL.paper, { rot: [0, Math.PI / 2 - an, 0] }); }
    // striped canopy with a scalloped valance
    for (let i = 0; i < 16; i++) k.lathe(0, 3.02, 0, [[2.5, -0.28], [2.56, 0.04], [1.3, 0.62], [0.0, 1.32]], i % 2 ? PAL.paper : PAL.stampRed, { seg: 1, start: (i / 16) * Math.PI * 2, arc: Math.PI / 8 });
    k.lathe(0, 3.0, 0, [[0.1, 0], [2.52, 0]], PAL.officeBlueDark, { seg: 16, rot: [Math.PI, 0, 0] });
    k.ring(0, 3.05, 0, 2.55, 0.07, 'trim', { seg: 24, tube: 5 });
    for (let i = 0; i < N; i++) { const an = (i / N) * Math.PI * 2; k.cyl(Math.cos(an) * R, 0.88, Math.sin(an) * R, 0.045, 2.16, PAL.brass, { seg: 5, bevel: 0 }); k.sheet(Math.cos(an) * R, 0.9, Math.sin(an) * R, 'form', { w: 0.66, d: 0.8, h: 0.03, rot: [0, -an + Math.PI / 2, 0] }); }
  });
  const cols = [PAL.terracotta, PAL.sage, PAL.officeBlue, PAL.brass, 0x8a5a86, 0x4a9a96];
  const st = cols.map((c, i) => { const an = (i / N) * Math.PI * 2; return k.part([Math.cos(an) * R, 0.96, Math.sin(an) * R], () => rubberStamp(k, Math.cos(an) * R, 0.94, Math.sin(an) * R, 1.2, c, PAL.wood, 9), spin); });
  const bulbs = [0, 1].map((h) => k.part([0, 3.05, 0], () => { for (let i = h; i < 16; i += 2) { const an = ((i + 0.5) / 16) * Math.PI * 2; k.ball(Math.cos(an) * 2.62, 3.05, Math.sin(an) * 2.62, 0.085, PAL.gold, { seg: 5, surf: 'glow' }); } }, spin));
  k.cyl(0, 4.3, 0, 0.12, 0.16, PAL.brass, { seg: 8 }); k.ball(0, 4.52, 0, 0.16, 'trim', { seg: 9 }); k.cyl(0, 4.6, 0, 0.03, 0.9, PAL.brass, { seg: 5 });
  const flag = k.part([0, 5.3, 0], () => k.plate(0.42, 5.28, 0, [[-0.4, -0.2], [0.4, -0.2], [0.24, 0], [0.4, 0.2], [-0.4, 0.2]], 0.04, PAL.officeBlue, { bevel: 0, surf: 'fabric' }));
  k.lvl(3, 5, () => { for (const s of [-1, 1]) { k.cyl(s * 2.55, 0.14, 2.55, 0.1, 1.5, PAL.brass, { seg: 8 }); k.ball(s * 2.55, 1.75, 2.55, 0.18, PAL.gold, { seg: 8, surf: 'glow' }); } });
  k.lvl(5, 5, () => { for (let i = 0; i < 5; i++) { const an = (i / 5) * Math.PI * 2; k.box(Math.cos(an) * 0.24, 4.28, Math.sin(an) * 0.24, 0.13, 0.4, 0.09, PAL.gold, { rot: [0, Math.PI / 2 - an, 0], r: 0 }); } });
  k.lamp(-1.7, 0.14, 2.62); k.plaque(1.55, 0.32, 2.72); k.box(1.55, 0.14, 2.6, 0.8, 0.34, 0.2, PAL.concrete);
  k.pickHeight = 4.6;
  return (a) => {
    spin.ry = a.t * 0.75;
    for (let i = 0; i < N; i++) { const f = (a.t * 0.8 + i / N * 2) % 1, h = slam(f, 0.6), s = st[i]!; s.y = 0.04 + h * 0.82 * (0.25 + 0.75 * a.run); s.sy = 1 - bump(0.66, 0.69, 0.71, 0.82, f) * 0.16 * a.run; }
    const b = Math.floor(a.time * 3) % 2; bulbs[0]!.sy = b ? 1.5 : 0.8; bulbs[1]!.sy = b ? 0.8 : 1.5;
    flag.ry = Math.sin(a.time * 1.4) * 0.5 + 0.3; flag.sx = 0.94 + Math.sin(a.time * 7) * 0.06;
    if (a.run > 0.5 && a.chance(2.2)) a.emit('paper', 0, 1.2, 1.9, 1, 0, 0, 1);
    if (a.level >= 4 && a.pulse > 0.95 && a.chance(8)) a.emit('star', 0, 3.2, 2.4, 2);
  };
};
export const stampModels: Partial<Record<MachineId, ModelFn>> = { stampDesk, stampBot, stampHammer, stampCarousel };
