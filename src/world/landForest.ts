/**
 * All plants that repeat. Per species three instanced meshes: detailed and simple crowns for the view (culled and sorted
 * into the two by distance on the CPU) and a cheap stand-in that only casts shadows. Keeps hundreds of trees affordable.
 */
import * as THREE from 'three';
import { rng, surface, xf } from './kit';
import type { Item, Kind } from './landPlan';
import { cone, pollard, poplar, stampTree, tallHedge, withLod } from './landPlants';

const SPECIES: { k: Kind; make: (seed: number) => THREE.BufferGeometry; h: number; r: number; cast: boolean }[] = [
  { k: 'pollard', make: pollard, h: 6.8, r: 3, cast: true }, { k: 'poplar', make: poplar, h: 15, r: 2.2, cast: true }, { k: 'cone', make: cone, h: 4.4, r: 1.2, cast: true },
  { k: 'stampTree', make: stampTree, h: 3.5, r: 1.2, cast: true }, { k: 'hedge', make: tallHedge, h: 3.2, r: 3.2, cast: false } ];
const FAR = { low: 26, medium: 46, high: 85 } as const;

export function createForest(plan: readonly Item[], camera: THREE.PerspectiveCamera) {
  const group = new THREE.Group(); group.name = 'forest'; const dispose: (() => void)[] = [];
  const stands = SPECIES.map((sp) => {
    const list = plan.filter((i) => i.k === sp.k), n = list.length, r = rng(71 + sp.k.length), sph: THREE.Sphere[] = [], mats: THREE.Matrix4[] = [], cols: THREE.Color[] = [];
    for (const i of list) { const tall = i.s * (sp.k === 'poplar' ? 0.86 + r() * 0.42 : 0.94 + r() * 0.12), w = r(); mats.push(xf(i.x, 0, i.z, i.ry, 0, 0, i.s, tall, i.s)); sph.push(new THREE.Sphere(new THREE.Vector3(i.x, (sp.h * tall) / 2, i.z), Math.hypot((sp.h * tall) / 2, sp.r * i.s)));
      cols.push(sp.k === 'hedge' ? new THREE.Color(0.96, 0.98, 0.95) : new THREE.Color(0.88 + w * 0.26, 0.93 + r() * 0.12, 0.80 + (1 - w) * 0.25)); }
    const make = (lod: number, cast: boolean) => { const g = withLod(lod, () => sp.make(sp.k.length * 17 + 3)), m = new THREE.InstancedMesh(g, surface('foliage'), n); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.name = `${sp.k}-${lod}`; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, cols[0] ?? new THREE.Color()); group.add(m); dispose.push(() => { g.dispose(); m.dispose(); }); return m; };
    const near = make(sp.k === 'hedge' ? 2 : 2.6, false), far = make(0.42, false), shade = sp.cast ? make(0.2, true) : null, s = { n, sph, mats, cols, near, far, shade, inNear: 0 };
    if (shade) { // near shadow map: only the first `inNear` instances; far map: all; view: none
      shade.onBeforeShadow = (_r, _o, _c, cam) => { shade.count = (cam as THREE.OrthographicCamera).right < 100 ? s.inNear : n; }; shade.onAfterShadow = () => { shade.count = 0; }; shade.receiveShadow = false; }
    return s; });

  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), wide = new THREE.PerspectiveCamera(), last = new THREE.Matrix4(), box = new THREE.Vector3(); let lastDist = 0, lastSun = 1e9;
  return {
    group,
    /** sun: the near shadow light; quality decides how far detailed crowns go. */
    update(quality: 'low' | 'medium' | 'high', sun: THREE.DirectionalLight): void {
      const dist = FAR[quality]; camera.updateMatrixWorld(); const key = sun.target.position.x * 3 + sun.target.position.z * 7 + sun.target.position.y;
      if (last.equals(camera.matrixWorld) && lastDist === dist && Math.abs(key - lastSun) < 0.01) return; last.copy(camera.matrixWorld); lastDist = dist; lastSun = key;
      wide.fov = Math.min(140, camera.fov + 16); wide.aspect = camera.aspect; wide.near = camera.near; wide.far = camera.far; wide.updateProjectionMatrix(); fr.setFromProjectionMatrix(pm.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse));
      const c = camera.position, sc = sun.shadow.camera, half = sc.right; sun.updateMatrixWorld(); box.copy(sun.position).sub(sun.target.position).normalize();
      for (const s of stands) { let a = 0, b = 0, k = 0;
        for (let i = 0; i < s.n; i++) { const q = s.sph[i]!;
          if (fr.intersectsSphere(q)) { const m = Math.hypot(q.center.x - c.x, q.center.z - c.z, q.center.y - c.y) < dist ? s.near : s.far, j = m === s.near ? a++ : b++; m.setMatrixAt(j, s.mats[i]!); m.setColorAt(j, s.cols[i]!); }
          if (s.shade) { // distance from the axis of the light's prism
            const x = q.center.x - sun.target.position.x, y = q.center.y - sun.target.position.y, z = q.center.z - sun.target.position.z, u = x * box.x + y * box.y + z * box.z, d2 = x * x + y * y + z * z - u * u, lim = half * 1.42 + q.radius; if (d2 < lim * lim) s.shade.setMatrixAt(k++, s.mats[i]!); } }
        s.near.count = a; s.far.count = b; s.near.instanceMatrix.needsUpdate = s.far.instanceMatrix.needsUpdate = true; s.near.instanceColor!.needsUpdate = s.far.instanceColor!.needsUpdate = true;
        if (s.shade) { s.inNear = k; for (let i = 0; i < s.n; i++) { const q = s.sph[i]!, x = q.center.x - sun.target.position.x, y = q.center.y - sun.target.position.y, z = q.center.z - sun.target.position.z, u = x * box.x + y * box.y + z * box.z, lim = half * 1.42 + q.radius; if (x * x + y * y + z * z - u * u >= lim * lim) s.shade.setMatrixAt(k++, s.mats[i]!); } s.shade.instanceMatrix.needsUpdate = true; }
      }
    },
    dispose(): void { for (const f of dispose) f(); },
  };
}

/** Skips a big merged mesh when its real box is outside the view or the shadow camera; the default sphere test lets nearly everything pass. */
export function tightCull(o: THREE.Mesh, camera: THREE.PerspectiveCamera): void {
  const box = o.geometry.boundingBox!, f = new THREE.Frustum(), pm = new THREE.Matrix4(), g = o.geometry; let off = false;
  const test = (cam: THREE.Camera) => { f.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (!f.intersectsBox(box)) { off = true; g.setDrawRange(0, -1); } };
  const back = () => { if (off) { off = false; g.setDrawRange(0, Infinity); } };
  o.onBeforeRender = (_r, _s, cam) => { if (cam === camera) test(cam); }; o.onAfterRender = back; o.onBeforeShadow = (_r, _o, _c, cam) => test(cam); o.onAfterShadow = back;
}
