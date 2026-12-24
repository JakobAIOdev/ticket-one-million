/**
 * PEOPLE KIT — reusable by every team (crowd, player avatars, clerks, interns). No dependencies on the crowd itself.
 *
 *   const look = randomLook(seed)                     deterministic; override fields: { ...randomLook(7), hat: 'cap', cloth: 0x2f5488 }
 *   const p = createPerson(look, { detail: 'high' })  ready-made figure:
 *       p.group            origin at the feet, faces +Z, about 1.6 m tall without hat (add to your scene, set position/rotation.y)
 *       p.body             Mesh (squash it: p.body.scale.y), rest pose at the origin
 *       p.handL / p.handR  Meshes detached from the body; rest pose in HAND_REST (their own left = +X). Move them freely.
 *       p.dispose()
 *   createPersonGeometry(look, 'high'|'mid'|'low', { hands?: boolean })  one merged BufferGeometry with baked vertex colours,
 *       for InstancedMesh or your own Mesh; use it with personMaterial(). Cached per look? No: keep the result yourself.
 *   createHandGeometry(look, 1 | -1)                  one hand, centred on its palm, for first-person or carrying poses
 *   personMaterial()                                  shared MeshStandardMaterial with vertexColors. Do not mutate or dispose.
 *   personParts(lod)                                  low-level part list with colour slots and variants (used by the crowd shader)
 *
 * Triangles: high about 3,000, mid about 500, low about 90.
 * Clerks look right with { hat: 'visor', cloth: PAL.officeBlue, glasses: 'round' }, interns with { hat: 'propeller' }.
 */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import { GeoBuilder, bevelBox, rng, surface, xf } from '@/world/kit';

export type PersonLod = 'high' | 'mid' | 'low';
export const HATS = ['none', 'bowler', 'cap', 'beanie', 'sunhat', 'visor', 'propeller', 'top'] as const;
export const HAIRS = ['bald', 'short', 'bob', 'bun', 'mohawk', 'curls', 'fringe'] as const;
export const GLASSES = ['none', 'round', 'square'] as const;
export const BAGS = ['none', 'satchel', 'backpack', 'briefcase'] as const;
export const OUTFITS = ['plain', 'buttons', 'tie', 'scarf', 'apron'] as const;
export interface PersonLook {
  skin: number; cloth: number; trim: number; hairColor: number; hatColor: number; bagColor: number;
  hat: (typeof HATS)[number]; hair: (typeof HAIRS)[number]; glasses: (typeof GLASSES)[number]; bag: (typeof BAGS)[number]; outfit: (typeof OUTFITS)[number];
  /** Uniform size, about 0.86..1.14, and girth, about 0.92..1.16. */
  height: number; girth: number;
}
export const HAIR_COLORS = [0x2b2a33, 0x4a3022, 0x7a4a28, 0xb9773a, 0xe0b860, 0xb4b0aa, 0xefe8dc, 0xa84a2c] as const;
export const HAT_COLORS = [0x2f5488, 0xc9714a, 0xd9a63a, 0x3d3a3a, 0x8fa876, 0xefe3c4, 0x8a5a86, 0xc8372d] as const;
export const BAG_COLORS = [0x6b4126, 0x9a6236, 0x1f3758, 0x4f7d35, 0xc8372d, 0xd9a63a] as const;
export const HAND_REST = { x: 0.43, y: 0.66, z: 0.1 } as const;

export function randomLook(seed: number): PersonLook {
  const r = rng(seed * 7919 + 13), pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
  const cloth = pick(PAL.cloth); let trim = pick(PAL.cloth); if (trim === cloth) trim = 0xefe3c4 === cloth ? 0x2f5488 : 0xefe3c4;
  const hat = r() < 0.42 ? pick(HATS.slice(1, 5).concat('top')) : 'none';
  return {
    skin: pick(PAL.skin), cloth, trim, hairColor: pick(HAIR_COLORS), hatColor: pick(HAT_COLORS), bagColor: pick(BAG_COLORS),
    hat: hat as PersonLook['hat'], hair: r() < 0.1 ? 'bald' : pick(HAIRS.slice(1)), glasses: r() < 0.3 ? pick(GLASSES.slice(1)) : 'none',
    bag: r() < 0.36 ? pick(BAGS.slice(1)) : 'none', outfit: pick(OUTFITS), height: 0.86 + r() * 0.28, girth: 0.92 + r() * r() * 0.26,
  };
}

/** Which look colour tints a part. 'fixed' parts carry their own colour. */
export type Slot = 'fixed' | 'skin' | 'cloth' | 'trim' | 'hair' | 'hat' | 'bag';
export const SLOTS: readonly Slot[] = ['fixed', 'skin', 'cloth', 'trim', 'hair', 'hat', 'bag'];
/** 'body' parts are always shown; others only when look[group] === variant. 'handL'/'handR' stay detached. */
export type PartGroup = 'body' | 'handL' | 'handR' | 'hat' | 'hair' | 'glasses' | 'bag' | 'outfit';
export interface PersonPart { group: PartGroup; variant: string; slot: Slot; color: number; geo: THREE.BufferGeometry }

const sphere = (r: number, w: number, h: number, m?: THREE.Matrix4) => { const g = new THREE.SphereGeometry(r, w, h); if (m) g.applyMatrix4(m); return g; };
const dome = (r: number, w: number, h: number, arc: number, m?: THREE.Matrix4) => { const g = new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, arc); if (m) g.applyMatrix4(m); return g; };
const cyl = (a: number, b: number, h: number, s: number, m?: THREE.Matrix4) => { const g = new THREE.CylinderGeometry(a, b, h, s); if (m) g.applyMatrix4(m); return g; };
const box = (w: number, h: number, d: number, b: number, m?: THREE.Matrix4) => { const g = bevelBox(w, h, d, b); if (m) g.applyMatrix4(m); return g; };
const torus = (R: number, r: number, a: number, b: number, m?: THREE.Matrix4) => { const g = new THREE.TorusGeometry(R, r, a, b); if (m) g.applyMatrix4(m); return g; };
/** Silhouette radius of the skin body at height y. */
export function bodyRadius(y: number): number {
  const top = 1.5, r = 0.285; if (y > top - r) return Math.sqrt(Math.max(0, r * r - (y - top + r) ** 2));
  return y < 0.62 ? 0.33 - 0.03 * ((y - 0.62) / 0.5) ** 2 : 0.33 - 0.045 * THREE.MathUtils.smoothstep(y, 0.62, 1.2);
}
/** Shapes the bob: ends roll in under the cheeks and at the front edges, so it reads as thick hair and not as a paper tube. */
const tuck = (g: THREE.BufferGeometry, r0: number, h: number) => {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.abs(Math.atan2(x, z)), v = p.getY(i) / h + 0.5, edge = THREE.MathUtils.smoothstep(a, 1.1, 1.75), low = THREE.MathUtils.smoothstep(v, 0, 0.3);
    const r = r0 - 0.025 + (0.045 + 0.03 * (1 - v)) * Math.sqrt(edge) * (0.25 + 0.75 * low), k = r / Math.hypot(x, z); p.setXYZ(i, x * k, p.getY(i) + 0.05 * (1 - v) * (1 - edge), z * k);
  }
  g.computeVertexNormals();
};
const lathe = (pts: [number, number][], seg: number) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); g.computeVertexNormals(); return fixSeam(g, seg, pts.length); };
/** LatheGeometry duplicates the seam column; average normals there. */
function fixSeam(g: THREE.BufferGeometry, seg: number, n: number): THREE.BufferGeometry {
  const a = g.getAttribute('normal'); const u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { u.fromBufferAttribute(a, i); v.fromBufferAttribute(a, seg * n + i); u.add(v).normalize(); a.setXYZ(i, u.x, u.y, u.z); a.setXYZ(seg * n + i, u.x, u.y, u.z); }
  return g;
}

/** Every part at a level of detail, untransformed by height/girth. Merge what a look needs, or merge all and hide in a shader. */
export function personParts(lod: PersonLod): PersonPart[] {
  const hi = lod === 'high', mid = lod === 'mid', S = hi ? 28 : mid ? 10 : 6;
  const out: PersonPart[] = [];
  const add = (group: PartGroup, variant: string, slot: Slot, geo: THREE.BufferGeometry, color = 0xffffff) => { out.push({ group, variant, slot, color, geo }); };
  const ring = (ys: number[], grow: number): [number, number][] => ys.map((y) => [Math.max(0.0005, bodyRadius(y) + grow), y]);
  const HEM = 0.98;
  // body: skin head, coat with rolled hem and collar
  add('body', '', 'skin', lathe(ring(hi ? [0.94, 1.05, 1.15, 1.215, 1.29, 1.36, 1.42, 1.465, 1.49, 1.5] : mid ? [0.94, 1.2, 1.34, 1.45, 1.5] : [0.94, 1.25, 1.42, 1.5], 0), S));
  if (hi) {
    add('body', '', 'cloth', lathe([[0.02, 0.1], [0.27, 0.1], [0.335, 0.12], [0.35, 0.17], ...ring([0.32, 0.5, 0.68, 0.84], 0.018), [bodyRadius(0.95) + 0.024, 0.95], [bodyRadius(HEM) + 0.012, HEM], [bodyRadius(HEM) - 0.02, HEM + 0.005]], S));
    add('body', '', 'trim', torus(bodyRadius(0.97) + 0.008, 0.032, 6, S, xf(0, 0.97, 0, 0, Math.PI / 2)));
  } else add('body', '', 'cloth', lathe(mid ? [[0.24, 0.08], [0.345, 0.16], [0.35, 0.55], [0.31, HEM], [0.27, HEM + 0.01]] : [[0.27, 0.05], [0.35, 0.5], [0.3, HEM]], S));
  if (!lod.startsWith('low')) for (const s of [1, -1]) add('body', '', 'fixed', sphere(0.105, hi ? 10 : 6, hi ? 7 : 4, xf(0.14 * s, 0.055, 0.06, 0, 0, 0, 0.95, 0.62, 1.45)), PAL.woodDark);
  // face
  const eyeY = 1.2, eyeZ = bodyRadius(eyeY) - 0.03;
  if (hi) {
    for (const s of [1, -1]) {
      add('body', '', 'fixed', sphere(0.082, 14, 10, xf(0.093 * s, eyeY, eyeZ, 0, 0, 0, 1, 1.08, 0.72)), 0xfffdf6);
      add('body', '', 'fixed', sphere(0.04, 10, 7, xf(0.093 * s - 0.012 * s + 0.008, eyeY - 0.012 * s, eyeZ + 0.048, 0, 0, 0, 1, 1.05, 0.45)), PAL.ink);
      add('body', '', 'hair', box(0.1, 0.022, 0.03, 0.01, xf(0.098 * s, eyeY + 0.12, eyeZ + 0.02, 0.28 * s, 0, -0.12 * s)));
    }
    add('body', '', 'skin', sphere(0.042, 8, 6, xf(0, eyeY - 0.075, eyeZ + 0.045)), 0xf0d8cc);
    const mouth = new THREE.TorusGeometry(0.05, 0.011, 5, 8, Math.PI * 0.8); mouth.applyMatrix4(xf(0, eyeY - 0.115, eyeZ + 0.035, 0, -0.12, Math.PI * 1.1)); add('body', '', 'fixed', mouth, 0x5a2a26);
    for (const s of [1, -1]) add('body', '', 'skin', sphere(0.05, 8, 6, xf(0.283 * s, eyeY - 0.02, 0, 0, 0, 0, 0.55, 1.1, 0.9)));
  } else if (mid) for (const s of [1, -1]) {
    add('body', '', 'fixed', sphere(0.08, 6, 4, xf(0.093 * s, eyeY, eyeZ, 0, 0, 0, 1, 1.1, 0.7)), 0xfffdf6);
    add('body', '', 'fixed', box(0.055, 0.07, 0.03, 0.012, xf(0.088 * s, eyeY, eyeZ + 0.05)), PAL.ink);
  } else { const e = new THREE.PlaneGeometry(0.3, 0.13); e.applyMatrix4(xf(0, eyeY, eyeZ + 0.075)); add('body', '', 'fixed', e, 0xf4f0e6); }
  // hands
  if (lod !== 'low') for (const s of [1, -1] as const) { const g = hand(hi, s); g.applyMatrix4(xf(HAND_REST.x * s, HAND_REST.y, HAND_REST.z)); add(s > 0 ? 'handL' : 'handR', '', 'skin', g); }

  const W = hi ? 24 : mid ? 8 : 5, top = 1.5, HR = 0.285, hc = top - HR; // head centre height
  // hair: shells slightly larger than the skull
  const cap = (r: number, arc: number, tilt: number, dy = 0) => dome(HR + r, W, hi ? 7 : mid ? 4 : 2, arc, xf(0, hc + dy, 0, 0, tilt));
  add('hair', 'short', 'hair', cap(0.022, 1.32, -0.42));
  add('hair', 'bob', 'hair', cap(0.034, 1.5, -0.5));
  if (lod !== 'low') { const b = new THREE.CylinderGeometry(HR, HR, 0.32, hi ? W + 6 : W, hi ? 5 : 2, true, Math.PI * 0.5 - 0.47, Math.PI + 0.94); tuck(b, HR, 0.32); b.applyMatrix4(xf(0, hc - 0.08, 0)); add('hair', 'bob', 'hair', b); }
  add('hair', 'bun', 'hair', cap(0.02, 1.36, -0.5)); add('hair', 'bun', 'hair', sphere(0.12, hi ? 10 : 6, hi ? 8 : 4, xf(0, top + 0.05, -0.1)));
  if (lod !== 'low') for (let i = 0; i < (hi ? 6 : 3); i++) { const a = -0.5 + (i / (hi ? 5 : 2)) * 1.9; add('hair', 'mohawk', 'hair', box(0.07, 0.2, 0.15, 0.03, new THREE.Matrix4().multiplyMatrices(xf(0, hc, 0, 0, -a + 0.35), xf(0, HR + 0.07, 0)))); }
  else add('hair', 'mohawk', 'hair', box(0.07, 0.2, 0.4, 0.03, xf(0, top + 0.05, 0)));
  add('hair', 'curls', 'hair', cap(0.02, 1.3, -0.45));
  if (lod !== 'low') { const n = hi ? 13 : 6; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, back = Math.cos(a) < 0.35; const y = i % 2 ? 0.2 : 0.1; add('hair', 'curls', 'hair', sphere(0.095, hi ? 7 : 5, hi ? 5 : 3, xf(Math.sin(a) * 0.25, hc + (back ? y - 0.02 : 0.215), Math.cos(a) * 0.24 - 0.02))); } }
  add('hair', 'fringe', 'hair', cap(0.024, 1.3, -0.3)); if (lod !== 'low') add('hair', 'fringe', 'hair', box(0.34, 0.09, 0.08, 0.035, xf(0.02, hc + 0.185, 0.225, 0, -0.5, 0.12)));

  // hats sit on y = 1.4
  const hy = 1.4;
  add('hat', 'bowler', 'hat', dome(0.27, W, hi ? 7 : 3, 1.6, xf(0, hy + 0.01, 0, 0, 0, 0, 1, 0.98, 1))); add('hat', 'bowler', 'hat', cyl(0.4, 0.39, 0.035, W, xf(0, hy + 0.01, 0, 0, 0, 0, 0.94, 1, 1)));
  add('hat', 'cap', 'hat', dome(0.3, W, hi ? 6 : 3, 1.5, xf(0, hy - 0.06, 0, 0, 0, 0, 1, 0.92, 1))); add('hat', 'cap', 'hat', cyl(0.2, 0.2, 0.03, W, xf(0, hy - 0.04, 0.26, 0, 0.16, 0, 1, 1, 0.95)));
  add('hat', 'beanie', 'hat', dome(0.307, W, hi ? 6 : 3, 1.52, xf(0, hy - 0.08, 0, 0, 0, 0, 1, 1.08, 1)));
  add('hat', 'sunhat', 'hat', dome(0.28, W, hi ? 6 : 3, 1.5, xf(0, hy - 0.02, 0, 0, 0, 0, 1, 0.86, 1))); add('hat', 'sunhat', 'hat', cyl(0.46, 0.53, 0.05, W, xf(0, hy - 0.01, 0)));
  add('hat', 'top', 'hat', cyl(0.265, 0.24, 0.36, W, xf(0, hy + 0.2, 0))); add('hat', 'top', 'hat', cyl(0.4, 0.4, 0.035, W, xf(0, hy + 0.02, 0)));
  add('hat', 'visor', 'hat', cyl(0.3, 0.3, 0.075, W, xf(0, hy - 0.05, 0, 0, 0.05))); add('hat', 'visor', 'hat', cyl(0.23, 0.23, 0.028, W, xf(0, hy - 0.06, 0.24, 0, 0.2)));
  add('hat', 'propeller', 'hat', dome(0.303, W, hi ? 6 : 3, 1.5, xf(0, hy - 0.06, 0, 0, 0, 0, 1, 0.9, 1)));
  if (lod !== 'low') {
    add('hat', 'bowler', 'fixed', cyl(0.278, 0.281, 0.055, W, xf(0, hy + 0.055, 0)), PAL.ink); add('hat', 'top', 'fixed', cyl(0.251, 0.248, 0.07, W, xf(0, hy + 0.075, 0)), PAL.stampRed);
    add('hat', 'sunhat', 'trim', cyl(0.284, 0.289, 0.06, W, xf(0, hy + 0.04, 0))); add('hat', 'beanie', 'trim', sphere(0.075, hi ? 8 : 5, hi ? 6 : 3, xf(0, hy + 0.27, 0))); add('hat', 'beanie', 'trim', torus(0.295, 0.036, hi ? 6 : 4, W, xf(0, hy - 0.07, 0, 0, Math.PI / 2)));
    add('hat', 'propeller', 'fixed', cyl(0.015, 0.015, 0.1, 5, xf(0, hy + 0.25, 0)), PAL.brass); add('hat', 'propeller', 'fixed', box(0.4, 0.018, 0.06, 0.008, xf(0, hy + 0.3, 0, 0.5)), PAL.stampRed);
    for (const s of [1, -1]) {
      add('glasses', 'round', 'fixed', torus(0.092, 0.012, hi ? 5 : 3, hi ? 14 : 8, xf(0.095 * s, eyeY, eyeZ + 0.07, 0.12 * s)), PAL.ink);
      if (hi) { add('glasses', 'round', 'fixed', box(0.012, 0.014, 0.3, 0.004, xf(0.24 * s, eyeY + 0.01, 0.14, -0.38 * s)), PAL.ink); add('glasses', 'square', 'fixed', box(0.012, 0.018, 0.3, 0.004, xf(0.24 * s, eyeY + 0.03, 0.14, -0.38 * s)), PAL.stampRed); }
      const f = new THREE.TorusGeometry(0.108, 0.015, 4, 4); f.applyMatrix4(new THREE.Matrix4().multiplyMatrices(xf(0.097 * s, eyeY, eyeZ + 0.07, 0.12 * s), xf(0, 0, 0, 0, 0, Math.PI / 4))); add('glasses', 'square', 'fixed', f, PAL.stampRed);
    }
    add('glasses', 'round', 'fixed', box(0.05, 0.014, 0.014, 0.004, xf(0, eyeY + 0.01, eyeZ + 0.08)), PAL.ink);
  }
  // bags
  add('bag', 'backpack', 'bag', box(0.4, 0.48, 0.2, 0.08, xf(0, 0.68, -0.41)));
  add('bag', 'briefcase', 'bag', box(0.1, 0.28, 0.42, 0.035, xf(-HAND_REST.x - 0.02, 0.44, 0.1)));
  add('bag', 'satchel', 'bag', box(0.13, 0.24, 0.32, 0.045, xf(0.4, 0.4, -0.04)));
  if (lod !== 'low') {
    add('bag', 'backpack', 'trim', box(0.28, 0.2, 0.08, 0.035, xf(0, 0.57, -0.52))); add('bag', 'briefcase', 'fixed', box(0.03, 0.05, 0.14, 0.012, xf(-HAND_REST.x - 0.02, 0.6, 0.1)), PAL.brass);
    const strap = torus(0.375, 0.02, 4, hi ? 18 : 10, new THREE.Matrix4().multiplyMatrices(xf(0, 0.72, 0, 0, 0, -0.72), xf(0, 0, 0, 0, Math.PI / 2, 0, 1.12, 1, 1))); add('bag', 'satchel', 'bag', strap, 0xd0c0b0);
    // outfits
    const front = (y: number) => bodyRadius(y) + 0.022;
    for (let i = 0; i < 3; i++) { const y = 0.84 - i * 0.17; add('outfit', 'buttons', 'trim', sphere(0.032, hi ? 7 : 5, hi ? 5 : 3, xf(0, y, front(y), 0, 0, 0, 1, 1, 0.5))); }
    add('outfit', 'tie', 'trim', box(0.09, 0.08, 0.05, 0.02, xf(0, 0.92, front(0.92) + 0.01))); add('outfit', 'tie', 'trim', box(0.12, 0.36, 0.035, 0.015, xf(0, 0.71, front(0.71) + 0.004, 0, -0.06)));
    add('outfit', 'scarf', 'trim', torus(0.31, 0.06, hi ? 7 : 4, W, xf(0, 0.99, 0, 0, Math.PI / 2))); add('outfit', 'scarf', 'trim', box(0.12, 0.34, 0.055, 0.02, xf(0.12, 0.79, front(0.8), 0.3)));
    const ap = new THREE.CylinderGeometry(0.352, 0.366, 0.55, hi ? 10 : 5, 1, true, -0.95, 1.9); ap.applyMatrix4(xf(0, 0.5, 0)); add('outfit', 'apron', 'trim', ap);
    add('outfit', 'plain', 'trim', cyl(0.357, 0.358, 0.08, W, xf(0, 0.24, 0)));
  }
  return out;
}
function hand(hi: boolean, s: 1 | -1): THREE.BufferGeometry {
  const b = new GeoBuilder(); b.add(sphere(0.088, hi ? 10 : 6, hi ? 8 : 4, xf(0, 0, 0, 0, 0, 0, 0.8, 1.08, 1)), 0xffffff);
  if (hi) b.add(sphere(0.036, 7, 5, xf(-0.045 * s, 0.03, 0.065, 0, 0, 0, 1, 1, 1.4)), 0xffffff);
  return b.build();
}

const slotColor = (l: PersonLook, s: Slot): number => (s === 'skin' ? l.skin : s === 'cloth' ? l.cloth : s === 'trim' ? l.trim : s === 'hair' ? l.hairColor : s === 'hat' ? l.hatColor : s === 'bag' ? l.bagColor : 0xffffff);
/** Is this part visible for a look? Hair hides under most hats except long styles. */
export function partVisible(l: PersonLook, p: PersonPart): boolean {
  if (p.group === 'body' || p.group === 'handL' || p.group === 'handR') return true;
  if (p.group === 'hair' && l.hat !== 'none' && l.hat !== 'visor') return p.variant === 'bob' ? l.hair === 'bob' || l.hair === 'curls' : p.variant === 'short' && l.hair !== 'bald' && l.hair !== 'bob' && l.hair !== 'curls';
  return l[p.group] === p.variant;
}
const cache = new Map<PersonLod, PersonPart[]>();
const parts = (l: PersonLod) => { let p = cache.get(l); if (!p) cache.set(l, (p = personParts(l))); return p; };
const _c = new THREE.Color();
function assemble(look: PersonLook, lod: PersonLod, want: (g: PartGroup) => boolean): THREE.BufferGeometry {
  const b = new GeoBuilder(), m = xf(0, 0, 0, 0, 0, 0, look.height * look.girth, look.height, look.height * look.girth);
  for (const p of parts(lod)) if (want(p.group) && partVisible(look, p)) {
    const c = new THREE.Color(p.color).multiply(_c.set(slotColor(look, p.slot))), lo = c.clone().multiplyScalar(0.74);
    // baked contact shading: a touch darker towards the feet
    b.add(p.geo, (v) => _c.copy(lo).lerp(c, THREE.MathUtils.smoothstep(v.y, 0.02, 0.6)), m);
  }
  return b.build();
}
export function createPersonGeometry(look: PersonLook, lod: PersonLod = 'high', opts: { hands?: boolean } = {}): THREE.BufferGeometry {
  const h = opts.hands ?? true; return assemble(look, lod, (g) => h || (g !== 'handL' && g !== 'handR'));
}
/** side 1 = the person's left (+X), -1 = right. Centred on the palm. */
export function createHandGeometry(look: PersonLook, side: 1 | -1): THREE.BufferGeometry {
  const g = hand(true, side), col = new THREE.Color(look.skin), a = g.getAttribute('color'); for (let i = 0; i < a.count; i++) a.setXYZ(i, col.r, col.g, col.b);
  g.scale(look.height, look.height, look.height); return g;
}
export function personMaterial(): THREE.MeshStandardMaterial { return surface('matte'); }

export interface Person { group: THREE.Group; body: THREE.Mesh; handL: THREE.Mesh; handR: THREE.Mesh; look: PersonLook; dispose(): void }
export function createPerson(look: PersonLook, opts: { detail?: PersonLod } = {}): Person {
  const mk = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, personMaterial()); m.castShadow = m.receiveShadow = true; return m; };
  const group = new THREE.Group(), body = mk(createPersonGeometry(look, opts.detail ?? 'high', { hands: false })), handL = mk(createHandGeometry(look, 1)), handR = mk(createHandGeometry(look, -1));
  const k = look.height, w = look.height * look.girth; handL.position.set(HAND_REST.x * w, HAND_REST.y * k, HAND_REST.z * k); handR.position.set(-HAND_REST.x * w, HAND_REST.y * k, HAND_REST.z * k);
  group.add(body, handL, handR);
  return { group, body, handL, handR, look, dispose: () => { for (const m of [body, handL, handR]) m.geometry.dispose(); } };
}
