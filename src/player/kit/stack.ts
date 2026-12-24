import * as THREE from 'three';
import type { Item } from '@/shared/types';
import { createItemMesh, ITEM_SIZE } from '@/machines/items';
import { backOut, clamp, Spring } from './spring';
import type { CarryStack } from './types';

const CAP = 72;
/** Goods are nearly a metre long on belts; in the hands they are handy A4-ish sheets. */
const SHEET_D = 0.285, XZ = SHEET_D / ITEM_SIZE.d;

function sheetHeight(it: Item): number {
  let h = it.kind === 'paper' ? 0.011 : 0.0135;
  if (it.refinements.includes('bound')) h += 0.006;
  if (it.refinements.includes('laminated')) h += 0.002;
  return it.golden ? h + 0.004 : h;
}
const POP = 0.26;

/** Springy pile of the same goods the machines handle, one draw call. Shows the topmost CAP items. */
export function createCarryStack(opts: { maxHeight: number; scale?: number }): CarryStack {
  const scale = opts.scale ?? 1;
  const limit = opts.maxHeight / scale;
  const group = new THREE.Group();
  group.name = 'carry-stack'; group.scale.setScalar(scale); group.visible = false;
  // Never grows beyond CAP, so mesh and matrix array stay the same objects.
  const goods = createItemMesh(CAP), mesh = goods.mesh;
  mesh.frustumCulled = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, limit / 2, 0), limit * 0.8 + SHEET_D);
  group.add(mesh);

  const ids = new Float64Array(CAP), sig = new Float64Array(CAP), prevIds = new Float64Array(CAP);
  const h = new Float32Array(CAP), age = new Float32Array(CAP);
  const e = mesh.instanceMatrix.array as Float32Array;
  let n = 0, raw = 0, total = 0, asleep = false;
  // Curvature towards ±x/±z, a slower counter-wave on top of it, and vertical squash.
  const cx = new Spring(0, 2.3, 0.24), cz = new Spring(0, 2.3, 0.24);
  const wx = new Spring(0, 4.1, 0.2), wz = new Spring(0, 4.1, 0.2);
  const sq = new Spring(0, 5.5, 0.32), shown = new Spring(0, 7, 0.7);

  const signature = (it: Item): number =>
    (it.kind === 'paper' ? 0 : it.kind === 'form' ? 1 : 2) + (it.golden ? 4 : 0) + it.refinements.length * 8;

  return {
    group,
    get height() { return Math.min(raw, limit) * scale; },
    setItems(items) {
      const from = Math.max(0, items.length - CAP), count = items.length - from;
      let same = count === n;
      for (let i = 0; same && i < n; i++) { const it = items[from + i]!; same = ids[i] === it.id && sig[i] === signature(it); }
      if (same) return;
      const before = n;
      prevIds.set(ids);
      raw = 0;
      let fresh = 0;
      for (let i = 0; i < count; i++) {
        const it = items[from + i]!;
        if (i >= before || prevIds[i] !== it.id) {
          let known = false;
          for (let k = 0; k < before && !known; k++) known = prevIds[k] === it.id;
          if (!known) { age[i] = Math.max(-0.3, -0.035 * fresh); fresh++; } else age[i] = 1;
        }
        ids[i] = it.id; sig[i] = signature(it); h[i] = sheetHeight(it); raw += h[i]!;
        goods.setLook(i, it);
      }
      n = count; goods.setCount(n); group.visible = n > 0;
      sq.v += count > before ? -2.6 : 2.2;
      if (before === 0) { cx.reset(); cz.reset(); wx.reset(); wz.reset(); shown.reset(Math.min(raw, limit)); }
      asleep = false;
    },
    update(dt, ax, az) {
      if (!n) return;
      ax = clamp(ax, -30, 30); az = clamp(az, -30, 30);
      if (asleep && Math.abs(ax) + Math.abs(az) < 0.05) return;
      const H = shown.step(Math.min(raw, limit), dt);
      // The top lags behind the hands, so it leans against the acceleration.
      const bx = cx.step(-ax * 0.075, dt), bz = cz.step(-az * 0.075, dt);
      const sx = wx.step(bx * 0.35, dt) - bx * 0.35, sz = wz.step(bz * 0.35, dt) - bz * 0.35;
      const s = clamp(sq.step(0, dt), -0.32, 0.32), sy = 1 + s, sxz = 1 - s * 0.35;
      const k = raw > 0 ? H / raw * sy : 1, Ht = Math.max(H * sy, 1e-3);
      let y = 0, moving = false;
      for (let i = 0; i < n; i++) {
        let a = age[i]!;
        if (a < 1) { a = age[i] = Math.min(1, a + dt / POP); moving = true; }
        const pop = a >= 1 ? 1 : a <= 0 ? 0.001 : backOut(a), drop = a >= 1 ? 0 : (1 - clamp(a, 0, 1)) ** 2 * 0.1;
        const u = y / Ht, reach = Math.min(1, 0.55 / Ht);
        // off(y) bends like a noodle: quadratic lean plus an S-shaped wave; the slope tilts each sheet.
        const env = u * u, denv = 2 * u / Ht, wave = Math.sin(u * 5), dwave = 5 * Math.cos(u * 5) / Ht;
        const amp = Ht * Ht * reach;
        const ox = clamp(bx * amp, -0.42 * Ht, 0.42 * Ht), oz = clamp(bz * amp, -0.42 * Ht, 0.42 * Ht);
        const qx = sx * amp * 0.5, qz = sz * amp * 0.5;
        const tx = ox * denv + qx * dwave * u, tz = oz * denv + qz * dwave * u;
        const id = ids[i]!, r1 = Math.sin(id * 12.99) * 0.5, r2 = Math.sin(id * 78.23) * 0.5;
        const yaw = r1 * 0.16, w = XZ * pop * sxz, c = Math.cos(yaw) * w, d = Math.sin(yaw) * w;
        const hh = h[i]! * k * pop, th = hh / ITEM_SIZE.h, o = i * 16;
        // Columns: x axis, y axis (thickness), z axis, translation. Small-angle tilt.
        e[o] = c; e[o + 1] = -(c * tx - d * tz); e[o + 2] = -d; e[o + 3] = 0;
        e[o + 4] = tx * th; e[o + 5] = th; e[o + 6] = tz * th; e[o + 7] = 0;
        e[o + 8] = d; e[o + 9] = -(d * tx + c * tz); e[o + 10] = c; e[o + 11] = 0;
        e[o + 12] = ox * env + qx * wave * u + r2 * 0.007; e[o + 13] = y + drop; e[o + 14] = oz * env + qz * wave * u + r1 * 0.007; e[o + 15] = 1;
        y += hh * 0.97;
      }
      total = y;
      goods.commit();
      asleep = !moving && Math.abs(ax) + Math.abs(az) < 0.05 && total > 0
        && Math.abs(cx.v) + Math.abs(cz.v) + Math.abs(wx.v) + Math.abs(wz.v) + Math.abs(sq.v) + Math.abs(shown.v) < 0.004;
    },
    dispose() { group.removeFromParent(); goods.dispose(); },
  };
}
