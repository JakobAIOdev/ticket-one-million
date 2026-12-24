import * as THREE from 'three';
import { FP_CLIPS } from './clips';
import { warmProps, type PropId } from './props';
import { HandRig, L, R } from './rig';
import { clamp, Spring } from './spring';
import { createCarryStack } from './stack';
import type { ViewModel } from './types';

/**
 * First-person hands. Everything is laid out for a camera with REF_FOV and then
 *  - stretched in x/y so it looks identical at every real FOV,
 *  - shrunk towards the camera, which does not change the picture but keeps the hands in front of
 *    any machine the player can touch, without touching the renderer.
 * Needs camera.near <= 0.06.
 */
const REF_TAN = Math.tan(THREE.MathUtils.degToRad(66) / 2);
const DEPTH = 0.32;

export function createViewModel(opts: { skin?: number; cuff?: number } = {}): ViewModel {
  const group = new THREE.Group();
  group.name = 'view-model';
  const sway = new THREE.Group();
  group.add(sway);
  const rig = new HandRig(FP_CLIPS, { ...opts, scale: 0.94, shadow: false });
  const stack = createCarryStack({ maxHeight: 0.15, scale: 0.8 });
  sway.add(rig.right.group, rig.left.group, stack.group);
  sway.traverse((o) => { o.castShadow = false; o.frustumCulled = false; });
  warmProps();

  const swX = new Spring(0, 3.4, 0.6), swY = new Spring(0, 3.4, 0.6), lift = new Spring(0, 3.2, 0.42), roll = new Spring(0, 3, 0.6);
  const lean = new Spring(0, 3, 0.7), stackY = new Spring(-0.6, 4, 0.62), stackZ = new Spring(-0.56, 4, 0.7);
  let time = 0, pvx = 0, pvz = 0, ax = 0, az = 0, wasGrounded = true, fall = 0, held = 0, cam: THREE.PerspectiveCamera | null = null;
  const m4 = new THREE.Vector3();

  const camera = (): THREE.PerspectiveCamera | null => {
    if (cam) return cam;
    for (let p: THREE.Object3D | null = group.parent; p; p = p.parent) if (p instanceof THREE.PerspectiveCamera) return (cam = p);
    return null;
  };
  const kx = (): number => { const c = camera(); return c ? Math.tan(THREE.MathUtils.degToRad(c.fov) / 2) / (c.zoom * REF_TAN) : 1; };

  return {
    group,
    play(a) { rig.play(a); if (a === 'grab' || a === 'put') lift.v += a === 'grab' ? -0.12 : 0.1; },
    update(dt, i) {
      dt = Math.min(dt, 0.05);
      if (dt <= 0) return;
      time += dt;
      const calm = i.reducedMotion;
      const k = kx(), aspect = camera()?.aspect ?? 16 / 9;
      group.scale.set(DEPTH * k, DEPTH * k, DEPTH);
      const wide = clamp(aspect / 1.78, 0.8, 1.22);

      // ---- resting places
      const n = i.items.length;
      if (n > held) stackY.v -= 0.25;
      held = n;
      const carrying = n > 0;
      const stamping = i.ring !== null || (rig.action?.startsWith('stamp') ?? false);
      const aiming = i.aim !== null;
      let prop: PropId | null = null;
      if (stamping) prop = 'stamp';
      else if (aiming) prop = 'letter';
      else if (i.mode === 'demolish') prop = 'mallet';
      else if (i.mode === 'build') prop = 'blueprint';
      else if (i.mode === 'link') prop = 'plug';
      rig.prop = prop; rig.leftBusy = carrying;
      rig.motion = calm ? 0.5 : 1; rig.squash = !calm;
      const busy = prop !== null, acting = rig.action !== null;
      if (carrying) { rig.rest(L, 0.125, -0.305, -0.53, 0.35, -0.15, -2.15); rig.poseL = 'open'; }
      else { rig.rest(L, 0.255 * wide, -0.25, -0.5, 0.3, 0.22, -0.3); rig.poseL = 'relaxed'; }
      if (stamping) {
        rig.rest(R, 0.17, -0.135, -0.5, 0.2, 0.72, -1.4);
        if (i.ring) {
          // Tremble grows with the ring; the hand creeps up to full height just before it closes.
          const t = clamp(i.ring.t, 0, 1), amp = calm ? 0 : 0.0012 + 0.0045 * t * t;
          rig.base[R + 1] = -0.15 + 0.04 * t;
          rig.extra[R] = Math.sin(time * 71) * amp; rig.extra[R + 1] = Math.sin(time * 57 + 1) * amp;
          rig.extra[R + 5] = Math.sin(time * 63) * amp * 5;
        }
      } else if (aiming) {
        const t = clamp(i.aim!, 0, 1), e = 1 - (1 - t) * (1 - t);
        rig.rest(R, (0.21 + 0.035 * e) * wide, -0.17 + 0.07 * e, -0.46 + 0.1 * e, 0.45 + 0.75 * e, 0.12, -1.15);
        const amp = calm ? 0 : 0.0035 * t * t * t;
        rig.extra[R] = Math.sin(time * 66) * amp; rig.extra[R + 1] = Math.sin(time * 53) * amp;
      } else if (i.mode === 'link') rig.rest(R, 0.22 * wide, -0.19, -0.48, 0.24, 0.45, -0.3);
      else if (busy) rig.rest(R, 0.23 * wide, -0.21, -0.49, 0.25, 0.42, -1.38);
      else if (carrying && !acting) rig.rest(R, 0.125, -0.305, -0.53, 0.35, -0.15, -2.15);
      else rig.rest(R, (carrying ? 0.215 : 0.255) * wide, -0.25 + (carrying ? stack.height * 0.55 : 0), -0.5, 0.3, 0.22, -0.3);
      rig.poseR = busy ? 'grip' : carrying && !acting ? 'open' : 'relaxed';

      // ---- body motion
      if (!stamping && !aiming) { rig.extra[R] = 0; rig.extra[R + 1] = 0; }
      if (!i.ring) rig.extra[R + 5] = 0;
      const breathe = calm ? 0 : Math.sin(time * 1.7) * 0.0035;
      const amp = calm ? 0 : clamp(i.stepAmp, 0, 1) * (carrying ? 0.35 : 1), s = Math.sin(i.stepPhase), c = Math.cos(i.stepPhase);
      rig.extra[R + 2] = s * 0.034 * amp; rig.extra[L + 2] = -s * 0.034 * amp;
      if (!i.ring && !aiming) rig.extra[R + 1] = breathe + s * 0.012 * amp;
      rig.extra[L + 1] = -breathe * 0.6 - s * 0.012 * amp;
      rig.extra[R + 3] = s * 0.13 * amp; rig.extra[L + 3] = -s * 0.13 * amp;

      if (!i.grounded) fall = Math.min(fall, i.vy);
      if (i.grounded && !wasGrounded) { if (!calm) { lift.v -= clamp(-fall * 0.11, 0.25, 1.1); stack.update(0, 0, 0); } fall = 0; }
      wasGrounded = i.grounded;
      const f = calm ? 0 : 1;
      const tx = f * clamp(i.yawRate * 0.013, -0.06, 0.06), ty = f * clamp(-i.pitchRate * 0.012, -0.05, 0.05);
      const up = f * (i.grounded ? 0 : clamp(-i.vy * 0.009, -0.05, 0.06));
      const x = swX.step(tx, dt), y = swY.step(ty, dt);
      const bobY = -Math.abs(c) * 0.011 * amp, bobX = s * 0.007 * amp;
      sway.position.set(x + bobX, y + bobY + lift.step(up, dt), f * lean.step(clamp(i.vz * 0.004, -0.03, 0.03), dt));
      sway.rotation.set(y * 0.7, x * 1.1, roll.step(f * clamp(-i.vx * 0.006 + i.yawRate * 0.012, -0.09, 0.09), dt));

      // ---- pile in both hands
      stack.setItems(i.items);
      stack.group.position.set(0, carrying ? stackY.step(-0.315, dt) : -0.6, stackZ.step(-0.555, dt));
      if (!carrying) stackY.reset(-0.42);
      const e = 1 - Math.exp(-dt * 14);
      ax += ((i.vx - pvx) / dt + i.yawRate * -2.6 - ax) * e; az += ((i.vz - pvz) / dt - az) * e;
      pvx = i.vx; pvz = i.vz;
      stack.update(dt, calm ? 0 : ax, calm ? 0 : az);

      rig.update(dt);
    },
    muzzle(out) {
      const c = camera(), k = kx();
      sway.updateMatrix();
      out.copy(rig.right.group.position).add(m4.set(0, 0.02, -0.06)).applyMatrix4(sway.matrix);
      out.x *= k; out.y *= k;
      if (c) { c.updateWorldMatrix(true, false); out.applyMatrix4(c.matrixWorld); }
      return out;
    },
    dispose() { rig.dispose(); stack.dispose(); group.removeFromParent(); },
  };
}
