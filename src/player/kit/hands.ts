import * as THREE from 'three';
import { PAL, PLAYER_COLORS } from '@/shared/render';
import { lathe, merge, paint, surfaceNets, vertexMat, ellipsoid } from './geo';
import { SpringBank, smooth } from './spring';
import type { Hand, HandPose } from './types';

/**
 * One soft clay hand: a single skinned mesh (1 draw call) grown from a distance function, so palm and
 * fingers flow into each other. Shape, skinning and index are shared; only the colour attribute differs.
 */

type V3 = readonly [number, number, number];
// Right hand, palm down, fingers to -Z. The left hand is the mirror image.
const FINGERS: readonly { a: V3; b: V3; r0: number; r1: number }[] = [
  { a: [-0.036, 0.002, -0.034], b: [-0.047, 0.001, -0.096], r0: 0.0175, r1: 0.0182 },
  { a: [0.0015, 0.004, -0.038], b: [0.002, 0.003, -0.108], r0: 0.018, r1: 0.0188 },
  { a: [0.038, 0.001, -0.032], b: [0.05, 0.0, -0.088], r0: 0.0168, r1: 0.0175 },
];
const THUMB = { a: [-0.034, -0.006, 0.026] as V3, m: [-0.07, -0.01, 0.0] as V3, b: [-0.086, -0.011, -0.034] as V3, r: 0.0192 };

function capsule(x: number, y: number, z: number, a: V3, b: V3, r0: number, r1: number): number {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r0 + (r1 - r0) * t);
}
function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
function handSdf(x: number, y: number, z: number): number {
  const qx = Math.max(Math.abs(x) - 0.03, 0), qy = Math.max(Math.abs(y) - 0.003, 0), qz = Math.max(Math.abs(z - 0.006) - 0.026, 0);
  let d = Math.hypot(qx, qy, qz) - 0.0245;
  d = smin(d, capsule(x, y, z, [0, 0, 0.03], [0, 0, 0.085], 0.03, 0.026), 0.02);
  let f = 1;
  for (const c of FINGERS) f = smin(f, capsule(x, y, z, c.a, c.b, c.r0, c.r1), 0.003);
  d = smin(d, f, 0.016);
  const th = Math.min(capsule(x, y, z, THUMB.a, THUMB.m, 0.021, THUMB.r), capsule(x, y, z, THUMB.m, THUMB.b, THUMB.r, THUMB.r));
  return smin(d, th, 0.018);
}

const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** Bone pivots: palm, then (base, middle) for each finger, then thumb. */
const PIVOTS: readonly V3[] = [[0, 0, 0], ...FINGERS.flatMap((f) => [f.a, mid(f.a, f.b)]), THUMB.a, THUMB.m];

interface Base { position: THREE.BufferAttribute; normal: THREE.BufferAttribute; skinIndex: THREE.BufferAttribute; skinWeight: THREE.BufferAttribute; index: THREE.BufferAttribute; tone: Float32Array; part: Uint8Array }
const bases: Partial<Record<'left' | 'right', Base>> = {};
const colored = new Map<string, THREE.BufferGeometry>();

function buildBase(side: 'left' | 'right'): Base {
  const skin = surfaceNets(handSdf, [-0.115, -0.042, -0.137], [0.079, 0.042, 0.12], 0.0052);
  const n = skin.getAttribute('position').count;
  paint(skin, 0xffffff);
  // Shirt cuff and sleeve, lathed around the wrist axis (+Z).
  const toZ = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(Math.PI / 2);
  const shirt = toZ(lathe([[0.024, 0.052], [0.0375, 0.052], [0.0395, 0.075], [0.02, 0.078]], 0.005, 28));
  const sleeve = toZ(lathe([[0.02, 0.062], [0.0435, 0.0625], [0.0455, 0.076], [0.042, 0.112], [0.026, 0.125], [0, 0.127]], 0.012, 28));
  const button = ellipsoid(0.0075, 0.004, 0.0075, 0.0, 0.046, 0.082, 12);
  const parts = [skin, paint(shirt, 0xffffff), paint(sleeve, 0xffffff), paint(button, 0xffffff)];
  const counts = parts.map((p) => p.getAttribute('position').count);
  const g = merge(parts);
  const pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const total = pos.count;
  const part = new Uint8Array(total), tone = new Float32Array(total);
  let o = 0;
  counts.forEach((c, i) => { part.fill(i, o, o + c); o += c; });
  const si = new Uint16Array(total * 4), sw = new Float32Array(total * 4);
  const chains = [...FINGERS.map((f) => [f.a, mid(f.a, f.b), f.b] as const), [THUMB.a, THUMB.m, THUMB.b] as const];
  for (let v = 0; v < total; v++) {
    sw[v * 4] = 1;
    if (v >= n) continue;
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    let best = 0, bd = Infinity;
    chains.forEach((c, i) => {
      const d = Math.min(capsule(x, y, z, c[0], c[1], 0, 0), capsule(x, y, z, c[1], c[2], 0, 0));
      if (d < bd) { bd = d; best = i; }
    });
    const c = chains[best]!;
    const along = (a: V3, b: V3): number => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      return ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / l;
    };
    const w1 = smooth((along(c[0], c[1]) + 0.009) / 0.02);
    const w2 = w1 * smooth((along(c[1], c[2]) + 0.01) / 0.02);
    si[v * 4 + 1] = 1 + best * 2; si[v * 4 + 2] = 2 + best * 2;
    sw[v * 4] = 1 - w1; sw[v * 4 + 1] = w1 - w2; sw[v * 4 + 2] = w2;
    // Warmer finger tips and a hint of shade under the palm.
    tone[v] = 0.55 * smooth((along(c[1], c[2]) - 0.014) / 0.03) + 0.25 * smooth(-nor.getY(v));
  }
  const index = g.getIndex()!;
  if (side === 'left') {
    for (let v = 0; v < total; v++) { pos.setX(v, -pos.getX(v)); nor.setX(v, -nor.getX(v)); }
    const a = index.array;
    for (let i = 0; i < a.length; i += 3) { const t = a[i]!; a[i] = a[i + 1]!; a[i + 1] = t; }
  }
  return { position: pos, normal: nor, index, part, tone, skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4) };
}

function handGeometry(side: 'left' | 'right', skin: number, cuff: number): THREE.BufferGeometry {
  const key = `${side}|${skin}|${cuff}`;
  let g = colored.get(key);
  if (g) return g;
  const b = (bases[side] ??= buildBase(side));
  const s = new THREE.Color(skin), warm = s.clone().lerp(new THREE.Color(PAL.terracotta), 0.42);
  const cols = [s, new THREE.Color(PAL.paper), new THREE.Color(cuff), new THREE.Color(PAL.brass)];
  const a = new Float32Array(b.part.length * 3), c = new THREE.Color();
  for (let v = 0; v < b.part.length; v++) {
    const p = b.part[v]!;
    c.copy(cols[p]!);
    if (p === 0) c.lerp(warm, b.tone[v]!);
    c.toArray(a, v * 3);
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', b.position); g.setAttribute('normal', b.normal);
  g.setAttribute('skinIndex', b.skinIndex); g.setAttribute('skinWeight', b.skinWeight);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.setIndex(b.index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 0.2);
  colored.set(key, g);
  return g;
}

/** Curl base/middle for three fingers, spread, thumb x y z, thumb tip x y. Radians, right hand. */
const POSES: Record<HandPose, readonly number[]> = {
  open:    [0.12, 0.05, 0.16, 0.05, 0.1, 0.05, 0.16, 0, 0.3, 0, 0, 0.15],
  relaxed: [-0.28, -0.42, -0.36, -0.5, -0.46, -0.58, 0, -0.1, -0.15, 0.15, 0, -0.3],
  grip:    [-0.95, -1.25, -0.95, -1.25, -0.95, -1.25, -0.06, -0.35, -0.55, 0.85, 0, -0.7],
  fist:    [-1.3, -1.6, -1.3, -1.6, -1.3, -1.6, -0.1, -0.3, -0.85, 0.95, 0, -0.8],
  point:   [0.02, 0.02, -1.3, -1.6, -1.35, -1.6, -0.05, -0.3, -0.8, 0.9, 0, -0.75],
  flat:    [0, 0, 0, 0, 0, 0, -0.1, 0, -0.35, 0.05, 0, -0.2],
  thumb:   [-1.3, -1.6, -1.3, -1.6, -1.3, -1.6, -0.1, 0.1, 0.55, -0.2, 0, 0.35],
};
const N = 12;

export function createHand(side: 'left' | 'right', opts: { skin?: number; cuff?: number } = {}): Hand {
  const m = side === 'left' ? -1 : 1;
  const mesh = new THREE.SkinnedMesh(handGeometry(side, opts.skin ?? PAL.skin[0], opts.cuff ?? PLAYER_COLORS[0]), vertexMat());
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.22);
  const bones = PIVOTS.map((_, i) => { const b = new THREE.Bone(); b.name = `h${i}`; return b; });
  const place = (i: number, parent: number): void => {
    const p = PIVOTS[i]!, q = PIVOTS[parent]!;
    bones[i]!.position.set(m * (p[0] - q[0]), p[1] - q[1], p[2] - q[2]);
    bones[parent]!.add(bones[i]!);
  };
  for (let f = 0; f < 4; f++) { place(1 + f * 2, 0); place(2 + f * 2, 1 + f * 2); }
  const group = new THREE.Group();
  group.name = `hand-${side}`;
  mesh.add(bones[0]!);
  mesh.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  group.add(mesh);

  const bank = new SpringBank(N, 7.5, 0.55);
  let target = POSES.relaxed;
  bank.snap(target);
  const apply = (): void => {
    const x = bank.x;
    for (let f = 0; f < 3; f++) {
      bones[1 + f * 2]!.rotation.set(x[f * 2]!, m * (1 - f) * x[6]!, 0);
      bones[2 + f * 2]!.rotation.x = x[f * 2 + 1]!;
    }
    bones[7]!.rotation.set(x[7]!, m * x[8]!, m * x[9]!);
    bones[8]!.rotation.set(x[10]!, m * x[11]!, 0);
  };
  apply();
  return {
    group,
    setPose(p) { target = POSES[p]; },
    update(dt) { bank.step(target, dt); apply(); },
    dispose() { skeleton.dispose(); group.removeFromParent(); },
  };
}
