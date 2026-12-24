/** Geometry for the crowd shader: detailed bodies, accessory chunks, and the painted lathes for everything further away. */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import { HAND_REST, SLOTS, bodyRadius, personParts, type PersonPart } from './person';
import { VARIANTS, accessoryVisible } from './look';
import { CHUNK_TRIS, PART } from './shader';

type Acc = keyof typeof VARIANTS;
class Mesh { pos: number[] = []; nor: number[] = []; part: number[] = []; idx: number[] = [];
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, p: number): number { this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.part.push(p); return this.part.length - 1; }
  add(g: THREE.BufferGeometry, p: number, m?: THREE.Matrix4): void {
    if (m) g.applyMatrix4(m); const a = g.getAttribute('position'), n = g.getAttribute('normal'), base = this.part.length;
    for (let i = 0; i < a.count; i++) this.vert(a.getX(i), a.getY(i), a.getZ(i), n.getX(i), n.getY(i), n.getZ(i), p);
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < a.count; i++) this.idx.push(base + i); g.dispose();
  }
  /** Rings of `seg` vertices from bottom to top; the seam is closed by index. */
  rings(rows: number, seg: number, p: number, at: (row: number, sin: number, cos: number) => [number, number, number, number, number, number], twist = 0): void {
    const base = this.part.length;
    for (let r = 0; r < rows; r++) for (let i = 0; i < seg; i++) { const a = ((i + twist) / seg) * Math.PI * 2; this.vert(...at(r, Math.sin(a), Math.cos(a)), p); }
    for (let r = 0; r < rows - 1; r++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, a = base + r * seg + i, b = base + r * seg + j, c = a + seg, d = b + seg; this.idx.push(a, b, d); if (r < rows - 2 || !this.capped) this.idx.push(a, d, c); }
  }
  /** The last ring is a point: skip its degenerate triangles. */
  capped = true;
  build(): THREE.InstancedBufferGeometry {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1)); g.setIndex(this.idx); return g;
  }
}
export function idAttribute(cap: number, size = 1): THREE.InstancedBufferAttribute {
  const a = new THREE.InstancedBufferAttribute(new Uint32Array(cap * size), size); a.setUsage(THREE.DynamicDrawUsage); a.gpuType = THREE.IntType; return a;
}

/** Painted figure. detail 0: up close beyond the real one, 1: middle, 2: far away (no hands, feet or bag), 3: shadow caster. */
export function paintGeometry(detail: 0 | 1 | 2 | 3): THREE.InstancedBufferGeometry {
  const m = new Mesh(), coat = (y: number) => bodyRadius(y) + 0.02;
  const P: [number, number][] = detail === 0 ? [[0.26, 0.085], [0.35, 0.16], [coat(0.5), 0.5], [coat(0.82), 0.82], [0.325, 0.96], [0.287, 1.005], [0.285, 1.22], [0.25, 1.355], [0.16, 1.452], [0.0005, 1.5]]
    : detail === 1 ? [[0.30, 0.07], [0.352, 0.45], [0.318, 0.97], [0.29, 1.2], [0.19, 1.43], [0.0005, 1.5]] : detail === 2 ? [[0.335, 0.03], [0.315, 1.16], [0.0005, 1.5]] : [[0.33, 0.05], [0.33, 0.95], [0.27, 1.32], [0.0005, 1.5]];
  const seg = [12, 7, 4, 7][detail]!;
  m.rings(P.length, seg, PART.body, (r, s, c) => { const a = P[Math.max(0, r - 1)]!, b = P[Math.min(P.length - 1, r + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nr = (b[1] - a[1]) / l, ny = (a[0] - b[0]) / l, q = P[r]!; return [s * q[0], q[1], c * q[0], s * nr, ny, c * nr]; }, detail === 2 ? 0.5 : 0);
  // hat or hairdo: rings are resolved in the vertex shader; coarser levels skip some
  const T = detail === 0 ? [0, 1, 2, 3, 4] : detail === 1 ? [0, 1, 3, 4] : [1, 3, 4], ts = [10, 7, 4, 7][detail]!;
  m.rings(T.length, ts, PART.topper, (r, s, c) => [s, T[r]!, c, 0, 1, 0], detail === 2 ? 0.5 : 0);
  if (detail < 2) {
    for (const s of [1, -1]) {
      m.add(detail === 0 ? new THREE.SphereGeometry(0.09, 6, 4) : new THREE.OctahedronGeometry(0.105), s > 0 ? PART.handL : PART.handR, new THREE.Matrix4().makeTranslation(HAND_REST.x * s, HAND_REST.y, HAND_REST.z));
      if (detail === 0) m.add(new THREE.SphereGeometry(0.1, 6, 3), s > 0 ? PART.footL : PART.footR, new THREE.Matrix4().makeScale(0.95, 0.62, 1.45).setPosition(0.14 * s, 0.05, 0.06));
    }
    m.add(new THREE.BoxGeometry(1, 1, 1), PART.bag);
  }
  return m.build();
}

const partOf = (p: PersonPart, x: number): number => {
  if (p.group === 'handL') return PART.handL; if (p.group === 'handR') return PART.handR;
  if (p.group === 'hat') return p.variant === 'propeller' && p.color === PAL.stampRed ? PART.propeller : PART.hat;
  if (p.group === 'hair' || p.group === 'glasses') return PART.head; if (p.group === 'outfit') return PART.outfit; if (p.group === 'bag') return p.variant === 'briefcase' ? PART.caseR : PART.bag;
  if (p.color === 0xfffdf6) return PART.eye; if (p.color === PAL.ink) return PART.pupil; if (p.color === 0x5a2a26) return PART.mouth; if (p.slot === 'hair') return PART.brow;
  if (p.color === PAL.woodDark) return x > 0 ? PART.footL : PART.footR; return PART.body;
};
export interface RealGeometry {
  body: THREE.InstancedBufferGeometry; chunk: THREE.InstancedBufferGeometry; texture: THREE.DataTexture;
  /** Accessory chunks a look needs; returns how many were written. */
  chunksFor(a: number, b: number, out: Uint32Array): number;
}
/** Body, face and hands of the detailed figure as one indexed mesh, plus every accessory cut into equal chunks in a texture. */
export function realGeometry(): RealGeometry {
  const m = new Mesh(), slot: number[] = [], tint: number[] = [], col = new THREE.Color(), byLook = new Map<string, { group: Acc; variant: number; data: number[] }>();
  const enc = (v: number) => Math.round(Math.sqrt(v) * 255);
  for (const p of personParts('high')) {
    p.geo.computeBoundingBox(); const box = p.geo.boundingBox!, part = partOf(p, box.min.x + box.max.x), sl = SLOTS.indexOf(p.slot), pa = p.geo.getAttribute('position'), na = p.geo.getAttribute('normal'); col.set(p.color);
    if (p.group === 'body' || p.group === 'handL' || p.group === 'handR') { for (let i = 0; i < pa.count; i++) { slot.push(sl); tint.push(col.r, col.g, col.b); } m.add(p.geo, part); continue; }
    const key = `${p.group}:${p.variant}`; let e = byLook.get(key); if (!e) byLook.set(key, (e = { group: p.group, variant: (VARIANTS[p.group] as readonly string[]).indexOf(p.variant), data: [] }));
    const ix = p.geo.index, n = ix ? ix.count : pa.count, packed = enc(col.r) + enc(col.g) * 256 + enc(col.b) * 65536;
    for (let i = 0; i < n; i++) { const k = ix ? ix.getX(i) : i; e.data.push(pa.getX(k), pa.getY(k), pa.getZ(k), part + sl * 32, na.getX(k), na.getY(k), na.getZ(k), packed); }
    p.geo.dispose();
  }
  const acc: number[] = [], size = CHUNK_TRIS * 3 * 8, ranges: { group: Acc; variant: number; from: number; to: number }[] = [];
  for (const { group, variant, data } of byLook.values()) {
    const from = acc.length / size, last = data.slice(-8); for (const v of data) acc.push(v); while (acc.length % size) acc.push(...last); // padding collapses to one point
    ranges.push({ group, variant, from, to: acc.length / size });
  }
  const rows = Math.ceil(acc.length / 4 / 512), data = new Float32Array(rows * 512 * 4); data.set(acc);
  const texture = new THREE.DataTexture(data, 512, rows, THREE.RGBAFormat, THREE.FloatType); texture.needsUpdate = true;
  const body = m.build(); body.setAttribute('aSlot', new THREE.Float32BufferAttribute(slot, 1)); body.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 3));
  const chunk = new THREE.InstancedBufferGeometry(), zero = () => new THREE.Float32BufferAttribute(new Float32Array(CHUNK_TRIS * 9), 3); chunk.setAttribute('position', zero()); chunk.setAttribute('normal', zero());
  return { body, chunk, texture, chunksFor(a, b, out) { let n = 0; for (const r of ranges) if (accessoryVisible(r.group, r.variant, a, b)) for (let c = r.from; c < r.to; c++) out[n++] = c; return n; } };
}
