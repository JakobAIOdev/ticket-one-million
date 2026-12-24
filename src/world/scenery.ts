/** Trees, hedges, furniture and monuments around the site, merged or instanced per side so that whole sides cull away. */
import * as THREE from 'three';
import type { WorldDeps } from './index';
import { GeoBuilder, WORLD_UNIFORMS, makeCollider, rng, surface, xf, type Collider, type Part, type Surface } from './kit';
import { formBed } from './landFormBed';
import { createWater, fountainStone } from './landFountain';
import { FOUNTAIN } from './landLayout';
import { createPigeons } from './landPigeons';
import { sitePlan, type Item, type Kind } from './landPlan';
import { cone, pollard, poplar, stampTree, tallHedge, withLod } from './landPlants';
import { bandstand, bench, bigStamp, bikes, bin, bollard, flag, kiosk, lamp, pen, planter, stack, statue, type Sinks } from './landProps';

const PLANTS: Partial<Record<Kind, (seed: number) => THREE.BufferGeometry>> = { pollard, poplar, cone, stampTree, hedge: tallHedge };
/** Dropped on 'low'. */
const SMALL = new Set<Kind>(['bin', 'bollard', 'bikes', 'planter']);
const side = (i: Item): number => (i.z > 52 ? 0 : i.z < -57 ? (i.z < -165 ? 4 : 3) : i.x < 0 ? 1 : 2);

export function createScenery(d: WorldDeps): Part {
  const group = new THREE.Group(), geos: THREE.BufferGeometry[] = [], instanced: THREE.InstancedMesh[] = [], small: THREE.Object3D[] = [], plan = sitePlan(); group.name = 'scenery';
  const mesh = (b: GeoBuilder, kind: Surface, cast: boolean, isSmall: boolean) => { if (!b.triangles) return; const g = b.build(), m = new THREE.Mesh(g, surface(kind)); m.castShadow = cast; m.receiveShadow = kind !== 'glow'; m.matrixAutoUpdate = false; geos.push(g); group.add(m); if (isSmall) small.push(m); };
  const sinks = (): Sinks => ({ stone: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder(), leaf: new GeoBuilder() });

  for (let s = 0; s < 5; s++) { const big = sinks(), tiny = sinks(); let n = 0;
    for (const i of plan) { if (side(i) !== s) continue; n++; const m = xf(i.x, 0, i.z, i.ry, 0, 0, i.s), p = pen(SMALL.has(i.k) ? tiny : big, m);
      switch (i.k) {
        case 'bench': bench(p); break; case 'lamp': lamp(p); break; case 'bin': bin(p, n); break; case 'planter': planter(p, n); break; case 'bollard': bollard(p); break; case 'bikes': bikes(p, n); break;
        case 'flag': flag(p, Number(i.id)); break; case 'kiosk': kiosk(p, i.id); break; case 'statue': statue(p); break; case 'bandstand': bandstand(p); break; case 'stack': stack(p); break; case 'bigStamp': bigStamp(p); break;
        case 'fountain': fountainStone(p); break; case 'formBed': formBed(big.leaf, big.stone, xf(i.x, 0, i.z), i.s, Number(i.id)); break; default: } }
    mesh(big.stone, 'concrete', true, false); mesh(big.metal, 'metal', s === 0, false); mesh(big.glow, 'glow', false, false); mesh(big.leaf, 'foliage', s !== 3, false);
    mesh(tiny.stone, 'matte', false, true); mesh(tiny.metal, 'metal', false, true); mesh(tiny.leaf, 'foliage', false, true);
    // plants: one instanced mesh per species and side
    for (const [k, make] of Object.entries(PLANTS) as [Kind, (seed: number) => THREE.BufferGeometry][]) {
      const list = plan.filter((i) => i.k === k && side(i) === s); if (!list.length) continue;
      const g = plantGeo(k, s > 2 ? 0.45 : k === 'hedge' ? 0.8 : 1, make, geos), im = new THREE.InstancedMesh(g, surface('foliage'), list.length), r = rng(s * 71 + k.length), c = new THREE.Color();
      list.forEach((i, n2) => { im.setMatrixAt(n2, xf(i.x, 0, i.z, i.ry, 0, 0, i.s, i.s * (k === 'poplar' ? 0.86 + r() * 0.42 : 0.94 + r() * 0.12), i.s)); const w = r(); im.setColorAt(n2, k === 'hedge' ? c.setRGB(0.96, 0.98, 0.95) : c.setRGB(0.88 + w * 0.26, 0.93 + r() * 0.12, 0.80 + (1 - w) * 0.25)); });
      im.castShadow = k !== 'hedge'; im.receiveShadow = true; im.computeBoundingSphere(); im.name = `${k}${s}`; instanced.push(im); group.add(im);
    }
  }
  for (const o of group.children) if (o.castShadow) tightShadow(o as THREE.Mesh);
  const water = createWater(FOUNTAIN.x, FOUNTAIN.z); group.add(water.mesh);
  const pigeons = createPigeons([[7.5, 60.5, 3.6], [-94, 2, 2.6], [96, 2, 2.6]], 9); group.add(pigeons.mesh);

  const R: Partial<Record<Kind, number>> = { pollard: 0.4, poplar: 0.45, cone: 0.95, stampTree: 1.0, lamp: 0.35, bin: 0.4, bollard: 0.22, flag: 0.5, fountain: 8.25 }, B: Partial<Record<Kind, [number, number]>> = { bench: [1.2, 0.4], planter: [1.0, 0.6], bikes: [2.1, 0.8], kiosk: [2.2, 1.8], statue: [2.8, 2.8], stack: [4.7, 4.7], bigStamp: [4.9, 4.9] };
  const col: Collider[] = plan.flatMap((i): Collider[] => {
    const r = R[i.k], b = B[i.k]; if (r) return [{ kind: 'circle', x: i.x, z: i.z, r: r * i.s }]; if (b) return [{ kind: 'box', x: i.x, z: i.z, hw: b[0], hd: b[1], ry: i.ry }];
    if (i.k === 'formBed') return [{ kind: 'box', x: i.x, z: i.z, hw: 6.8 * i.s, hd: 8.8 * i.s, ry: 0 }]; if (i.k === 'bandstand') return [{ kind: 'circle', x: i.x, z: i.z, r: 5.9 }]; return []; });
  const push = makeCollider(col); let q = d.ctx.quality; for (const o of small) o.visible = q !== 'low';
  return {
    group,
    update(dt, cam) { pigeons.update(dt, cam, WORLD_UNIFORMS.uTime.value); if (d.ctx.quality !== q) { q = d.ctx.quality; for (const o of small) o.visible = q !== 'low'; d.lighting.invalidate(); } if (q === 'low') pigeons.mesh.visible = false; },
    collide: push,
    dispose() { for (const g of geos) g.dispose(); for (const i of instanced) i.dispose(); water.dispose(); pigeons.dispose(); plantCache.clear(); },
  };
}
/** Whole sides are big; test their real box against the shadow camera, the default sphere would let nearly all of them through. */
function tightShadow(o: THREE.Mesh): void {
  const box = new THREE.Box3(), f = new THREE.Frustum(), pm = new THREE.Matrix4(), inst = o as THREE.InstancedMesh; let count = -1, skipped = false;
  if (inst.isInstancedMesh) inst.computeBoundingBox(); box.copy(inst.isInstancedMesh ? inst.boundingBox! : o.geometry.boundingBox!);
  o.onBeforeShadow = (_r, _o, _c, cam) => { f.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (f.intersectsBox(box)) return; skipped = true; if (inst.isInstancedMesh) { count = inst.count; inst.count = 0; } else o.geometry.setDrawRange(0, -1); };
  o.onAfterShadow = () => { if (!skipped) return; skipped = false; if (inst.isInstancedMesh) inst.count = count; else o.geometry.setDrawRange(0, Infinity); };
}
const plantCache = new Map<string, THREE.BufferGeometry>();
function plantGeo(k: Kind, lod: number, make: (seed: number) => THREE.BufferGeometry, geos: THREE.BufferGeometry[]): THREE.BufferGeometry { let g = plantCache.get(k + lod); if (!g) { g = withLod(lod, () => make(k.length * 17 + 3)); plantCache.set(k + lod, g); geos.push(g); } return g; }
