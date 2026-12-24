/** Pigeons (staff): peck, waddle, and take a short flight when somebody walks through the meeting. */
import * as THREE from 'three';
import { GeoBuilder, bevelBox, rng, surface, xf } from './kit';
import { pigeonParts } from './landProps';

export function createPigeons(flocks: readonly [number, number, number][], each: number) {
  const b = new GeoBuilder(); pigeonParts((w, h, d, c, x, y, z, ry = 0, bv = 0.02) => { b.add(bevelBox(w, h, d, bv), c, xf(x, y, z, ry)); }, (r, c, x, y, z, sy) => { b.add(new THREE.SphereGeometry(r, 7, 5), c, xf(x, y, z, 0, 0, 0, 1, sy, 1)); });
  const n = flocks.length * each, geo = b.build(), mesh = new THREE.InstancedMesh(geo, surface('matte'), n), r = rng(808), o = new THREE.Object3D(); o.rotation.order = 'YXZ'; o.scale.setScalar(1.35);
  mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'pigeons';
  const birds = Array.from({ length: n }, (_, i) => { const f = flocks[Math.floor(i / each)]!, a = r() * 6.28, q = Math.sqrt(r()) * f[2]; return { f, x: f[0] + Math.sin(a) * q, z: f[1] + Math.cos(a) * q, ry: r() * 6.28, ph: r() * 20, fly: 0, fx: 0, fz: 0, tx: 0, tz: 0, len: 1 }; });
  let near = false;
  return {
    mesh,
    update(dt: number, cam: THREE.Vector3, time: number): void {
      near = false; for (const f of flocks) if (Math.hypot(cam.x - f[0], cam.z - f[1]) < 70) near = true; mesh.visible = near; if (!near) return;
      for (let i = 0; i < n; i++) { const p = birds[i]!; let y = 0, pitch = 0;
        if (p.fly > 0) { p.fly = Math.max(0, p.fly - dt / p.len); const u = 1 - p.fly, e = u * u * (3 - 2 * u); p.x = p.fx + (p.tx - p.fx) * e; p.z = p.fz + (p.tz - p.fz) * e; y = Math.sin(Math.PI * u) * 3.2 + Math.abs(Math.sin(time * 26 + p.ph)) * 0.12; pitch = -0.35; }
        else { const c = (time * 0.6 + p.ph) % 5; pitch = c < 1.6 ? Math.max(0, Math.sin(c * 11.8)) * 0.75 : 0; if (c > 3.4 && c < 4.2) { p.x += Math.sin(p.ry) * dt * 0.35; p.z += Math.cos(p.ry) * dt * 0.35; if (Math.hypot(p.x - p.f[0], p.z - p.f[1]) > p.f[2]) p.ry = Math.atan2(p.f[0] - p.x, p.f[1] - p.z); } else if (c > 4.9) p.ry += dt * 6 * Math.sin(p.ph);
          if (cam.y < 6 && Math.hypot(cam.x - p.x, cam.z - p.z) < 3.4) { const a = p.ph * 7 + time, q = p.f[2] * (0.4 + 0.6 * Math.abs(Math.sin(a * 3))); p.fx = p.x; p.fz = p.z; p.tx = p.f[0] + Math.sin(a) * q; p.tz = p.f[1] + Math.cos(a) * q; p.len = 1.4 + 0.1 * Math.hypot(p.tx - p.x, p.tz - p.z); p.fly = 1; p.ry = Math.atan2(p.tx - p.x, p.tz - p.z); } }
        o.position.set(p.x, y, p.z); o.rotation.set(pitch, p.ry, 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose(): void { geo.dispose(); mesh.dispose(); },
  };
}
