/** Trees, hedges and flowers: dark lumpy cores covered with chunky folded leaves, colours baked for volume. */
import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { GeoBuilder, bevelBox, groundShade, rng, xf } from './kit';

type R = () => number;
/** Leaf density of the plant being built: below 1 for sides that are always far away (fewer, larger leaves). */
let lod = 1;
export function withLod<T>(k: number, f: () => T): T { lod = k; try { return f(); } finally { lod = 1; } }
export interface Leafy { dark: THREE.Color; mid: THREE.Color; light: THREE.Color }
const leafy = (d: number, m: number, l: number): Leafy => ({ dark: new THREE.Color(d), mid: new THREE.Color(m), light: new THREE.Color(l) });
export const GREENS = { pollard: leafy(0x55753a, 0x86a94c, 0xbccb66), poplar: leafy(0x4f7242, 0x779a50, 0xaec264), clipped: leafy(0x4b7046, 0x6d9354, 0x9ab568), hedge: leafy(0x4c6e40, 0x6f9250, 0x9ab264) };

/** One leaf: a kite folded along its middle, 2 triangles, lying in XY, looking to +Z. */
function leafGeo(w: number, l: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -l / 2, 0, w / 2, l * 0.08, -w * 0.16, 0, l / 2, 0, -w / 2, l * 0.08, -w * 0.16], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), _e = new THREE.Euler(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _b = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
/** Adds a leaf at p facing n; `smooth` is the normal used for shading so that the crown lights like one volume. */
function leaf(b: GeoBuilder, geo: THREE.BufferGeometry, p: THREE.Vector3, n: THREE.Vector3, size: number, tilt: number, c: THREE.Color, r: R): void {
  // frame with the tip upward along the surface, then lift the tip outward: crowns feather instead of looking wrapped
  _x.crossVectors(UP, n); if (_x.lengthSq() < 0.05) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(n, _x).normalize(); _z.copy(n); _q.setFromRotationMatrix(_b.makeBasis(_x, _y, _z.crossVectors(_x, _y)));
  _q.multiply(_q2.setFromEuler(_e.set((r() - 0.05) * tilt, (r() - 0.5) * tilt, (r() - 0.5) * 2.2)));
  b.add(geo, c, _m.compose(p, _q, _s.setScalar(size)));
}
const _c = new THREE.Color();
function shade(k: Leafy, v: number): THREE.Color { return v < 0.5 ? _c.copy(k.dark).lerp(k.mid, Math.max(0, v) * 2) : _c.copy(k.mid).lerp(k.light, Math.min(1, v * 2 - 1)); }

/** An ellipsoid of foliage. y0/y1: height range of the whole crown, for the light/dark gradient. */
export function blob(b: GeoBuilder, x: number, y: number, z: number, rx: number, ry: number, rz: number, leaves: number, size: number, k: Leafy, y0: number, y1: number, r: R): void {
  leaves = Math.ceil(leaves * lod); size /= Math.sqrt(lod); const detail = lod < 0.5 && Math.max(rx, ry, rz) < 1.2 ? 0 : 1;
  const core = new THREE.IcosahedronGeometry(1, detail), P = core.getAttribute('position'), N = core.getAttribute('normal'), ph = r() * 9;
  for (let i = 0; i < P.count; i++) { _n.fromBufferAttribute(P, i).normalize(); const w = 0.93 + 0.09 * Math.sin(_n.x * 5 + ph) * Math.cos(_n.z * 4 + ph) + 0.05 * Math.sin(_n.y * 7 + ph); P.setXYZ(i, _n.x * w, _n.y * w, _n.z * w); N.setXYZ(i, _n.x, _n.y, _n.z); }
  const v = (py: number, ny: number) => 0.30 * ny + 0.62 * ((py - y0) / (y1 - y0)) + 0.06;
  b.add(core, (p, n) => shade(k, v(p.y, n.y) - 0.12), xf(x, y, z, 0, 0, 0, rx, ry, rz));
  const g = leafGeo(0.62, 1);
  for (let i = 0; i < leaves; i++) {
    const u = 1 - (2 * (i + 0.5)) / leaves, a = i * 2.39996 + ph, q = Math.sqrt(1 - u * u); _n.set(Math.cos(a) * q, u, Math.sin(a) * q);
    const o = 0.94 + r() * 0.12; _p.set(x + _n.x * rx * o, y + _n.y * ry * o, z + _n.z * rz * o); _n.set(_n.x / rx, _n.y / ry, _n.z / rz).normalize();
    leaf(b, g, _p, _n, size * (0.75 + r() * 0.5), 1.15, shade(k, v(_p.y, _n.y) + (r() - 0.45) * 0.34), r);
  }
}
function trunk(b: GeoBuilder, r0: number, r1: number, h: number, lean = 0): void {
  const g = new THREE.CylinderGeometry(r1, r0, h, 8, 3), P = g.getAttribute('position');
  for (let i = 0; i < P.count; i++) { const y = (P.getY(i) + h / 2) / h, f = 1 + Math.pow(1 - y, 5) * 0.7; P.setXYZ(i, P.getX(i) * f + Math.sin(y * 2.2) * lean, P.getY(i) + h / 2, P.getZ(i) * f); }
  b.add(g, groundShade(0x8d6547, 0, h * 0.7, 0.35));
}

/** Rounded street tree, about 6.6 m. */
export function pollard(seed: number): THREE.BufferGeometry {
  const b = new GeoBuilder(), r = rng(seed), k = GREENS.pollard; trunk(b, 0.24, 0.17, 3.2, 0.12);
  for (const [x, z, rz] of [[0.5, 0.2, -0.6], [-0.4, -0.3, 0.6]] as const) b.add(new THREE.CylinderGeometry(0.06, 0.11, 1.5, 5), 0x7f5a3e, xf(x, 3.0, z, 0, z, rz));
  blob(b, 0.1, 4.75, 0, 1.75, 1.5, 1.7, 90, 0.62, k, 2.9, 6.6, r);
  const n = 5; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r() * 0.5, q = 1.15 + r() * 0.25, s = 0.98 + r() * 0.3; blob(b, Math.cos(a) * q, 4.1 + r() * 0.7, Math.sin(a) * q, s * 1.1, s * 0.92, s * 1.1, 46, 0.55, k, 2.9, 6.6, r); }
  blob(b, 0.25, 5.75, -0.2, 1.1, 0.85, 1.05, 44, 0.52, k, 2.9, 6.6, r); return b.build();
}
/** Tall poplar, about 14 m. */
export function poplar(seed: number): THREE.BufferGeometry {
  const b = new GeoBuilder(), r = rng(seed), k = GREENS.poplar; trunk(b, 0.3, 0.2, 2.4);
  const n = 7; for (let i = 0; i < n; i++) { const u = i / (n - 1), w = 1.95 * Math.pow(Math.sin(0.55 + u * 2.35), 0.8) * (1 - u * 0.30), a = i * 2.4; blob(b, Math.cos(a) * 0.22, 2.5 + u * 10.2, Math.sin(a) * 0.22, w, 2.35 - u * 0.55, w, 58, 0.72, k, 0.5, 14, r); }
  return b.build();
}
/** Clipped double cone. */
export function cone(seed: number): THREE.BufferGeometry {
  const b = new GeoBuilder(), r = rng(seed), k = GREENS.clipped; trunk(b, 0.13, 0.12, 0.8);
  const part = (y: number, h: number, w: number, n: number) => { b.add(new THREE.ConeGeometry(w * 0.95, h, 12, 2), (p) => shade(k, 0.12 + (p.y / 4) * 0.5), xf(0, y + h / 2, 0));
    const g = leafGeo(0.62, 1); for (let i = 0; i < n; i++) { const u = 1 - Math.sqrt((i + 0.5) / n), a = i * 2.39996, q = w * (1 - u); _p.set(Math.cos(a) * q, y + u * h, Math.sin(a) * q); _n.set(Math.cos(a) * h, w, Math.sin(a) * h).normalize(); leaf(b, g, _p, _n, 0.26 + r() * 0.12, 0.7, shade(k, 0.2 + (_p.y / 4) * 0.55 + (r() - 0.5) * 0.3), r); } };
  part(0.5, 2.3, 1.05, 210); part(2.3, 1.35, 0.62, 80); blob(b, 0, 3.85, 0, 0.36, 0.36, 0.36, 40, 0.22, k, 1, 4.2, r); return b.build();
}
/** Topiary in the shape of a rubber stamp: the gardener's masterpiece. */
export function stampTree(seed: number): THREE.BufferGeometry {
  const b = new GeoBuilder(), r = rng(seed), k = GREENS.clipped;
  b.add(bevelBox(1.9, 0.8, 1.9, 0.14), groundShade(PAL.terracotta, 0, 0.8, 0.35), xf(0, 0.4, 0));
  leafBox(b, 1.62, 0.62, 1.62, xf(0, 1.1, 0), 150, 0.24, k, 0.2, r); blob(b, 0, 1.75, 0, 0.42, 0.75, 0.42, 50, 0.24, k, 0.6, 3.2, r); blob(b, 0, 2.65, 0, 0.7, 0.66, 0.7, 84, 0.26, k, 0.6, 3.3, r); return b.build();
}
/** Clipped box covered with leaves on five sides. */
export function leafBox(b: GeoBuilder, w: number, h: number, d: number, m: THREE.Matrix4, leaves: number, size: number, k: Leafy, base: number, r: R): void {
  leaves = Math.ceil(leaves * lod); size /= Math.sqrt(lod);
  b.add(bevelBox(w * 0.98, h * 0.98, d * 0.98, Math.min(w, h, d) * 0.16), (p, n) => shade(k, base + 0.2 * n.y + 0.22), m);
  const g = leafGeo(0.62, 1), A = [w * d, h * d, h * d, w * h, w * h], sum = A.reduce((a, c) => a + c, 0), nm = new THREE.Matrix3().getNormalMatrix(m);
  for (let i = 0; i < leaves; i++) { let pick = r() * sum, f = 0; while (f < 4 && pick > A[f]!) pick -= A[f++]!;
    const u = r() - 0.5, v = r() - 0.5; if (f === 0) { _p.set(u * w, h / 2, v * d); _n.set(0, 1, 0); } else if (f < 3) { const s = f === 1 ? 1 : -1; _p.set((s * w) / 2, u * h, v * d); _n.set(s, 0.15, 0); } else { const s = f === 3 ? 1 : -1; _p.set(u * w, v * h, (s * d) / 2); _n.set(0, 0.15, s); }
    const up = f === 0 ? 0.3 : v * (f > 2 ? 0.3 : 0) + (f < 3 ? u * 0.3 : 0); _p.applyMatrix4(m); _n.applyMatrix3(nm).normalize(); leaf(b, g, _p, _n, size * (0.75 + r() * 0.5), 0.8, shade(k, base + 0.3 + up + (r() - 0.5) * 0.34), r); }
}
/** 6 m of tall hedge with a softly uneven top. */
export function tallHedge(seed: number): THREE.BufferGeometry {
  const b = new GeoBuilder(), r = rng(seed); leafBox(b, 6.1, 3, 1.7, xf(0, 1.5, 0), 120, 0.5, GREENS.hedge, 0.12, r); return b.build();
}

const FLOWER = (() => { // a bud: four petals up, 4 triangles
  const g = new THREE.BufferGeometry(), p = [1, 0, 0, 0, 0, -1, -1, 0, 0, 0, 0, 1, 0, 0.75, 0], n = [0.6, 0.8, 0, 0, 0.8, -0.6, -0.6, 0.8, 0, 0, 0.8, 0.6, 0, 1, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]); return g; })();
export function flower(b: GeoBuilder, x: number, y: number, z: number, s: number, hex: number, r: R): void {
  b.add(FLOWER, tint(hex, (r() - 0.45) * 0.4), xf(x, y + (r() - 0.5) * 0.05, z, r() * 1.5, 0, 0, s * (0.8 + r() * 0.45)));
}
