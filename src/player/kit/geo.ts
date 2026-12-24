import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Shared matte material for everything with baked vertex colours. */
let vc: THREE.MeshStandardMaterial | null = null;
export function vertexMat(): THREE.MeshStandardMaterial {
  return (vc ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
}

/** Bakes one colour into a geometry and drops its uvs, so parts can be merged. */
export function paint(g: THREE.BufferGeometry, color: THREE.Color | number): THREE.BufferGeometry {
  const c = color instanceof THREE.Color ? color : new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

/** Lathe around Y from [radius, y] corners (bottom to top) with rounded corners. */
export function lathe(corners: readonly (readonly [number, number])[], round = 0.004, seg = 24): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const a = new THREE.Vector2(), b = new THREE.Vector2();
  corners.forEach(([r, y], i) => {
    const prev = corners[i - 1], next = corners[i + 1];
    if (!prev || !next) { pts.push(new THREE.Vector2(r, y)); return; }
    a.set(prev[0] - r, prev[1] - y); b.set(next[0] - r, next[1] - y);
    const cut = Math.min(round, a.length() * 0.49, b.length() * 0.49);
    a.setLength(cut); b.setLength(cut);
    for (let k = 0; k <= 4; k++) {
      const t = k / 4, u = 1 - t;
      pts.push(new THREE.Vector2(r + a.x * u * u + b.x * t * t, y + a.y * u * u + b.y * t * t));
    }
  });
  return new THREE.LatheGeometry(pts, seg);
}

export function ellipsoid(rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, seg = 16): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, seg, Math.max(8, Math.round(seg * 0.7))).scale(rx, ry, rz).translate(x, y, z);
}

/** Naive surface nets: turns a signed distance function into one smooth, watertight, clay-like skin. */
export function surfaceNets(
  sdf: (x: number, y: number, z: number) => number,
  min: readonly [number, number, number], max: readonly [number, number, number], h: number,
): THREE.BufferGeometry {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const val = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    val[at(i, j, k)] = sdf(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  }
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const e = h * 0.25;
  const grad = new THREE.Vector3();
  const g = (x: number, y: number, z: number): THREE.Vector3 => grad.set(
    sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e));
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let a = 0; a < 8; a++) for (let bit = 0; bit < 3; bit++) {
      if (a & (1 << bit)) continue;
      const b = a | (1 << bit);
      const va = val[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))]!;
      const vb = val[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]!;
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      sx += (a & 1) + (bit === 0 ? t : 0); sy += ((a >> 1) & 1) + (bit === 1 ? t : 0); sz += (a >> 2) + (bit === 2 ? t : 0);
      n++;
    }
    if (!n) continue;
    let x = min[0] + (i + sx / n) * h, y = min[1] + (j + sy / n) * h, z = min[2] + (k + sz / n) * h;
    for (let s = 0; s < 2; s++) { const d = sdf(x, y, z); g(x, y, z).normalize(); x -= grad.x * d * 0.8; y -= grad.y * d * 0.8; z -= grad.z * d * 0.8; }
    g(x, y, z).normalize();
    vert[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z); nor.push(grad.x, grad.y, grad.z);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = val[at(i, j, k)]! < 0;
    if (v !== val[at(i + 1, j, k)]! < 0) quad(vert[at(i, j - 1, k - 1)]!, vert[at(i, j, k - 1)]!, vert[at(i, j, k)]!, vert[at(i, j - 1, k)]!, !v);
    if (v !== val[at(i, j + 1, k)]! < 0) quad(vert[at(i - 1, j, k - 1)]!, vert[at(i - 1, j, k)]!, vert[at(i, j, k)]!, vert[at(i, j, k - 1)]!, !v);
    if (v !== val[at(i, j, k + 1)]! < 0) quad(vert[at(i - 1, j - 1, k)]!, vert[at(i, j - 1, k)]!, vert[at(i, j, k)]!, vert[at(i - 1, j, k)]!, !v);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
