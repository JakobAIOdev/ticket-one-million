/** Brass posts and velvet ropes around the land that is yours. When a chapter opens they topple outward in a wave. */
import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { ZONES } from '@/shared/types';
import type { WorldDeps } from './index';
import { GeoBuilder, surface, xf, type Part } from './kit';
import { zoneRect } from './landLayout';

const STEP = 2, H = 0.98;
interface Post { x: number; z: number; ox: number; oz: number; ry: number; rope: boolean }
/** Posts from the south-west corner north, east and south again; the shared southern edge stays open. */
function border(i: number): Post[] {
  const r = zoneRect(i), out: Post[] = [], gap = (x: number, z: number) => i === ZONES.length - 1 && z === r.z0 && Math.abs(x) < 8;
  const run = (x0: number, z0: number, x1: number, z1: number, ox: number, oz: number, last: boolean) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / STEP), dx = (x1 - x0) / n, dz = (z1 - z0) / n;
    for (let k = 0; k < n + (last ? 1 : 0); k++) { const x = x0 + dx * k, z = z0 + dz * k; if (gap(x, z)) continue; out.push({ x, z, ox, oz, ry: Math.atan2(-dz, dx), rope: k < n && !gap(x + dx, z + dz) }); } };
  run(r.x0, r.z1, r.x0, r.z0, -1, 0, false); run(r.x0, r.z0, r.x1, r.z0, 0, -1, false); run(r.x1, r.z0, r.x1, r.z1, 1, 0, true); return out;
}
/** 0..1 in, angle 0..1 out: falls like a skittle and bounces twice. */
function fall(u: number): number { if (u < 0.45) { const k = u / 0.45; return k * k * k * 0.6 + k * k * 0.4; } if (u < 0.72) { const k = (u - 0.45) / 0.27; return 1 - 0.15 * 4 * k * (1 - k); } if (u < 0.88) { const k = (u - 0.72) / 0.16; return 1 - 0.045 * 4 * k * (1 - k); } return 1; }

export function createZoneRopes(d: WorldDeps): Part {
  const borders = ZONES.map((_, i) => border(i)), max = Math.max(...borders.map((b) => b.length));
  const pb = new GeoBuilder(), prof: [number, number][] = [[0.17, 0], [0.17, 0.035], [0.06, 0.075], [0.028, 0.13], [0.028, 0.8], [0.055, 0.83], [0.028, 0.86]];
  pb.add(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 8), PAL.brass); pb.add(new THREE.SphereGeometry(0.062, 8, 6), PAL.gold, xf(0, H - 0.07, 0));
  const pts: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push(new THREE.Vector3(u * STEP, 0.83 - 0.27 * 4 * u * (1 - u), 0)); }
  const rb = new GeoBuilder(); rb.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 9, 0.032, 5), tint(PAL.stampRed, -0.12));
  const pg = pb.build(), rg = rb.build(), group = new THREE.Group(); group.name = 'ropes';
  const make = (g: THREE.BufferGeometry, k: 'metal' | 'matte', cast: boolean) => { const m = new THREE.InstancedMesh(g, surface(k), max); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); return m; };
  const set = () => ({ posts: make(pg, 'metal', true), ropes: make(rg, 'matte', false), list: [] as Post[], t: -1, mode: 'rest' as 'rest' | 'fall' | 'rise' });
  let cur = set(), old = set(), index = -1; type Set_ = ReturnType<typeof set>;

  const T = new THREE.Matrix4(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), axis = new THREE.Vector3(), pos = new THREE.Vector3(), one = new THREE.Vector3(), yaw = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  /** Writes all matrices; returns false when the animation is over. */
  const write = (s: Set_): boolean => { let n = 0, busy = false; const mid = s.list.length / 2;
    for (let i = 0; i < s.list.length; i++) { const p = s.list[i]!; let ang = 0, y = 0, k = 1; const wait = Math.abs(i - mid) * 0.016;
      if (s.mode === 'fall') { const u = (s.t - wait) / 1.15; ang = fall(Math.max(0, Math.min(1, u))) * 1.52; const out = Math.max(0, Math.min(1, (s.t - wait - 2.0) / 0.9)); y = -0.45 * out * out; if (out < 1) busy = true; }
      else if (s.mode === 'rise') { const u = Math.max(0, Math.min(1, (s.t - 1.1 - wait * 0.8) / 0.55)); if (u < 1) busy = true; k = Math.max(0.001, u + Math.sin(u * Math.PI) * 0.28 * u); }
      axis.set(p.oz, 0, -p.ox); q.setFromAxisAngle(axis, ang); pos.set(p.x, y, p.z); T.compose(pos, q, one.set(k < 1 ? 0.6 + 0.4 * k : 1, k, k < 1 ? 0.6 + 0.4 * k : 1)); s.posts.setMatrixAt(i, T);
      if (p.rope) { yaw.setFromAxisAngle(UP, p.ry); M.compose(pos.set(0, 0, 0), yaw, one.set(1, 1, 1)); M.premultiply(T); s.ropes.setMatrixAt(n++, M); } }
    s.posts.count = s.list.length; s.ropes.count = n; s.posts.instanceMatrix.needsUpdate = s.ropes.instanceMatrix.needsUpdate = true; return busy; };
  const zoneOf = (chapter: number) => Math.max(0, Math.min(ZONES.length, chapter) - 1);
  const snap = () => { index = zoneOf(d.sim.state.chapter); cur.list = borders[index]!; cur.mode = 'rest'; write(cur); old.mode = 'rest'; old.posts.count = old.ropes.count = 0; d.lighting.invalidate(); };
  const open = (chapter: number) => { const n = zoneOf(chapter); if (n === index) return; index = n; const s = old; old = cur; cur = s; old.mode = 'fall'; old.t = 0; cur.list = borders[n]!; cur.mode = 'rise'; cur.t = 0; write(cur); };
  snap(); const off = [d.sim.on('chapter', (e) => open(e.chapter)), d.sim.on('loaded', snap)];
  return {
    group,
    update(dt) {
      if (old.mode === 'fall') { old.t += dt; if (!write(old)) { old.mode = 'rest'; old.posts.count = old.ropes.count = 0; d.lighting.invalidate(); } }
      if (cur.mode === 'rise') { cur.t += dt; if (!write(cur)) { cur.mode = 'rest'; d.lighting.invalidate(); } }
    },
    dispose() { for (const f of off) f(); pg.dispose(); rg.dispose(); for (const s of [cur, old]) { s.posts.dispose(); s.ropes.dispose(); } },
  };
}
