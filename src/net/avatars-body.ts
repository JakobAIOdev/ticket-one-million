import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { GLASSES, HAIR_COLORS, personParts, type PersonPart } from '@/crowd/person';
import { ellipsoid, lathe, merge, paint, vertexMat } from '@/player/kit/geo';

/**
 * Colleague body: the shared people kit plus an official's peaked cap, merged into ONE skinned mesh so that
 * head, feet, eyes and pupils move with a single draw call. Faces +Z like the people kit.
 */
const NECK = 0.97, EYE_Y = 1.2;
const enum B { Root, Head, FootL, FootR, Eyes, Pupils }
const PIVOT: readonly (readonly [number, number, number])[] = [[0, 0, 0], [0, NECK, 0], [0.133, 0.055, 0.06], [-0.133, 0.055, 0.06], [0, EYE_Y, 0.25], [0, EYE_Y, 0.25]];

export interface Look { color: number; skin: number; hair: 'short' | 'bald'; hairColor: number; glasses: (typeof GLASSES)[number]; outfit: 'tie' | 'buttons'; moustache: boolean }

/** Deterministic look per player, so everyone sees the same colleague. */
export function lookFor(id: string, color: number): Look {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const pick = (n: number): number => { h = Math.imul(h ^ (h >>> 13), 1540483477); return ((h ^ (h >>> 15)) >>> 0) % n; };
  return {
    color, skin: PAL.skin[pick(PAL.skin.length)]!, hair: pick(5) ? 'short' : 'bald', hairColor: HAIR_COLORS[pick(HAIR_COLORS.length)]!,
    glasses: (['none', 'none', 'round', 'square'] as const)[pick(4)]!, outfit: pick(2) ? 'tie' : 'buttons', moustache: pick(3) === 0,
  };
}

function cap(color: number): THREE.BufferGeometry[] {
  const front = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    // Raise the front of the crown: that is what makes it an official's cap.
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.max(0, p.getY(i) - 1.43) * p.getZ(i) * 2.1);
    g.computeVertexNormals();
    return g;
  };
  const badge = ellipsoid(0.043, 0.05, 0.014, 0, 1.445, 0.318, 14).applyMatrix4(new THREE.Matrix4());
  const visor = ellipsoid(0.245, 0.022, 0.2, 0, 0, 0, 24).rotateX(0.36).translate(0, 1.348, 0.215);
  const cord = new THREE.TorusGeometry(0.297, 0.011, 8, 24, Math.PI * 0.8).rotateZ(Math.PI * 0.1).rotateX(Math.PI / 2 + 0.05).translate(0, 1.378, 0.008);
  return [
    paint(front(lathe([[0.28, 1.42], [0.3, 1.43], [0.385, 1.5], [0.37, 1.55], [0.2, 1.585], [0, 1.59]], 0.03, 32)), tint(color, 0.04)),
    paint(lathe([[0.27, 1.35], [0.296, 1.35], [0.299, 1.435], [0.28, 1.44]], 0.008, 32), PAL.officeBlueDark),
    paint(visor, PAL.ink), paint(cord, PAL.gold), paint(badge, PAL.gold),
  ];
}

export interface Body { mesh: THREE.SkinnedMesh; head: THREE.Bone; footL: THREE.Bone; footR: THREE.Bone; eyes: THREE.Bone; pupils: THREE.Bone; dispose(): void }

let parts: PersonPart[] | null = null;
export function createBody(look: Look): Body {
  parts ??= personParts('high');
  const geos: THREE.BufferGeometry[] = [], bones: number[] = [];
  const push = (g: THREE.BufferGeometry, bone: number): void => {
    const n = g.index ? g.toNonIndexed() : g;
    if (n !== g) g.dispose();
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') n.deleteAttribute(k);
    geos.push(n); bones.push(bone);
  };
  const c = new THREE.Color();
  const slot = { fixed: 0xffffff, skin: look.skin, cloth: look.color, trim: PAL.paper, hair: look.hairColor, hat: look.color, bag: PAL.wood } as const;
  for (const p of parts) {
    const shown = p.group === 'body' || (p.group === 'hair' && p.variant === look.hair) || (p.group === 'glasses' && p.variant === look.glasses) || (p.group === 'outfit' && p.variant === look.outfit);
    if (!shown) continue;
    let bone: B = B.Root;
    if (p.group === 'body' && p.slot === 'fixed') {
      if (p.color === PAL.woodDark) { p.geo.computeBoundingBox(); bone = p.geo.boundingBox!.max.x > 0.1 ? B.FootL : B.FootR; }
      else if (p.color === 0xfffdf6) bone = B.Eyes;
      else if (p.color === PAL.ink) bone = B.Pupils;
      else bone = B.Head;
    } else if (p.group === 'hair' || p.group === 'glasses') bone = B.Head;
    c.set(p.color).multiply(new THREE.Color(slot[p.slot]));
    if (p.group === 'outfit' && look.outfit === 'tie') c.set(PAL.officeBlueDark);
    const g = p.geo.clone();
    if (p.group === 'outfit' && look.outfit === 'tie') g.translate(0, 0, -0.022); // lies on the coat
    push(paint(g, c), bone);
  }
  for (const g of cap(look.color)) push(g, B.Head);
  if (look.moustache) for (const s of [1, -1]) push(paint(ellipsoid(0.062, 0.026, 0.03, 0, 0, 0, 12).rotateZ(-0.35 * s).translate(0.048 * s, 1.092, 0.302), look.hairColor), B.Head);

  const counts = geos.map((g) => g.getAttribute('position').count);
  const g = merge(geos);
  const pos = g.getAttribute('position'), col = g.getAttribute('color'), n = pos.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  let v = 0;
  counts.forEach((count, k) => {
    for (let e = v + count; v < e; v++) {
      const y = pos.getY(v);
      if (bones[k] === B.Root) {
        const w = THREE.MathUtils.smoothstep(y, 1.0, 1.1);
        si[v * 4 + 1] = B.Head; sw[v * 4] = 1 - w; sw[v * 4 + 1] = w;
        // Baked contact shade towards the hem.
        const s = 0.76 + 0.24 * THREE.MathUtils.smoothstep(y, 0.05, 0.6);
        col.setXYZ(v, col.getX(v) * s, col.getY(v) * s, col.getZ(v) * s);
      } else { si[v * 4] = bones[k]!; sw[v * 4] = 1; }
    }
  });
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const mesh = new THREE.SkinnedMesh(g, vertexMat());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.boundingSphere = g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0), 1.15);
  const b = PIVOT.map(() => new THREE.Bone());
  const attach = (i: B, parent: B): void => { const p = PIVOT[i]!, q = PIVOT[parent]!; b[i]!.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); b[parent]!.add(b[i]!); };
  attach(B.Head, B.Root); attach(B.FootL, B.Root); attach(B.FootR, B.Root); attach(B.Eyes, B.Head); attach(B.Pupils, B.Head);
  mesh.add(b[B.Root]!); mesh.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(b); mesh.bind(skeleton);
  return {
    mesh, head: b[B.Head]!, footL: b[B.FootL]!, footR: b[B.FootR]!, eyes: b[B.Eyes]!, pupils: b[B.Pupils]!,
    dispose() { mesh.removeFromParent(); g.dispose(); skeleton.dispose(); },
  };
}
