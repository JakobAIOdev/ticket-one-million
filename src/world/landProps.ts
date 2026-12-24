/** Street furniture and monuments, added to shared builders. Fronts look to +Z. */
import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { GeoBuilder, bevelBox, groundShade, rng, xf, type ColorFn } from './kit';
import { GREENS, blob, flower, leafBox } from './landPlants';

export interface Sinks { stone: GeoBuilder; metal: GeoBuilder; glow: GeoBuilder; leaf: GeoBuilder }
type Col = number | THREE.Color | ColorFn;
/** Small local-frame helper: everything is relative to one placement. */
export function pen(s: Sinks, m: THREE.Matrix4) {
  const put = (b: GeoBuilder, g: THREE.BufferGeometry, c: Col, l: THREE.Matrix4) => { b.add(g, c, m.clone().multiply(l)); };
  return {
    s, m,
    box: (w: number, h: number, d: number, c: Col, x = 0, y = 0, z = 0, ry = 0, bevel = 0.05, b = s.stone) => put(b, bevelBox(w, h, d, bevel), c, xf(x, y, z, ry)),
    cyl: (rt: number, rb: number, h: number, c: Col, x = 0, y = 0, z = 0, seg = 12, b = s.stone) => put(b, new THREE.CylinderGeometry(rt, rb, h, seg), c, xf(x, y, z)),
    ball: (rad: number, c: Col, x = 0, y = 0, z = 0, sy = 1, b = s.stone, seg = 12) => put(b, new THREE.SphereGeometry(rad, seg, Math.ceil(seg * 0.7)), c, xf(x, y, z, 0, 0, 0, 1, sy, 1)),
    lathe: (pts: [number, number][], c: Col, seg = 20, b = s.stone, x = 0, y = 0, z = 0) => put(b, new THREE.LatheGeometry(pts.map(([u, v]) => new THREE.Vector2(u, v)), seg), c, xf(x, y, z)),
    tube: (pts: [number, number, number][], rad: number, c: Col, n: number, seg = 6, b = s.metal, closed = false) => put(b, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), n, rad, seg, closed), c, xf()),
    geo: (g: THREE.BufferGeometry, c: Col, l: THREE.Matrix4, b = s.stone) => put(b, g, c, l),
  };
}
export type Pen = ReturnType<typeof pen>;
const up = (hex: number, h: number, k = 0.3) => groundShade(hex, 0, h, k), C = PAL.concrete, BLUE = 0x2f5f97;

export function bench(p: Pen): void {
  for (const x of [-0.95, 0.95]) p.box(0.26, 0.46, 0.62, up(C, 0.4), x, 0.23, 0, 0, 0.06);
  for (const z of [-0.2, 0.02, 0.24]) p.box(2.4, 0.09, 0.19, 0xa9704a, 0, 0.5, z, 0, 0.03);
  for (const y of [0.78, 1.0]) p.box(2.4, 0.17, 0.08, 0xa9704a, 0, y, -0.34 - (y - 0.78) * 0.2, 0, 0.03);
  for (const x of [-0.8, 0.8]) p.box(0.08, 0.7, 0.07, BLUE, x, 0.75, -0.39, 0, 0.02, p.s.metal);
}
export function lamp(p: Pen): void {
  p.cyl(0.3, 0.36, 0.32, up(C, 0.4), 0, 0.16, 0, 8); p.cyl(0.13, 0.22, 0.4, BLUE, 0, 0.5, 0, 8, p.s.metal); p.cyl(0.065, 0.09, 3.3, BLUE, 0, 2.3, 0, 8, p.s.metal);
  p.cyl(0.13, 0.13, 0.09, PAL.brass, 0, 0.74, 0, 8, p.s.metal); p.cyl(0.11, 0.11, 0.07, PAL.brass, 0, 3.55, 0, 8, p.s.metal);
  p.box(1.5, 0.08, 0.08, BLUE, 0, 3.95, 0, 0, 0.03, p.s.metal);
  for (const x of [-0.72, 0.72]) { p.cyl(0.15, 0.09, 0.12, PAL.brass, x, 4.04, 0, 8, p.s.metal); p.ball(0.27, 0xffe2a8, x, 4.32, 0, 1, p.s.glow, 10); p.cyl(0.03, 0.13, 0.12, PAL.brass, x, 4.63, 0, 8, p.s.metal); }
  p.cyl(0.02, 0.07, 0.34, PAL.brass, 0, 4.12, 0, 6, p.s.metal);
}
export function bin(p: Pen, seed: number): void {
  const r = rng(seed); p.lathe([[0.001, 0.02], [0.27, 0.02], [0.35, 0.78], [0.39, 0.8], [0.39, 0.88], [0.31, 0.88], [0.28, 0.5]], up(PAL.terracotta, 0.7), 10);
  for (let i = 0; i < 6; i++) p.geo(new THREE.IcosahedronGeometry(0.13, 0), tint(PAL.paper, -r() * 0.12), xf((r() - 0.5) * 0.36, 0.86 + r() * 0.1, (r() - 0.5) * 0.36, r() * 3, r() * 3));
  p.geo(new THREE.IcosahedronGeometry(0.12, 0), PAL.paper, xf(0.55, 0.1, 0.2, 1, 1));
}
export function bollard(p: Pen): void { // a little rubber stamp
  p.box(0.44, 0.16, 0.44, up(PAL.terracotta, 0.3), 0, 0.08, 0, 0, 0.05); p.lathe([[0.17, 0.16], [0.09, 0.32], [0.09, 0.5], [0.17, 0.6], [0.19, 0.74], [0.12, 0.88], [0.001, 0.92]], BLUE, 10, p.s.metal);
}
export function planter(p: Pen, seed: number): void {
  const r = rng(seed), o = new THREE.Vector3(); p.box(1.9, 0.66, 1.1, up(seed % 2 ? PAL.terracotta : C, 0.6, 0.35), 0, 0.33, 0, 0, 0.1); p.box(2.04, 0.12, 1.24, C, 0, 0.66, 0, 0, 0.04);
  for (const [x, s] of [[-0.45, 0.5], [0.42, 0.58], [0, 0.46]] as const) { o.set(x, 0.92, (r() - 0.5) * 0.2).applyMatrix4(p.m); blob(p.s.leaf, o.x, o.y, o.z, s, s * 0.8, s * 0.85, 40, 0.3, GREENS.pollard, 0.5, 1.6, r); }
  const hex = [0xd98a94, 0xf2c14b, 0xfbf5e4, 0xc9603f][seed % 4]!; for (let i = 0; i < 22; i++) { const a = r() * 6.28, q = 0.3 + r() * 0.3; o.set(Math.cos(a) * q * 1.7, 1.08 + (0.6 - q) * 0.9, Math.sin(a) * q).applyMatrix4(p.m); flower(p.s.leaf, o.x, o.y, o.z, 0.1, hex, r); }
}
export function bikes(p: Pen, seed: number): void {
  const r = rng(seed); p.box(4.2, 0.1, 0.3, up(C, 0.2), 0, 0.05, -0.45);
  for (let i = 0; i < 5; i++) { const x = -1.7 + i * 0.85; p.tube([[x - 0.0, 0, -0.45], [x, 0.7, -0.45], [x + 0.1, 0.85, -0.45], [x + 0.2, 0.7, -0.45], [x + 0.2, 0, -0.45]], 0.03, PAL.metal, 10, 5);
    if (i === 3) continue; const q = pen(p.s, p.m.clone().multiply(xf(x + 0.42, 0, 0.1, (r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.16))), col = [PAL.stampRed, 0x4a9a96, PAL.brass, 0x8a5a86, PAL.officeBlue][i]!;
    for (const z of [-0.52, 0.52]) q.geo(new THREE.TorusGeometry(0.33, 0.045, 5, 14), 0x3d3a3a, xf(0, 0.37, z, Math.PI / 2)); for (const z of [-0.52, 0.52]) q.cyl(0.05, 0.05, 0.12, PAL.brass, 0, 0.37, z, 6, p.s.metal);
    q.tube([[0, 0.37, 0.52], [0, 0.62, 0.38], [0, 0.55, 0], [0, 0.36, -0.05], [0, 0.5, -0.2], [0, 0.8, -0.32], [0, 0.98, -0.36]], 0.04, col, 12, 6, p.s.metal); q.tube([[0, 0.37, -0.52], [0, 0.7, -0.4], [0, 1.02, -0.34]], 0.035, col, 4, 6, p.s.metal); q.tube([[0, 0.37, 0.52], [0, 0.5, 0.1], [0, 0.36, -0.05]], 0.03, col, 4, 5, p.s.metal);
    q.box(0.5, 0.05, 0.05, 0x3d3a3a, 0, 1.03, -0.33, 0, 0.02); q.box(0.16, 0.08, 0.32, 0x6b4126, 0, 0.8, 0.3, 0, 0.03); q.cyl(0.03, 0.03, 0.25, PAL.metal, 0, 0.7, 0.32, 6, p.s.metal); if (i % 2) q.box(0.34, 0.24, 0.26, 0xb98a55, 0, 0.86, -0.56, 0, 0.04); }
}
/** Flag mast with a hanging banner (the cloth is foliage material: it sways). */
export function flag(p: Pen, variant: number): void {
  const col = [BLUE, PAL.terracotta, 0x8fa876][variant % 3]!; p.box(0.9, 0.5, 0.9, up(C, 0.5), 0, 0.25, 0, 0, 0.1); p.cyl(0.07, 0.12, 9.4, 0xe9dcc0, 0, 5.1, 0, 8, p.s.metal); p.ball(0.2, PAL.brass, 0, 9.95, 0, 1, p.s.metal, 8); p.box(1.8, 0.08, 0.08, PAL.brass, 0, 9.2, 0.12, 0, 0.03, p.s.metal);
  const w = 1.6, h = 5.2, g = new THREE.PlaneGeometry(w, h, 4, 10), P = g.getAttribute('position'); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, 0.07 * Math.sin(x * 5) * (0.4 + (h / 2 - y) / h)); if (y < -h / 2 + 0.01) P.setY(i, y - 0.5 * (1 - Math.abs(x) / (w / 2)) + 0.25); } g.computeVertexNormals();
  const paint: ColorFn = (() => { const o = new THREE.Color(), inv = p.m.clone().invert(), v = new THREE.Vector3(); return (q) => { v.copy(q).applyMatrix4(inv); return o.set(v.y > 8.45 || v.y < 4.7 ? 0xf3e6c6 : col); }; })();
  p.geo(g, paint, xf(0, 6.55, 0.14), p.s.leaf); p.geo(g, paint, xf(0, 6.55, 0.10, Math.PI, 0, 0, 1), p.s.leaf);
  for (const [z, ry] of [[0.24, 0], [0.0, Math.PI]] as const) { const q = pen(p.s, p.m.clone().multiply(xf(0, 6.6, z, ry))); q.geo(new THREE.CircleGeometry(0.5, 20), 0xf3e6c6, xf(0, 0, 0), p.s.leaf); q.geo(new THREE.CircleGeometry(0.17, 12), col, xf(0, 0.17, 0.012), p.s.leaf); q.geo(new THREE.PlaneGeometry(0.17, 0.3), col, xf(0, -0.03, 0.012), p.s.leaf); q.geo(new THREE.PlaneGeometry(0.62, 0.15), col, xf(0, -0.22, 0.012), p.s.leaf); }
}
/** Kiosk with a striped awning; `id` decides colour and the giant thing on the roof. The front fascia belongs to signs.ts. */
export function kiosk(p: Pen, id: string): void {
  const col = { forms: BLUE, ink: PAL.terracotta, tickets: 0x6f9a86, lost: 0xb58a3c }[id] ?? BLUE;
  p.box(4.4, 0.24, 3.6, up(C, 0.2), 0, 0.12, 0, 0, 0.07); p.box(3.8, 1.0, 2.8, up(col, 1.1), 0, 0.72, 0, 0, 0.08); p.box(3.8, 1.5, 0.2, tint(col, 0.1), 0, 1.95, -1.3); for (const x of [-1.78, 1.78]) { p.box(0.24, 1.5, 2.8, tint(col, 0.1), x, 1.95, 0); }
  p.box(3.3, 1.3, 0.1, 0x4a3a34, 0, 1.95, -1.1, 0, 0.02); p.box(4.1, 0.12, 0.7, 0xa9704a, 0, 1.26, 1.35, 0, 0.04); p.box(4.3, 0.34, 3.3, C, 0, 2.86, 0, 0, 0.1); p.box(3.6, 0.6, 0.16, 0xf3e6c6, 0, 3.32, 1.35, 0, 0.05);
  for (let i = 0; i < 8; i++) { const c = i % 2 ? 0xf6ecd4 : col; p.geo(bevelBox(0.54, 0.07, 1.35, 0.03), c, xf(-1.89 + i * 0.54, 2.5, 2.05, 0, 0.38)); p.box(0.54, 0.22, 0.06, c, -1.89 + i * 0.54, 2.15, 2.66, 0, 0.03); }
  const r = rng(id.length * 31 + col); for (let i = 0; i < 5; i++) for (let j = 0, n = 2 + Math.floor(r() * 7); j < n; j++) p.box(0.42, 0.035, 0.32, tint(PAL.paper, -r() * 0.1), -1.3 + i * 0.62, 1.34 + j * 0.037, 1.3, (r() - 0.5) * 0.3, 0.01);
  for (let i = 0; i < 9; i++) p.box(0.28, 0.4 + r() * 0.2, 0.2, [PAL.sage, PAL.terracotta, PAL.brass, 0x8a5a86, 0xf3e6c6][i % 5]!, -1.4 + i * 0.35, 1.55, -0.95, 0, 0.03);
  p.box(0.12, 0.14, 0.12, PAL.brass, 1.5, 1.38, 1.35, 0, 0.03, p.s.metal); p.ball(0.12, PAL.brass, 1.5, 1.46, 1.35, 0.7, p.s.metal, 8);
  if (id === 'forms') { for (let i = 0; i < 9; i++) p.box(1.9, 0.11, 1.35, tint(PAL.paper, -r() * 0.14), (r() - 0.5) * 0.2, 3.1 + i * 0.12, -0.2, (r() - 0.5) * 0.35, 0.03); }
  else if (id === 'ink') { p.lathe([[0.001, 0], [0.75, 0], [0.86, 0.15], [0.86, 0.95], [0.5, 1.15], [0.42, 1.2], [0.42, 1.45], [0.5, 1.5], [0.5, 1.62], [0.001, 1.62]], 0x2f4a78, 16, p.s.metal, 0, 3.02, -0.3); p.box(1.0, 0.5, 0.06, 0xf6ecd4, 0, 3.55, 0.56, 0, 0.03); }
  else if (id === 'tickets') { p.geo(new THREE.TorusGeometry(0.72, 0.3, 10, 20), 0xd98a8a, xf(0, 4.0, -0.3, 0.4)); p.box(0.5, 1.1, 0.05, 0xf0b9b0, 0.55, 3.45, 0.1, 0.4, 0.02); }
  else { p.lathe([[0.001, 1.5], [0.08, 1.46], [0.5, 1.2], [1.0, 0.75], [1.15, 0.5], [0.9, 0.62], [0.001, 0.9]], PAL.stampRed, 14, p.s.stone, 0, 3.4, -0.3); p.cyl(0.05, 0.05, 1.5, PAL.woodDark, 0, 3.6, -0.3, 6); p.tube([[0, 3.05, -0.3], [0.06, 2.95, -0.3], [0.2, 2.96, -0.3], [0.24, 3.1, -0.3]], 0.05, PAL.woodDark, 6, 5); }
}
export function statue(p: Pen): void {
  const s1 = 0xcdbb98; p.box(5.6, 0.3, 5.6, up(C, 0.3), 0, 0.15, 0, 0, 0.08); p.box(4.4, 0.3, 4.4, up(C, 0.6), 0, 0.45, 0, 0, 0.08); p.box(2.9, 2.0, 2.9, up(0xdccba6, 2.4), 0, 1.6, 0, 0, 0.12); p.box(3.3, 0.3, 3.3, C, 0, 2.7, 0, 0, 0.1); p.box(3.1, 0.14, 3.1, PAL.terracotta, 0, 0.72, 0, 0, 0.05);
  // the applicant: a patient capsule with a hat, a briefcase and a ticket held up high
  p.lathe([[0.001, 0], [0.72, 0], [0.8, 0.2], [0.82, 1.6], [0.78, 2.5], [0.6, 3.05], [0.3, 3.3], [0.001, 3.36]], s1, 18, p.s.stone, 0, 2.86, 0); p.lathe([[0.001, 0.72], [0.5, 0.66], [0.56, 0.12], [0.98, 0.1], [0.98, 0], [0.001, 0]], tint(s1, -0.12), 18, p.s.stone, 0, 5.85, 0);
  for (const x of [-0.27, 0.27]) p.ball(0.17, tint(s1, 0.35), x, 5.3, 0.62, 1, p.s.stone, 10); p.ball(0.13, tint(s1, -0.05), 0, 5.05, 0.76, 1, p.s.stone, 8); p.box(0.4, 0.05, 0.08, tint(s1, -0.35), 0.03, 4.82, 0.75, 0, 0.02);
  p.box(0.2, 1.1, 0.08, tint(s1, -0.15), 0, 4.1, 0.82, 0, 0.03); p.ball(0.26, s1, 1.25, 5.9, 0.35); p.box(0.75, 1.05, 0.08, PAL.brass, 1.32, 6.6, 0.38, -0.15, 0.03, p.s.metal); p.ball(0.26, s1, -1.1, 3.9, 0.25); p.box(0.34, 0.75, 1.1, tint(s1, -0.18), -1.12, 3.3, 0.25, 0, 0.08);
  // resident pigeon
  const q = pen(p.s, p.m.clone().multiply(xf(0.1, 6.62, 0, 0.7, 0, 0, 2.2))); pigeonParts(q.box, (r, c, x, y, z, sy) => q.ball(r, c, x, y, z, sy, p.s.stone, 8));
}
export function pigeonParts(box: (w: number, h: number, d: number, c: Col, x: number, y: number, z: number, ry?: number, bevel?: number) => void, ball: (r: number, c: Col, x: number, y: number, z: number, sy: number) => void): void {
  ball(0.12, 0x8d95a6, 0, 0.13, 0, 0.85); box(0.1, 0.05, 0.2, 0x6f7789, 0, 0.15, -0.14, 0, 0.02); ball(0.07, 0x5f7d8c, 0, 0.27, 0.09, 1); box(0.03, 0.03, 0.06, 0xe0a24a, 0, 0.26, 0.17, 0, 0.01);
  for (const x of [-0.055, 0.055]) box(0.02, 0.03, 0.02, 0xfbf5e4, x, 0.29, 0.12, 0, 0.005);
}
export function bandstand(p: Pen): void {
  for (const [r, h, y, c] of [[6, 0.35, 0.17, up(C, 0.35)], [5.6, 0.35, 0.5, C], [5.5, 0.16, 0.74, PAL.terracotta]] as const) { const g = new THREE.CylinderGeometry(r, r + 0.05, h, 8).toNonIndexed(); g.computeVertexNormals(); p.geo(g, c, xf(0, y, 0, Math.PI / 8)); }
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, x = Math.sin(a) * 5, z = Math.cos(a) * 5; p.cyl(0.19, 0.24, 3.6, 0xf0e4c8, x, 2.6, z, 10); p.cyl(0.32, 0.22, 0.3, PAL.brass, x, 4.3, z, 10, p.s.metal); p.cyl(0.28, 0.32, 0.24, PAL.brass, x, 0.9, z, 10, p.s.metal);
    const b = (i / 8) * Math.PI * 2; if (i !== 0) { const q = pen(p.s, p.m.clone().multiply(xf(Math.sin(b) * 4.62, 0, Math.cos(b) * 4.62, b))); q.box(3.5, 0.1, 0.12, BLUE, 0, 1.75, 0, 0, 0.03, p.s.metal); for (let k = -4; k <= 4; k++) q.box(0.05, 0.85, 0.05, BLUE, k * 0.38, 1.28, 0, 0, 0.01, p.s.metal); } }
  const ring = new THREE.CylinderGeometry(5.7, 5.5, 0.5, 8, 1).toNonIndexed(); ring.computeVertexNormals(); p.geo(ring, C, xf(0, 4.65, 0, Math.PI / 8));
  const dome = new THREE.LatheGeometry([[6.1, 0], [6.1, 0.18], [5.2, 0.75], [3.6, 1.75], [1.9, 2.35], [0.9, 2.55], [0.8, 3.1], [0.95, 3.15], [0.5, 3.6], [0.001, 3.75]].map(([u, v]) => new THREE.Vector2(u, v)), 8, Math.PI / 8).toNonIndexed(); dome.computeVertexNormals(); p.geo(dome, up(PAL.terracotta, 6, 0.1), xf(0, 4.88, 0)); p.geo(new THREE.CircleGeometry(5.6, 8, Math.PI / 8), 0xb9a27a, xf(0, 4.42, 0, 0, Math.PI / 2));
  p.ball(0.3, PAL.brass, 0, 8.85, 0, 1, p.s.metal); p.cyl(0.02, 0.08, 1.2, PAL.brass, 0, 9.5, 0, 6, p.s.metal);
  for (let i = 0; i < 6; i++) { const a = -1.4 + i * 0.56; const q = pen(p.s, p.m.clone().multiply(xf(Math.sin(a) * 2.6, 0.82, -Math.cos(a) * 2.6 + 0.6, -a))); q.box(0.5, 0.5, 0.5, PAL.officeBlue, 0, 0.25, 0, 0, 0.06); q.box(0.5, 0.6, 0.1, PAL.officeBlue, 0, 0.75, -0.22, 0, 0.04); q.cyl(0.02, 0.02, 1.1, PAL.metal, 0, 0.55, 0.7, 5, p.s.metal); q.geo(bevelBox(0.5, 0.36, 0.03, 0.01), PAL.paper, xf(0, 1.15, 0.68, 0, -0.5)); }
}
/** Monument to the pending file: 13 m of concrete paper with a brass clip. */
export function stack(p: Pen): void {
  const r = rng(5); p.box(9.5, 0.5, 9.5, up(C, 0.5), 0, 0.25, 0, 0, 0.12); p.box(8, 0.5, 8, C, 0, 0.75, 0, 0, 0.12); let y = 1; const col = [0xf0e4c8, 0xe6d5b0, 0xf6ecd4, 0xd9a583, 0xf0e4c8, 0xa9b795];
  for (let i = 0; i < 20; i++) { const h = 0.34 + r() * 0.5, c = col[Math.floor(r() * col.length)]!; p.box(4.6 + r() * 0.5, h, 6 + r() * 0.5, c, (r() - 0.5) * 0.7 + Math.sin(i * 0.35) * 0.5, y + h / 2, (r() - 0.5) * 0.6, (r() - 0.5) * 0.24, 0.07); y += h + 0.02; }
  const q = pen(p.s, p.m.clone().multiply(xf(0.4, y - 2.2, 3.5, 0, -0.05))); q.tube([[-0.75, -1.6, 0], [-0.75, 1.4, 0], [0, 2.2, 0], [0.75, 1.4, 0], [0.75, -2.0, 0], [0.1, -2.6, 0], [-0.45, -2.0, 0], [-0.45, 0.9, 0], [0, 1.4, 0], [0.45, 0.9, 0], [0.45, -1.2, 0]], 0.12, PAL.brass, 60, 7);
}
/** A rubber stamp the size of a house. */
export function bigStamp(p: Pen): void {
  p.box(9.8, 0.5, 9.8, up(C, 0.5), 0, 0.25, 0, 0, 0.12); p.box(8.6, 0.6, 8.6, up(PAL.stampRed, 1.2, 0.35), 0, 0.8, 0, 0, 0.1); p.box(8, 2.2, 8, up(0xf0e4c8, 3.4, 0.25), 0, 2.2, 0, 0, 0.3); p.box(8.2, 0.3, 8.2, PAL.brass, 0, 1.4, 0, 0, 0.08, p.s.metal);
  p.lathe([[3.4, 0], [3.2, 0.3], [1.7, 0.9], [1.15, 2], [1.05, 3.6], [1.3, 4.6], [2.1, 5.5], [2.45, 6.8], [2.1, 8.1], [1.2, 8.9], [0.001, 9.15]], up(BLUE, 5, 0.2), 28, p.s.stone, 0, 3.3, 0); p.lathe([[1.2, 0], [1.45, 0.1], [1.45, 0.4], [1.2, 0.5]], PAL.brass, 24, p.s.metal, 0, 6.9, 0);
}
/** Low hedge pieces used around squares. */
export function lowHedge(p: Pen, l: number, seed: number): void { leafBox(p.s.leaf, l, 0.8, 0.8, p.m.clone().multiply(xf(0, 0.4, 0)), Math.round(l * 26), 0.26, GREENS.clipped, 0.1, rng(seed)); }
