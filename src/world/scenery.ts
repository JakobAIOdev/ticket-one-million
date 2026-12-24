/** Trees, hedges, furniture and monuments around the site, merged or instanced per side so that whole sides cull away. */
import * as THREE from 'three';
import type { WorldDeps } from './index';
import { GeoBuilder, WORLD_UNIFORMS, makeCollider, surface, xf, type Collider, type Part, type Surface } from './kit';
import { formBed } from './landFormBed';
import { createForest, tightCull } from './landForest';
import { createWater, fountainStone } from './landFountain';
import { FOUNTAIN } from './landLayout';
import { createPigeons } from './landPigeons';
import { sitePlan, type Item, type Kind } from './landPlan';
import { bandstand, bench, bigStamp, bikes, bin, bollard, flag, kiosk, lamp, pen, planter, stack, statue, type Sinks } from './landProps';

/** Dropped on 'low'. */
const SMALL = new Set<Kind>(['bin', 'bollard', 'bikes', 'planter']);
const side = (i: Item): number => (i.z > 52 ? 0 : i.z < -57 ? (i.z < -165 ? 4 : 3) : i.x < 0 ? 1 : 2);

export function createScenery(d: WorldDeps): Part {
  const group = new THREE.Group(), geos: THREE.BufferGeometry[] = [], small: THREE.Object3D[] = [], plan = sitePlan(); group.name = 'scenery';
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
  }
  for (const o of group.children) tightCull(o as THREE.Mesh, d.ctx.camera);
  const forest = createForest(plan, d.ctx.camera); group.add(forest.group);
  const water = createWater(FOUNTAIN.x, FOUNTAIN.z); group.add(water.mesh);
  const pigeons = createPigeons([[7.5, 60.5, 3.6], [-94, 2, 2.6], [96, 2, 2.6]], 9); group.add(pigeons.mesh);

  const R: Partial<Record<Kind, number>> = { pollard: 0.4, poplar: 0.45, cone: 0.95, stampTree: 1.0, lamp: 0.35, bin: 0.4, bollard: 0.22, flag: 0.5, fountain: 8.25 }, B: Partial<Record<Kind, [number, number]>> = { bench: [1.2, 0.4], planter: [1.0, 0.6], bikes: [2.1, 0.8], kiosk: [2.2, 1.8], statue: [2.8, 2.8], stack: [4.7, 4.7], bigStamp: [4.9, 4.9] };
  const col: Collider[] = plan.flatMap((i): Collider[] => {
    const r = R[i.k], b = B[i.k]; if (r) return [{ kind: 'circle', x: i.x, z: i.z, r: r * i.s }]; if (b) return [{ kind: 'box', x: i.x, z: i.z, hw: b[0], hd: b[1], ry: i.ry }];
    if (i.k === 'formBed') return [{ kind: 'box', x: i.x, z: i.z, hw: 6.8 * i.s, hd: 8.8 * i.s, ry: 0 }]; if (i.k === 'bandstand') return [{ kind: 'circle', x: i.x, z: i.z, r: 5.9 }]; return []; });
  const push = makeCollider(col); let q = d.ctx.quality; for (const o of small) o.visible = q !== 'low';
  return {
    group,
    update(dt, cam) { forest.update(d.ctx.quality, d.lighting.sun); pigeons.update(dt, cam, WORLD_UNIFORMS.uTime.value); if (d.ctx.quality !== q) { q = d.ctx.quality; for (const o of small) o.visible = q !== 'low'; d.lighting.invalidate(); } if (q === 'low') pigeons.mesh.visible = false; },
    collide: push,
    dispose() { for (const g of geos) g.dispose(); water.dispose(); pigeons.dispose(); forest.dispose(); },
  };
}
