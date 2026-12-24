/** Flower beds laid out as official forms: a page of pale gravel, lines of flowers for text, box hedges for boxes. */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import { GeoBuilder, bevelBox, rng, xf } from './kit';
import { GREENS, flower, leafBox } from './landPlants';

const INK = [0x35609a, 0xc9603f, 0x8a5a96, 0xd98a94], RED = 0xc8372d;
/** Adds a 13 x 17 m page. leaf: foliage builder, stone: concrete builder, m: placement. */
export function formBed(leaf: GeoBuilder, stone: GeoBuilder, m: THREE.Matrix4, s: number, variant: number): void {
  const r = rng(900 + variant), W = 13 * s, H = 17 * s, at = new THREE.Vector3();
  const loc = (x: number, y: number, z: number, ry = 0) => m.clone().multiply(xf(x * s, y, z * s, ry));
  stone.add(bevelBox(W + 0.7, 0.36, H + 0.7, 0.1), PAL.concrete, loc(0, 0.12, 0)); stone.add(bevelBox(W, 0.12, H, 0.04), 0xf6ecd4, loc(0, 0.28, 0));
  const dot = (x: number, z: number, hex: number, size = 0.17) => { at.set(x * s, 0.44, z * s).applyMatrix4(m); flower(leaf, at.x, at.y, at.z, size, hex, r); };
  const row = (x0: number, x1: number, z: number, hex: number, size = 0.17, gaps = true) => { let word = 3 + r() * 6; const bed = (a: number, b: number) => leaf.add(bevelBox((b - a) * s + 0.16, 0.2, 0.42, 0.07), GREENS.hedge.mid, loc((a + b) / 2, 0.4, z)); let a = x0;
    for (let x = x0; x <= x1; x += 0.3) { if (gaps && --word < 0) { if (x - 0.3 > a) bed(a, x - 0.3); word = 3 + r() * 7; x += 0.35; a = x; if (x > x1) return; } dot(x + (r() - 0.5) * 0.08, z + (r() - 0.5) * 0.14, hex, size); dot(x + 0.15, z + (r() - 0.5) * 0.3, r() < 0.8 ? hex : 0xfbf5e4, size * 0.8); } bed(a, x1); };
  const box = (x: number, z: number, w: number, d: number, tick: boolean) => {
    for (const [bx, bz, bw, bd] of [[0, d / 2, w, 0.3], [0, -d / 2, w, 0.3], [w / 2, 0, 0.3, d], [-w / 2, 0, 0.3, d]] as const) leafBox(leaf, bw * s + 0.1, 0.42, bd * s + 0.1, loc(x + bx, 0.5, z + bz), Math.ceil((bw + bd) * 9), 0.2, GREENS.clipped, 0.15, r);
    if (tick) for (let i = 0; i <= 14; i++) { const u = i / 14, tx = -0.55 + u * 1.5, tz = u < 0.35 ? -0.1 + u * 1.7 : 0.5 - (u - 0.35) * 2.6; dot(x + tx * w * 0.6, z + tz * d * 0.6, RED, 0.2); dot(x + tx * w * 0.6 + 0.12, z + tz * d * 0.6 + 0.12, RED, 0.17); } };
  // border hedge, open at the bottom centre like a dotted line "please fold here"
  for (const x of [-6.1, 6.1]) leafBox(leaf, 0.42, 0.5, H - 0.6, loc(x, 0.5, 0), 150, 0.22, GREENS.clipped, 0.1, r);
  for (const z of [-8.1, 8.1]) for (const x of [-3.7, 3.7]) leafBox(leaf, 4.6 * s, 0.5, 0.42, loc(x, 0.5, z), 46, 0.22, GREENS.clipped, 0.1, r);
  const ink = INK[variant % INK.length]!, ink2 = INK[(variant + 1) % INK.length]!;
  // letterhead
  for (const dz of [0, 0.42]) row(-5, 1.2, -6.8 + dz, ink, 0.2, false);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28; dot(4 + Math.cos(a) * 1.25, -6.1 + Math.sin(a) * 1.25, RED, 0.2); if (i % 2) dot(4 + Math.cos(a) * 0.62, -6.1 + Math.sin(a) * 0.62, RED, 0.17); }
  row(-5, -1, -5.3, ink2);
  for (let i = 0; i < 4; i++) row(-5, 3.6 + (i % 2) * 1.4, -3.6 + i * 1.05, i === 0 ? ink2 : ink);
  for (let i = 0; i < 3; i++) { box(-4.4, 1.2 + i * 1.65, 1.0, 1.0, i === variant % 3); row(-3.2, 2.2 + ((i * 7 + variant) % 3) * 1.2, 1.2 + i * 1.65, ink); }
  // signature on its line
  for (let i = 0; i < 40; i++) { const u = i / 39; dot(-4.6 + u * 5, 6.3 + Math.sin(u * 15 + variant) * 0.62 * (1 - u * 0.6), 0x2f5488, 0.17); }
  row(-5, 1.4, 7.25, 0x6b4126, 0.11, false); box(3.7, 6.2, 2.9, 1.9, false);
}
