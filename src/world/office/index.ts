/** The Office of Everything: a spiral tower whose ramp follows spiralPoint() exactly, with Counter 1 at the top. */
import * as THREE from 'three';
import { OFFICE } from '@/shared/types';
import { SPIRAL } from '@/shared/queuePath';
import type { WorldDeps } from '../index';
import { GeoBuilder, makeCollider, surface, type Collider, type Part } from '../kit';
import { Layers, facadeMaterial } from './build';
import { createDigits } from './display';
import { buildFacade } from './facade';
import { BOARD, buildBoard, buildCrown, buildFiles, buildGate, buildTubes } from './landmarks';
import { createLive } from './live';
import { GATE, officeCollide, officeHeight } from './maths';
import { R, Signs } from './signs';

export { COUNTER_1 } from './landmarks';

export function createOffice(d: WorldDeps): Part {
  const group = new THREE.Group(); group.name = 'office';
  const L = new Layers(), signs = new Signs(), spots = buildFacade(L), own: THREE.BufferGeometry[] = [];
  buildGate(L, signs); const face = buildBoard(L, signs); buildCrown(L, signs, spots);
  const colliders: Collider[] = buildFiles(L, signs, spots);
  for (const s of [-1, 1]) for (const x of GATE.columns) colliders.push({ kind: 'circle', x: s * x, z: GATE.z, r: GATE.columnR });
  const tubeGeo: THREE.BufferGeometry[] = [], tubes = buildTubes(L, tubeGeo);
  spots.banners.forEach((m, i) => signs.add(m, R.banner, { ay: 1, sway: 0.35, seg: 8, phase: i * 1.7 }));
  spots.flags.forEach((m, i) => signs.add(m, R.flag, { ax: 0, sway: 0.5, free: 'x', seg: 8, phase: i * 2.3 }));

  const mesh = (b: GeoBuilder, m: THREE.Material, cast: boolean): THREE.Mesh => { const g = b.build(); own.push(g); const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; group.add(o); return o; };
  const wall = facadeMaterial();
  mesh(L.low, wall, true); mesh(L.mid, wall, true); mesh(L.top, wall, true); mesh(L.detail, surface('matte'), false); mesh(L.metal, surface('metal'), false); mesh(L.glow, surface('glow'), false).receiveShadow = false;
  const T = new GeoBuilder(), glassColor = new THREE.Color(0x9fd6cc); for (const g of tubeGeo) { T.add(g, glassColor); g.dispose(); }
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.55, roughness: 0.12, metalness: 0.1, depthWrite: false }); mesh(T, glass, false);

  const digits = createDigits(BOARD.faceW, BOARD.faceH); digits.mesh.applyMatrix4(face); group.add(digits.mesh);
  const print = signs.build(); group.add(print.mesh);
  const live = createLive(spots, tubes, new THREE.Vector3(OFFICE.x, SPIRAL.y1 + 32.6, OFFICE.z + 9.5)); for (const o of live.objects) group.add(o);
  const solid = makeCollider(colliders);
  d.lighting.invalidate();
  return {
    group,
    update(dt) { digits.show(d.sim.state.remaining, dt); live.update(dt); },
    height: officeHeight,
    collide(p, radius) { solid(p, radius); officeCollide(p, radius); },
    dispose() { for (const g of own) g.dispose(); glass.dispose(); digits.dispose(); print.dispose(); live.dispose(); },
  };
}
