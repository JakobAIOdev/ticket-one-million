/** One-off set pieces: gate, front door, number board, crown with Counter 1, filing towers, pneumatic tubes. */
import * as THREE from 'three';
import { OFFICE } from '@/shared/types';
import { SPIRAL } from '@/shared/queuePath';
import { groundShade, rng, xf, type Collider } from '../kit';
import { PAL } from '@/shared/render';
import { C, type Layers, archFill, archFrame, archLine, frameAt, mix, polys, slab, wallShade } from './build';
import type { Spots } from './facade';
import { DRUM, GATE, TAU } from './maths';
import { R, fileRect, type Signs } from './signs';

/** Counter 1 for other modules: where the visitor stands, where the clerk sits, centre of the desk top. */
export const COUNTER_1 = { visitor: { x: 0, y: SPIRAL.y1, z: OFFICE.z + SPIRAL.r1 }, clerk: { x: 0, y: SPIRAL.y1, z: OFFICE.z + 8.2 }, desk: { x: 0, y: SPIRAL.y1 + 1.08, z: OFFICE.z + 10.35 } } as const;
export const BOARD = { w: 32, h: 12.4, y: 29.9, z: OFFICE.z + 52.1, tilt: 0.1, faceW: 29.6, faceH: 7.9 } as const;
export const FILES = [{ phi: 1.13, r: 73, h: 46, rows: 7 }, { phi: -1.13, r: 73, h: 33.4, rows: 5 }] as const;
const cylAt = (rt: number, rb: number, h: number, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);

export function buildGate(L: Layers, signs: Signs): void {
  const G = L.low, sh = groundShade(PAL.concrete, 0, 4, 0.35);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const e = (2 - i) * GATE.tread; G.box((GATE.hw + e) * 2, GATE.step, (GATE.hd + e) * 2, i === 2 ? C.wallHi : C.wall, s * GATE.x, GATE.step * (i + 0.5), GATE.z, 0, 0.05); }
    for (const cx of GATE.columns) {
      const x = s * cx; G.box(2.3, 0.55, 2.3, C.wallHi, x, 1.15, GATE.z, 0, 0.12); G.cyl(0.82, 0.95, 7.4, sh, x, 5.1, GATE.z, 14); G.cyl(1.0, 1.0, 0.35, C.terra, x, 1.6, GATE.z, 14); G.cyl(1.25, 0.82, 0.8, C.wallHi, x, 9.1, GATE.z, 14); G.box(2.7, 0.45, 2.7, C.wall, x, 9.7, GATE.z, 0, 0.1);
      L.metal.add(new THREE.TorusGeometry(0.9, 0.1, 6, 14), C.brass, xf(x, 8.6, GATE.z, 0, Math.PI / 2));
    }
  }
  G.box(26, 2.6, 3.3, C.wallHi, 0, 11.2, GATE.z, 0, 0.16); G.box(27, 0.5, 4.3, C.wall, 0, 12.75, GATE.z, 0, 0.14); G.box(26.4, 0.35, 3.8, C.terra, 0, 13.15, GATE.z, 0, 0.1);
  for (let i = -8; i <= 8; i++) L.detail.box(0.7, 0.4, 0.5, C.terraLo, i * 1.55, 12.35, GATE.z + 1.75, 0, 0.05);
  G.box(9, 2.2, 2.6, C.wallHi, 0, 14.3, GATE.z, 0, 0.2); G.box(6, 1.3, 2.4, C.wallHi, 0, 15.9, GATE.z, 0, 0.2);
  G.add(cylAt(2.35, 2.35, 0.7, 28), C.wallHi, xf(0, 15.4, GATE.z + 1.3, 0, Math.PI / 2)); L.metal.add(new THREE.TorusGeometry(2.2, 0.2, 8, 32), C.brass, xf(0, 15.4, GATE.z + 1.66));
  signs.disc(xf(0, 15.4, GATE.z + 1.68, 0, 0, 0, 4.3, 4.3, 1), R.crest); signs.add(xf(0, 11.15, GATE.z + 1.67, 0, 0, 0, 24, 1.72, 1), R.motto);
  for (const x of [-11.6, 11.6]) { G.cyl(0.5, 0.9, 1.1, C.terra, x, 13.9, GATE.z, 10); L.detail.add(new THREE.IcosahedronGeometry(1.25, 1), C.sageLo, xf(x, 15.3, GATE.z)); L.detail.add(new THREE.IcosahedronGeometry(0.8, 1), C.sage, xf(x, 16.6, GATE.z)); }
  // the front door nobody uses
  const f = frameAt(TAU), y = 1.38; // the sill is as high as the plinth; nobody has complained, nobody has got in
  G.add(archFrame(8, 11, 1.4, 1.5, 14), wallShade(C.wallHi, 0, 40), f.put(0, y, 0)); G.add(archFrame(6.6, 10, 0.75, 1.0, 14), C.terra, f.put(0, y, 0)); L.detail.add(archFill(6.7, 10.05, 0.3, 14), C.blue, f.put(0, y, 0));
  for (const x of [-1.62, 1.62]) { for (const [h, py] of [[2.3, 1.9], [2.4, 4.6]] as const) L.detail.add(slab(2.4, h, 0.18), C.blueHi, f.put(x, py, 0.3)); L.metal.add(new THREE.TorusGeometry(0.34, 0.07, 6, 12), C.brassHi, f.put(x * 0.36, 4.35, 0.62)); }
  L.detail.add(slab(0.18, 6, 0.25), C.blueDark, f.put(0, y, 0.3)); L.detail.add(slab(6.6, 0.45, 0.4), C.brass, f.put(0, 7.4, 0.3)); L.glow.add(archFill(5.8, 2.75, 0.4, 12), mix(C.warm, C.deep, 0.35), f.put(0, 8.0, 0));
  for (let i = -2; i <= 2; i++) L.detail.add(slab(0.16, 2.9 - Math.abs(i) * 0.4, 0.2), C.blueDark, f.put(i * 1.05, 7.85, 0.35));
  signs.add(f.put(0, 5.4, 0.75, 0, 0, 0.06, 2.1, 2.1, 1), R.lift);
}

export function buildBoard(L: Layers, signs: Signs): THREE.Matrix4 {
  const { w, h } = BOARD, G = L.low, base = xf(0, BOARD.y, BOARD.z, 0, BOARD.tilt), at = (x: number, y: number, z: number, rx = 0) => base.clone().multiply(xf(x, y, z, 0, rx));
  G.add(new THREE.BoxGeometry(w, h, 1.4), C.blueDark, at(0, 0, 0)); L.detail.add(slab(w, h, 0.35, 0.3), C.blue, at(0, -h / 2, 0.7));
  for (const s of [-1, 1]) {
    G.add(slab(1.5, h + 1.6, 2.4, 0.25), C.wallHi, at(s * (w / 2 + 0.55), -h / 2 - 0.8, -1.1)); G.add(slab(2, 0.6, 2.9, 0.2), C.terra, at(s * (w / 2 + 0.55), h / 2 + 0.8, -1.25)); L.metal.add(new THREE.SphereGeometry(0.75, 12, 8), C.brassHi, at(s * (w / 2 + 0.55), h / 2 + 2, 0.1));
    G.add(new THREE.BoxGeometry(1.3, 1.3, 4.6), C.wall, at(s * 13.5, h / 2 - 2.5, -2.6)); G.add(new THREE.BoxGeometry(1.3, 1.3, 4.6), C.wall, at(s * 13.5, -h / 2 + 1.5, -2.6));
  }
  G.add(slab(w + 1.6, 0.55, 2.9, 0.2), C.wallHi, at(0, h / 2, -0.7)); G.add(slab(w + 0.4, 0.5, 2.1, 0.2), C.wallHi, at(0, -h / 2 - 0.5, -0.7));
  for (const [y, t] of [[BOARD.faceH / 2 + 0.05, 0.3], [-BOARD.faceH / 2 - 0.35, 0.3]] as const) L.metal.add(slab(BOARD.faceW + 0.8, t, 0.35, 0.05), C.brass, at(0, y, 0.95));
  for (const s of [-1, 1]) L.metal.add(slab(0.35, BOARD.faceH + 0.4, 0.35, 0.05), C.brass, at(s * (BOARD.faceW / 2 + 0.25), -BOARD.faceH / 2 - 0.2, 0.95));
  signs.add(at(0, h / 2 - 1.12, 1.1).multiply(xf(0, 0, 0, 0, 0, 0, 26, 1.8, 1)), R.ahead); signs.add(at(0, -h / 2 + 1.05, 1.1).multiply(xf(0, 0, 0, 0, 0, 0, 20, 1.07, 1)), R.thanks);
  for (let i = -3; i <= 3; i++) { L.metal.add(cylAt(0.07, 0.07, 2.4, 5), C.brass, at(i * 4.6, h / 2 + 0.9, 1.9, 1.0)); L.metal.add(cylAt(0.2, 0.55, 0.6, 8), C.brass, at(i * 4.6, h / 2 + 1.3, 2.9, 0.5)); L.glow.add(new THREE.SphereGeometry(0.3, 8, 6), C.warm, at(i * 4.6, h / 2 + 1.05, 3.0)); }
  return at(0, 0, 1.12);
}

export function buildCrown(L: Layers, signs: Signs, spots: Spots): void {
  const G = L.top, Y = SPIRAL.y1, cx = OFFICE.x, cz = OFFICE.z, gap = 0.34, half = DRUM * Math.sin(gap), fz = cz + DRUM * Math.cos(gap), sh = wallShade(C.wallHi, Y - 1, Y + 13);
  const ring = (r0: number, r1: number, y0: number, y1: number, c: THREE.Color | ReturnType<typeof wallShade>, open = false) => { const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 40, 1, open); G.add(g, c, xf(cx, (y0 + y1) / 2, cz)); };
  G.add(new THREE.CylinderGeometry(DRUM, DRUM, 26, 36, 6, true, gap, TAU - gap * 2), sh, xf(cx, Y - 1, cz)); // y 116 .. 142, open at the front
  G.add(polys([[[-half, -14, 0], [half, -14, 0], [half, 0, 0], [-half, 0, 0]]]), C.wall, xf(0, Y, fz));
  // front wall with the arched opening
  const aw = 5.8, ah = 8.6, A = archLine(aw, ah, 12), f: number[][][] = [[[aw / 2, 0, 0], [half, 0, 0], [half, 12, 0], [aw / 2, 12, 0]], [[-half, 0, 0], [-aw / 2, 0, 0], [-aw / 2, 12, 0], [-half, 12, 0]]];
  for (let i = 1; i + 2 < A.length; i++) f.push([[A[i]![0], A[i]![1], 0], [A[i]![0], 12, 0], [A[i + 1]![0], 12, 0], [A[i + 1]![0], A[i + 1]![1], 0]]);
  G.add(polys(f), sh, xf(0, Y, fz)); G.add(archFrame(aw, ah, 0.7, 0.75, 14), C.terra, xf(0, Y, fz - 0.15)); L.detail.add(archFrame(aw - 0.02, ah - 0.02, 0.3, 0.95, 14), C.brass, xf(0, Y, fz - 0.15));
  // the room: warm, small, tidy
  const warmLo = mix(C.wood, C.warm, 0.35), warm = mix(C.warm, C.paper, 0.2).multiplyScalar(0.55);
  L.glow.add(polys([0, 3, 6].map((y) => [[-4, y, -5.4], [4, y, -5.4], [4, y + 3, -5.4], [-4, y + 3, -5.4]])), (p) => mix(warm, C.warm, 0).multiplyScalar(0.3 + 1.2 * THREE.MathUtils.smoothstep(p.y, Y + 3, Y + 9)), xf(0, Y, fz));
  L.detail.add(polys([[[-3.4, 0, -5.4], [-3.4, 0, 0], [-3.4, 9, 0], [-3.4, 9, -5.4]].reverse(), [[3.4, 0, 0], [3.4, 0, -5.4], [3.4, 9, -5.4], [3.4, 9, 0]].reverse(), [[-2.9, 0, 0.5], [2.9, 0, 0.5], [4, 0, -5.4], [-4, 0, -5.4]]]), warmLo, xf(0, Y + 0.02, fz));
  for (let y = 0; y < 4; y++) { L.detail.box(5.6, 0.14, 0.7, C.wood, 0, Y + 2.2 + y * 1.35, fz - 5); const r = rng(9 + y); for (let i = 0; i < 9; i++) { const h = 0.5 + r() * 0.5; L.detail.box(0.42, h, 0.5, [C.terra, C.paper, C.sage, C.blue, C.brass][Math.floor(r() * 5)]!, -2.4 + i * 0.6, Y + 2.27 + y * 1.35 + h / 2, fz - 5, 0, 0.04); } }
  L.detail.box(5.7, 1.0, 0.9, C.wood, 0, Y + 0.5, fz - 0.3, 0, 0.08); L.detail.box(5.9, 0.14, 1.15, C.paper, 0, Y + 1.05, fz - 0.28, 0, 0.05); L.detail.box(5, 0.6, 0.1, C.terra, 0, Y + 0.5, fz + 0.17, 0, 0.03);
  for (const x of [-2.75, -1.45, 1.45, 2.75]) L.metal.add(cylAt(0.06, 0.06, 2.6, 6), C.brassHi, xf(x, Y + 2.4, fz - 0.4)); L.metal.box(5.7, 0.16, 0.16, C.brassHi, 0, Y + 3.7, fz - 0.4, 0, 0.03);
  signs.add(xf(0, Y + 4.25, fz - 0.3, 0, 0, 0, 4.9, 0.9, 1), R.counter); L.glow.add(new THREE.SphereGeometry(0.42, 12, 8), C.warm, xf(-1.9, Y + 6, fz - 1.5)); L.glow.add(new THREE.SphereGeometry(0.42, 12, 8), C.warm, xf(1.9, Y + 6, fz - 1.5));
  // ribs, cornice
  for (let i = 1; i < 16; i++) { const a = (i / 16) * TAU; if (Math.min(a, TAU - a) < 0.8) continue; G.add(slab(0.9, 10.4, 0.8), sh, xf(cx + Math.sin(a) * (DRUM - 0.05), Y + 1.2, cz + Math.cos(a) * (DRUM - 0.05), a)); if (i % 2) spots.windows.push({ m: xf(cx + Math.sin(a + 0.196) * (DRUM - 0.01), Y + 3, cz + Math.cos(a + 0.196) * (DRUM - 0.01), a + 0.196, 0, 0, 0.9, 1.9, 0.8), tile: 4 + (i % 4) }); }
  for (const a of [-0.62, 0.62]) spots.banners.push(xf(cx + Math.sin(a) * (DRUM + 0.35), Y + 10.9, cz + Math.cos(a) * (DRUM + 0.35), a, 0, 0, 2.6, 7, 1));
  ring(11.4, 12.7, Y + 11.4, Y + 12.4, C.wall); ring(12.7, 12.7, Y + 12.4, Y + 12.9, C.terra); ring(12.5, 12.2, Y + 12.9, Y + 13.4, C.wallHi);
  // lantern storey: light behind columns, blue tent roof
  L.glow.add(new THREE.CylinderGeometry(5.6, 5.6, 6, 24, 1, true), (p) => C.warm.clone().multiplyScalar(0.75 + 0.35 * THREE.MathUtils.smoothstep(p.y, Y + 13, Y + 19)), xf(cx, Y + 16.4, cz));
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; G.add(cylAt(0.5, 0.55, 6, 8), C.wallHi, xf(cx + Math.sin(a) * 6.9, Y + 16.4, cz + Math.cos(a) * 6.9)); }
  ring(7.8, 8.3, Y + 19.2, Y + 20, C.wallHi); ring(8.4, 8.4, Y + 20, Y + 20.4, C.terra);
  G.add(new THREE.LatheGeometry([[8.7, 0], [7.2, 1.3], [5, 2.4], [2.9, 4.2], [1.4, 6.8], [0.5, 9]].map(([x, y]) => new THREE.Vector2(x, y)), 24), C.blue, xf(cx, Y + 20.4, cz));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; L.metal.add(new THREE.SphereGeometry(0.4, 8, 6), C.brassHi, xf(cx + Math.sin(a) * 8.5, Y + 20.8, cz + Math.cos(a) * 8.5)); }
  L.metal.add(new THREE.SphereGeometry(1, 12, 10), C.brassHi, xf(cx, Y + 30, cz)); L.metal.add(cylAt(0.12, 0.16, 8, 6), C.brass, xf(cx, Y + 34, cz)); spots.flags.push(xf(cx, Y + 36, cz, 0, 0, 0, 6.4, 3.6, 1));
  // the "1"
  const d = xf(0, Y + 21, cz + 11.2, 0, 0.3), at = (x: number, y: number, z: number, rz = 0) => d.clone().multiply(xf(x, y, z, 0, 0, rz)), RR = 7.4;
  L.detail.add(new THREE.CylinderGeometry(RR, RR, 0.9, 40), C.blueDark, d.clone().multiply(xf(0, 0, 0, 0, Math.PI / 2))); L.metal.add(new THREE.TorusGeometry(RR, 0.42, 10, 44), C.brassHi, at(0, 0, 0.3)); L.glow.add(new THREE.TorusGeometry(RR - 0.95, 0.13, 6, 40), C.warm, at(0, 0, 0.5));
  const one = new THREE.Color(1, 0.66, 0.22).multiplyScalar(1.25);
  L.glow.add(new THREE.BoxGeometry(2.3, 8.4, 0.6), one, at(0.3, 0.1, 0.7)); L.glow.add(new THREE.BoxGeometry(5.6, 1.5, 0.6), one, at(0.3, -3.75, 0.7)); L.glow.add(new THREE.BoxGeometry(3.3, 1.75, 0.58), one, at(-1.4, 3.0, 0.7, 0.72));
  for (const s of [-1, 1]) G.add(new THREE.BoxGeometry(0.7, 0.7, 5.4), C.wall, xf(s * 4, Y + 16.6, cz + 6.9));
  // end of the landing: low wall with plants
  const e = frameAt(SPIRAL.turns * TAU + 0.68); for (const z of [-0.9, -2.5, -4.1]) { G.add(slab(0.8, 1.0, 1.5), C.wallHi, e.put(0, e.yt, z - 0.7)); spots.plants.push({ m: e.put(0.4, e.yt + 0.9, z, z, 0, 0, 1) }); }
  // roof garden on the rest of the last turn
  const r = rng(31); for (let a = 0.95; a < 4.2; a += 0.33) { const g = frameAt(SPIRAL.turns * TAU + a); spots.plants.push({ m: g.put(0, g.yt - 0.1, -1.6 - r(), r() * 6, 0, 0, 1.3 + r() * 1.2) }); }
}

/** House-high filing cabinets beside the tower. Returns their colliders. */
export function buildFiles(L: Layers, signs: Signs, spots: Spots): Collider[] {
  return FILES.map(({ phi, r, h, rows }, k) => {
    const x = OFFICE.x - Math.sin(phi) * r, z = OFFICE.z + Math.cos(phi) * r, ry = -phi * 0.45, base = xf(x, 0, z, ry), w = 12.5, d = 12, at = (a: number, y: number, c: number, sx = 1, sy = sx) => base.clone().multiply(xf(a, y, c, 0, 0, 0, sx, sy, 1));
    const body = k ? C.terraHi : C.sage, b = (y: number) => L.big(y), sh = (c: THREE.Color) => { const lo = mix(c, C.dark, 0.5); const o = new THREE.Color(); return (p: THREE.Vector3) => o.copy(lo).lerp(c, THREE.MathUtils.smoothstep(p.y, 0, 9)); };
    b(0).add(new THREE.BoxGeometry(w + 1.2, 1.6, d + 1.2), C.wallLo, at(0, 0.8, 0)); b(0).add(new THREE.BoxGeometry(w, h - 1.6, d, 1, 6, 1), sh(body), at(0, (h + 1.6) / 2, 0));
    b(h).add(new THREE.BoxGeometry(w + 1, 0.8, d + 1), C.wallHi, at(0, h + 0.4, 0)); b(h).add(new THREE.BoxGeometry(w * 0.55, 1.6, d * 0.5), C.wall, at(0, h + 1.6, -1.5));
    const dh = (h - 3) / rows;
    for (let i = 0; i < rows; i++) {
      const y = 2.2 + i * dh, open = (k === 0 && i === 5) || (k === 1 && i === 3), z0 = d / 2 + (open ? 3.6 : 0);
      if (open) { b(y).add(new THREE.BoxGeometry(w - 2, dh - 1.8, 3.8), C.wood, at(0, y + dh / 2 - 0.7, d / 2 + 1.9)); for (let j = 0; j < 6; j++) L.detail.add(new THREE.BoxGeometry(w - 2.8 - (j % 3) * 0.7, 1.6 + (j % 2) * 0.5, 0.22), [C.paper, C.terraHi, C.blueHi][j % 3]!, at((j % 3) * 0.5 - 0.5, y + dh - 1.0, d / 2 + 0.6 + j * 0.5)); }
      b(y).add(slab(w - 1.1, dh - 0.55, 0.7, 0.2), mix(body, C.wallHi, 0.35), at(0, y, z0)); L.metal.add(slab(4.6, 0.55, 0.9, 0.2), C.brass, at(0, y + dh * 0.22, z0 + 0.7)); L.metal.add(slab(6.2, dh * 0.36, 0.14, 0.03), C.brass, at(0, y + dh * 0.45, z0 + 0.7));
      signs.add(at(0, y + dh * 0.63, z0 + 0.88, 5.8, dh * 0.3), fileRect((i + k * 3) % 8));
    }
    for (const [px, pz] of [[-4.6, 4.4], [4.4, 4.2], [-4.4, -4], [4.6, -3]] as const) spots.plants.push({ m: at(px, h + 0.8, pz, 1.7) });
    return { kind: 'box', x, z, hw: w / 2 + 0.6, hd: d / 2 + 0.6, ry } satisfies Collider;
  });
}

/** Pneumatic tubes from the filing towers up the walls. Glass stretches with brass collars; returns the curves for the capsules. */
export function buildTubes(L: Layers, glass: THREE.BufferGeometry[]): THREE.CatmullRomCurve3[] {
  const p = (s: number, phi: number, z: number, y: number) => { const f = frameAt(s * TAU + phi); return new THREE.Vector3().setFromMatrixPosition(f.put(0, f.yb + y, z)); };
  const climb = (s: number, a: number) => [p(s, a, 2.1, 13), p(s, a - 0.01, 1.9, 18), p(s, a - 0.02, 1.2, 23.4), p(s, a - 0.03, -2.4, 25.4), p(s + 1, a - 0.04, 2.6, 5.6)];
  const top = FILES.map(({ phi, r, h }) => new THREE.Vector3(OFFICE.x - Math.sin(phi) * r, h + 2, OFFICE.z + Math.cos(phi) * r - 1.5));
  const paths = [
    [top[0]!, top[0]!.clone().setY(FILES[0].h + 7), p(3, 1.12, 9, 17), p(3, 0.86, 2.4, 13.6), ...climb(3, 0.52), p(4, 0.4, 2.1, 8), p(4, 0.24, 2.1, 13.4), ...climb(4, -0.42), p(5, -0.55, 2.1, 7.4), p(5, -0.85, 2.1, 7.6), ...climb(5, -1.05), p(6, -1.2, 2.1, 9.6), p(6, -1.7, 2.1, 9.8), p(6, -2.4, 2.1, 10)],
    [top[1]!, top[1]!.clone().setY(FILES[1].h + 6), p(2, -1.12, 9, 17), p(2, -0.85, 2.4, 13), ...climb(2, -0.56), p(3, -0.68, 2.1, 7.6), p(3, -0.98, 2.1, 7.6), ...climb(3, -1.22), p(4, -1.0, 2.1, 8), p(4, -0.8, 2.1, 13.4), ...climb(4, -0.62)],
    [p(1, 1.9, 2.2, 9), p(1, 1.5, 2.2, 13.4), ...climb(1, 1.2), p(2, 1.05, 2.1, 13.2), ...climb(2, 0.62), p(3, 0.7, 2.1, 7.6), p(3, 1.2, 2.1, 7.6), p(3, 1.8, 2.1, 12)],
  ];
  const up = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  return paths.map((pts) => {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); c.arcLengthDivisions = 400; const len = c.getLength(), n = Math.round(len / 2.2);
    glass.push(new THREE.TubeGeometry(c, n, 0.72, 8));
    for (let i = 0; i <= n; i += 3) { const u = i / n, m = new THREE.Matrix4().compose(c.getPointAt(u), q.setFromUnitVectors(up, c.getTangentAt(u)), one); L.metal.add(new THREE.CylinderGeometry(0.9, 0.9, i % 6 ? 0.5 : 2.2, 9).rotateX(Math.PI / 2), i % 6 ? C.brass : C.brassHi, m); }
    return c;
  });
}
