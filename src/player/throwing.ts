/** Thrown items in flight, the dotted arc preview and the link line. */
import * as THREE from 'three';
import type { Item } from '@/shared/types';
import { PAL } from '@/shared/render';
import { stepShot, throwVelocity, type Shot } from './logic';
import { createCarryStack } from './kit/stack';
import type { CarryStack } from './kit/types';

interface Flight { id: number; stack: CarryStack; shot: Shot; state: 'free' | 'fly' | 'back'; k: number; fx: number; fy: number; fz: number; spin: number }
const MAX_FLIGHTS = 10;
/** Asked for every flown segment. 'pass' flies on, 'used' means the item found a taker, 'back' that nobody wanted it. */
export type HitTest = (ox: number, oy: number, oz: number, nx: number, ny: number, nz: number, dist: number, landed: boolean) => 'pass' | 'used' | 'back';

const DOTS = 28;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
const vel = { vx: 0, vy: 0, vz: 0 };

export function createThrowing(ctx: { scene: THREE.Scene }, height: (x: number, z: number) => number) {
  const flights: Flight[] = [];
  const dotGeo = new THREE.SphereGeometry(0.045, 10, 8);
  const dotMat = new THREE.MeshBasicMaterial({ color: PAL.stampRed, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false });
  const dots = new THREE.InstancedMesh(dotGeo, dotMat, DOTS);
  dots.frustumCulled = false; dots.visible = false; dots.renderOrder = 5;
  const ringGeo = new THREE.TorusGeometry(0.32, 0.04, 8, 28).rotateX(Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: PAL.stampRed, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.visible = false; ring.renderOrder = 5;
  ctx.scene.add(dots, ring);
  const sim: Shot = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0 };
  let time = 0, wait = 0, good = false;
  const paint = (ok: boolean): void => { dotMat.color.setHex(ok ? PAL.leaf : PAL.stampRed); ringMat.color.setHex(ok ? PAL.leaf : PAL.stampRed); };

  const get = (): Flight | null => {
    const f = flights.find((f) => f.state === 'free'); if (f) return f;
    if (flights.length >= MAX_FLIGHTS) return null;
    const stack = createCarryStack({ maxHeight: 0.4, scale: 0.9 }); stack.group.visible = false; ctx.scene.add(stack.group);
    const n: Flight = { id: -1, stack, state: 'free', k: 0, fx: 0, fy: 0, fz: 0, spin: 0, shot: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0 } };
    flights.push(n); return n;
  };
  const aimShot = (s: Shot, from: THREE.Vector3, yaw: number, pitch: number, power: number, charge: number, vx: number, vz: number): void => {
    throwVelocity(yaw, pitch, power, charge, vel);
    s.x = from.x; s.y = from.y; s.z = from.z; s.vx = vel.vx + vx * 0.5; s.vy = vel.vy; s.vz = vel.vz + vz * 0.5; s.t = 0;
  };
  return {
    /** Items that left the hand but still belong to the player's carry in the sim. */
    get airborne(): number { let n = 0; for (const f of flights) if (f.state !== 'free') n++; return n; },
    isFlying(id: number): boolean { for (const f of flights) if (f.state !== 'free' && f.id === id) return true; return false; },
    throw(item: Item, from: THREE.Vector3, yaw: number, pitch: number, power: number, charge: number, vx: number, vz: number): boolean {
      const f = get(); if (!f) return false;
      aimShot(f.shot, from, yaw, pitch, power, charge, vx, vz);
      f.id = item.id; f.state = 'fly'; f.k = 0; f.spin = yaw; f.stack.setItems([item]); f.stack.group.visible = true; f.stack.group.position.copy(from);
      return true;
    },
    update(dt: number, hand: THREE.Vector3, test: HitTest, onBack: () => void): void {
      time += dt;
      for (const f of flights) {
        if (f.state === 'free') continue;
        const g = f.stack.group; f.stack.update(dt, 0, 0);
        if (f.state === 'fly') {
          const s = f.shot, ox = s.x, oy = s.y, oz = s.z;
          stepShot(s, dt);
          const dx = s.x - ox, dy = s.y - oy, dz = s.z - oz, d = Math.hypot(dx, dy, dz);
          const landed = s.y <= height(s.x, s.z) + 0.05 || s.t > 6;
          const r = d > 1e-5 ? test(ox, oy, oz, dx / d, dy / d, dz / d, d, landed) : 'pass';
          if (r === 'used') { f.state = 'free'; g.visible = false; continue; }
          if (r === 'back' || landed) { f.state = 'back'; f.k = 0; f.fx = ox; f.fy = Math.max(oy, height(ox, oz) + 0.05); f.fz = oz; }
          g.position.set(s.x, s.y, s.z); g.rotation.set(Math.sin(s.t * 9) * 0.35, f.spin + s.t * 11, Math.cos(s.t * 7) * 0.35);
        } else {
          // Flutters back into the hand, so a miss never costs anything.
          f.k = Math.min(1, f.k + dt / 0.55); const e = f.k * f.k * (3 - 2 * f.k), arc = Math.sin(f.k * Math.PI) * 1.4;
          g.position.set(f.fx + (hand.x - f.fx) * e, f.fy + (hand.y - f.fy) * e + arc, f.fz + (hand.z - f.fz) * e); g.rotation.y += dt * 14;
          if (f.k >= 1) { f.state = 'free'; g.visible = false; onBack(); }
        }
      }
    },
    /**
     * Dotted preview of the arc for the current aim: green when somebody at the end would take the item.
     * `test` must be free of side effects. It runs on a few long segments and not in every frame.
     */
    preview(from: THREE.Vector3, yaw: number, pitch: number, power: number, charge: number, vx: number, vz: number, test: HitTest): void {
      if (--wait <= 0) {
        wait = 4; good = false; aimShot(sim, from, yaw, pitch, power, charge, vx, vz);
        for (let i = 0; i < 24; i++) {
          const ox = sim.x, oy = sim.y, oz = sim.z; stepShot(sim, 0.1);
          const dx = sim.x - ox, dy = sim.y - oy, dz = sim.z - oz, d = Math.hypot(dx, dy, dz), landed = sim.y <= height(sim.x, sim.z) + 0.05;
          const r = d > 1e-5 ? test(ox, oy, oz, dx / d, dy / d, dz / d, d, landed) : 'pass';
          if (r !== 'pass') { good = r === 'used'; break; }
          if (landed) break;
        }
      }
      paint(good);
      aimShot(sim, from, yaw, pitch, power, charge, vx, vz);
      let n = 0; const step = 0.06;
      stepShot(sim, 0.13 + step * ((time * 1.2) % 1)); // the first dots would fill the view
      while (n < DOTS && sim.y >= height(sim.x, sim.z) + 0.03) {
        m4.compose(p3.set(sim.x, sim.y, sim.z), q.identity(), s3.setScalar(0.35 + 0.27 * Math.hypot(sim.x - from.x, sim.z - from.z))); dots.setMatrixAt(n++, m4); stepShot(sim, step);
      }
      dots.count = n; dots.visible = n > 0; dots.instanceMatrix.needsUpdate = true;
      ring.visible = n < DOTS; ring.position.set(sim.x, height(sim.x, sim.z) + 0.06, sim.z); ring.scale.setScalar(1.6 + Math.sin(time * 9) * 0.12);
    },
    /** Arched dotted line for link mode. */
    line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, ok: boolean): void {
      paint(ok);
      const d = Math.hypot(bx - ax, by - ay, bz - az), arc = Math.min(5, d * 0.25), off = (time * 0.8) % 1;
      for (let i = 0; i < DOTS; i++) {
        const k = (i + off) / DOTS; m4.compose(p3.set(ax + (bx - ax) * k, ay + (by - ay) * k + Math.sin(k * Math.PI) * arc, az + (bz - az) * k), q.identity(), s3.setScalar(ok ? 2.4 : 1.4)); dots.setMatrixAt(i, m4);
      }
      dots.count = DOTS; dots.visible = true; dots.instanceMatrix.needsUpdate = true; ring.visible = false;
    },
    hide(): void { wait = 0; dots.visible = false; ring.visible = false; },
    dispose(): void {
      for (const f of flights) { ctx.scene.remove(f.stack.group); f.stack.dispose(); }
      ctx.scene.remove(dots, ring); dots.dispose(); dotGeo.dispose(); dotMat.dispose(); ringGeo.dispose(); ringMat.dispose();
    },
  };
}
