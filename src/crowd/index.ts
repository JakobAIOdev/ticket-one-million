/**
 * The queue. About 18,000 figures stand in for a million people; they thin out from the back of the line as the number
 * drops. The CPU only decides who is visible and how detailed; everything else happens in the crowd shader.
 */
import * as THREE from 'three';
import type { RenderCtx } from '@/shared/render';
import type { CrowdView, Quality, Sim, WorldView } from '@/shared/types';
import { rng } from '@/world/kit';
import { createActors, type Actor } from './actors';
import { createBubbles } from './bubbles';
import { createEventActors } from './events';
import { createFinale } from './finale';
import { createFx } from './fx';
import { idAttribute, paintGeometry, realGeometry } from './geo';
import { createLayout, firstVisible } from './layout';
import { FLAG, heightOf, packLook } from './look';
import { CROWD_UNIFORMS, DYN, DYN_STRIDE, DYN_WIDTH, MAX_DYN, STAT_WIDTH, blobMaterial, crowdDepthMaterial, crowdMaterial } from './shader';
import type { BubbleSource } from './types';

/** Radii of the detail rings in metres with a cap on people per ring; shadow is the reach of real shadows, blob of soft ones. */
interface Rings { real: number; realMax: number; near: number; nearMax: number; mid: number; midMax: number; shadow: number; blob: number }
const RINGS: Record<Quality, Rings> = {
  low: { real: 6, realMax: 14, near: 14, nearMax: 110, mid: 36, midMax: 600, shadow: 16, blob: 80 },
  medium: { real: 10, realMax: 30, near: 22, nearMax: 260, mid: 48, midMax: 950, shadow: 27, blob: 1e9 },
  high: { real: 14, realMax: 70, near: 34, nearMax: 600, mid: 85, midMax: 2400, shadow: 38, blob: 1e9 },
};
const CAP = { real: 160, chunk: 160 * 24, near: 1600, mid: 7000, shadow: 2600 };

interface Extra { update(dt: number): void; dispose(): void }

export function createCrowd(ctx: RenderCtx, sim: Sim, world: WorldView): CrowdView {
  const lay = createLayout(world), rand = rng(4242), N = lay.n, U = CROWD_UNIFORMS, group = new THREE.Group(); group.name = 'crowd'; ctx.scene.add(group);

  // ---- people data on the GPU
  const uintTexture = (data: Uint32Array, w: number, h: number) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); t.internalFormat = 'RGBA32UI'; t.unpackAlignment = 4; t.needsUpdate = true; return t; };
  const rows = Math.ceil((N * 2) / STAT_WIDTH), statU = new Uint32Array(rows * STAT_WIDTH * 4), statF = new Float32Array(statU.buffer);
  for (let i = 0; i < N; i++) { const o = i * 8; statF[o] = lay.x[i]!; statF[o + 1] = lay.y[i]!; statF[o + 2] = lay.z[i]!; statF[o + 3] = lay.yaw[i]!; statU[o + 4] = lay.look[i * 2]!; statU[o + 5] = lay.look[i * 2 + 1]!; statF[o + 6] = lay.s[i]!; }
  const stat = uintTexture(statU, STAT_WIDTH, rows), dynU = new Uint32Array(MAX_DYN * DYN_STRIDE * 4), dynF = new Float32Array(dynU.buffer), dynTex = uintTexture(dynU, DYN_WIDTH, (MAX_DYN * DYN_STRIDE) / DYN_WIDTH);

  // ---- batches
  const real = realGeometry(), mats = { real: crowdMaterial('real'), acc: crowdMaterial('acc'), paint: crowdMaterial('paint'), far: crowdMaterial('far'), blob: blobMaterial(), depth: crowdDepthMaterial() };
  U.uStat.value = stat; U.uDyn.value = dynTex; U.uAcc.value = real.texture; U.uSun.value.copy(ctx.sunDir).normalize();
  const batch = (name: string, g: THREE.InstancedBufferGeometry, m: THREE.Material, cap: number) => {
    const id = idAttribute(cap); g.setAttribute('aId', id); g.instanceCount = 0; const mesh = new THREE.Mesh(g, m); mesh.name = `crowd-${name}`; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; group.add(mesh);
    return { mesh, g, id, ids: id.array as Uint32Array, cap, n: 0 };
  };
  type Batch = ReturnType<typeof batch>;
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const B = {
    real: batch('real', real.body, mats.real, CAP.real), acc: batch('acc', real.chunk, mats.acc, CAP.chunk), near: batch('near', paintGeometry(0), mats.paint, CAP.near), mid: batch('mid', paintGeometry(1), mats.paint, CAP.mid),
    far: batch('far', paintGeometry(2), mats.far, N + MAX_DYN), blob: batch('blob', quad, mats.blob, N + MAX_DYN), cast: batch('cast', paintGeometry(3), mats.far, CAP.shadow),
  };
  const chunkAttr = idAttribute(CAP.chunk), chunkIds = chunkAttr.array as Uint32Array; real.chunk.setAttribute('aChunk', chunkAttr);
  mats.blob.side = THREE.DoubleSide; B.blob.mesh.receiveShadow = false; B.blob.mesh.renderOrder = -1;
  // the caster exists for the shadow map near the camera only: no main pass, not in the static far map
  const cast = B.cast; cast.mesh.castShadow = true; cast.mesh.receiveShadow = false; cast.mesh.customDepthMaterial = mats.depth;
  cast.mesh.onBeforeRender = () => { cast.g.instanceCount = 0; };
  cast.mesh.onBeforeShadow = (_r, _o, _c, shadowCamera) => { cast.g.instanceCount = (shadowCamera as THREE.OrthographicCamera).right < 100 ? cast.n : 0; };

  // ---- who hides because an actor plays them: 0 nobody, 1 hidden
  const hidden = new Uint8Array(N), gapAt = new Int32Array(96).fill(-1), gapT = new Float32Array(96), stagePlay = new Map<number, Actor>();
  const fx = createFx(ctx.scene, rand); let pulseAt = 0, clock = 0;
  const pulse = (x: number, z: number, r: number, cheer: boolean) => { U.uPulse.value[pulseAt]!.set(x, z, clock, cheer ? r : -r); pulseAt = (pulseAt + 1) % 4; };
  const actors = createActors(sim, world, fx, rand, { f: dynF, u: dynU }, { released: (i) => { hidden[i] = 0; stagePlay.delete(i); }, pulse });
  const visible = (i: number) => i >= lay.first[lay.sectionOf[i]!]!;
  const lookA = (i: number) => lay.look[i * 2]!, lookB = (i: number) => lay.look[i * 2 + 1]!;

  // ---- the line gets shorter
  let last = -1;
  const setRemaining = (rem: number, quiet: boolean) => {
    if (rem === last) return; last = rem; const cam = ctx.camera.position; let budget = quiet ? 0 : 10;
    for (let s = 0; s < 6; s++) {
      const was = lay.first[s]!, now = lay.start[s]! + firstVisible(s, rem, lay.count[s]!); lay.first[s] = now;
      if (now > was) for (let i = now - 1, k = 0; i >= was && k < 240 && budget > 0; i--, k++) {
        if (hidden[i]) continue; const d = Math.hypot(lay.x[i]! - cam.x, lay.z[i]! - cam.z); if (d > 42 || Math.abs(lay.y[i]! - cam.y) > 30) continue;
        const a = actors.promote(i, lay.x[i]!, lay.y[i]!, lay.z[i]!, lay.yaw[i]!, lookA(i), lookB(i), 'poof'); if (!a) break; hidden[i] = 1; budget--;
      }
    }
  };
  const restage = () => { actors.reset(); hidden.fill(0); stagePlay.clear(); gapAt.fill(-1); setRemaining(sim.state.remaining, true); };

  const lastHit = { x: 0, z: 0, age: 99 };
  const off = [
    sim.on('served', (e) => actors.served(e.uid, e.people, e.golden, lastHit)), sim.on('loaded', () => { restage(); actors.markMachines(); }),
    ...(['built', 'demolished', 'changed'] as const).map((k) => sim.on(k, () => actors.markMachines())),
  ];

  // ---- visibility
  const lod = new Uint8Array(N + MAX_DYN).fill(3), planes = new Float32Array(24), frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), chunkTmp = new Uint32Array(64);
  /** Signed distance to the closest frustum plane. */
  const depthIn = (x: number, y: number, z: number) => { let m = 1e9; for (let p = 0; p < 20; p += 4) { const d = planes[p]! * x + planes[p + 1]! * y + planes[p + 2]! * z + planes[p + 3]!; if (d < m) m = d; } return m; };
  const put = (b: Batch, id: number) => { if (b.n < b.cap) b.ids[b.n++] = id; };
  let R = RINGS.medium; const r1 = { real: 0, near: 0, mid: 0 };
  const place = (id: number, k: number, d: number, seen: boolean, a: number, b: number) => {
    if (d < R.shadow) put(B.cast, id); if (!seen) return; put(B.blob, id); if (d < 120) seenAt[d | 0]!++;
    const was = lod[k]!, h = 1.07; let l = d < r1.real * (was === 0 ? h : 1) ? 0 : d < r1.near * (was <= 1 ? h : 1) ? 1 : d < r1.mid * (was <= 2 ? h : 1) ? 2 : 3;
    if (l === 0 && B.real.n >= CAP.real) l = 1; if (l === 1 && B.near.n >= CAP.near) l = 2; if (l === 2 && B.mid.n >= CAP.mid) l = 3; lod[k] = l;
    if (l === 0) { put(B.real, id); const n = real.chunksFor(a, b, chunkTmp); for (let c = 0; c < n && B.acc.n < CAP.chunk; c++) { chunkIds[B.acc.n] = chunkTmp[c]!; B.acc.ids[B.acc.n++] = id; } }
    else put(l === 1 ? B.near : l === 2 ? B.mid : B.far, id);
  };
  /** People seen per metre of distance, last frame: gives the radius at which a ring reaches its cap. */
  const seenAt = new Int32Array(120);
  const reach = (cap: number, max: number) => { let sum = 0; for (let m = 0; m < max; m++) { sum += seenAt[m]!; if (sum > cap) return Math.max(2, m + 1 - (sum - cap) / seenAt[m]!); } return max; };
  const settle = (key: 'real' | 'near' | 'mid', to: number) => { r1[key] = to < r1[key] ? to : Math.abs(to - r1[key]) > 6 ? to : r1[key] + (to - r1[key]) * 0.15; };
  const flush = (b: Batch) => { b.g.instanceCount = b.n; b.mesh.visible = b.n > 0; if (b.n) { b.id.clearUpdateRanges(); b.id.addUpdateRange(0, b.n); b.id.needsUpdate = true; } };
  const cull = () => {
    const cam = ctx.camera; cam.updateMatrixWorld(); frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (let p = 0; p < 6; p++) { const q = frustum.planes[p]!; planes[p * 4] = q.normal.x; planes[p * 4 + 1] = q.normal.y; planes[p * 4 + 2] = q.normal.z; planes[p * 4 + 3] = q.constant; }
    const ex = cam.position.x, ey = cam.position.y, ez = cam.position.z; U.uEye.value.set(ex, ey, ez); U.uReach.value = R.shadow;
    settle('real', reach(R.realMax, R.real)); settle('near', Math.max(r1.real, reach(R.realMax + R.nearMax, R.near))); settle('mid', Math.max(r1.near, reach(R.realMax + R.nearMax + R.midMax, R.mid))); seenAt.fill(0);
    for (const k in B) B[k as keyof typeof B].n = 0;
    const farIds = B.far.ids, blobIds = B.blob.ids; let fn = 0, bn = 0;
    for (let c = 0; c < lay.chunks; c++) {
      const from = Math.max(lay.chunkFrom[c]!, lay.first[lay.chunkSection[c]!]!), to = lay.chunkTo[c]!; if (from >= to) continue;
      const x = lay.cx[c]!, y = lay.cy[c]!, z = lay.cz[c]!, r = lay.cr[c]!, dx = x - ex, dy = y - ey, dz = z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz), inside = depthIn(x, y, z), nearShadow = d - r < R.shadow;
      if (inside < -r - (nearShadow ? 3.5 : 0)) continue;
      if (d - r > r1.mid * 1.07 && !nearShadow) { const blob = d < R.blob; for (let i = from; i < to; i++) { if (hidden[i]) continue; farIds[fn++] = i; if (blob) blobIds[bn++] = i; } continue; }
      const whole = inside > r;
      B.far.n = fn; B.blob.n = bn;
      for (let i = from; i < to; i++) {
        if (hidden[i]) continue; const px = lay.x[i]!, py = lay.y[i]!, pz = lay.z[i]!, qx = px - ex, qy = py + 0.8 - ey, qz = pz - ez, dd = Math.sqrt(qx * qx + qy * qy + qz * qz), k = whole ? 9 : depthIn(px, py + 0.8, pz); if (k < -4.5) continue;
        place(i, i, dd, k > -1.3, lookA(i), lookB(i));
      }
      fn = B.far.n; bn = B.blob.n;
    }
    B.far.n = fn; B.blob.n = bn;
    for (const a of actors.all) if (actors.alive(a)) { const y = a.y + a.hop + 0.8, k = depthIn(a.x, y, a.z); if (k > -4.5) place(DYN + a.slot, N + a.slot, Math.hypot(a.x - ex, y - ey, a.z - ez), k > -1.5, a.a, a.b); }
    for (const k in B) flush(B[k as keyof typeof B]);
    if (B.acc.n) { chunkAttr.clearUpdateRanges(); chunkAttr.addUpdateRange(0, B.acc.n); chunkAttr.needsUpdate = true; }
  };

  // ---- picking
  /** Distance along the ray to a standing person (upright capsule, 0.45 m around), or -1. */
  const rayHit = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x: number, y: number, z: number, top: number) => {
    const h2 = dx * dx + dz * dz, wx = x - ox, wz = z - oz; let t = h2 > 1e-6 ? (wx * dx + wz * dz) / h2 : 0; if (t < 0) { if (wx * wx + wz * wz > 0.2) return -1; t = 0; }
    const ax = wx - dx * t, az = wz - dz * t, m = ax * ax + az * az; if (m > 0.2025) return -1;
    if (h2 > 1e-6) t = Math.max(0, t - Math.sqrt((0.2025 - m) / h2) * 0.6); const py = oy + dy * t; return py > y - 0.05 && py < y + top + 0.15 ? t : -1;
  };
  const pickPerson: CrowdView['pickPerson'] = (o, dir, max) => {
    const l = Math.hypot(dir.x, dir.y, dir.z) || 1, dx = dir.x / l, dy = dir.y / l, dz = dir.z / l; let best = max, id = -1, bx = 0, by = 0, bz = 0, prev = -1, prev2 = -1;
    const flat = Math.hypot(dx, dz), stepT = 0.8 / Math.max(0.15, flat);
    for (let t = 0; t <= best + stepT; t += stepT) { const x = o.x + dx * t, z = o.z + dz * t;
      for (let j = 0; j < 4; j++) { const c = lay.cell(x + (j & 1 ? 0.5 : -0.5), z + (j & 2 ? 0.5 : -0.5)); if (c < 0 || c === prev || c === prev2) continue; prev2 = prev; prev = c;
        for (let q = lay.cellStart[c]!; q < lay.cellStart[c + 1]!; q++) { const i = lay.cellItems[q]!; if (!visible(i) || (hidden[i] && !stagePlay.has(i))) continue; const h = rayHit(o.x, o.y, o.z, dx, dy, dz, lay.x[i]!, lay.y[i]!, lay.z[i]!, 1.6 * heightOf(lookB(i))); if (h >= 0 && h < best) { best = h; id = i; bx = lay.x[i]!; by = lay.y[i]!; bz = lay.z[i]!; } } }
    }
    for (const a of actors.all) if (actors.alive(a) && a.from < 0 && actors.calm(a)) { const h = rayHit(o.x, o.y, o.z, dx, dy, dz, a.x, a.y + a.hop, a.z, 1.6 * heightOf(a.b)); if (h >= 0 && h < best) { best = h; id = actors.idOf(a); bx = a.x; by = a.y + a.hop; bz = a.z; } }
    return id < 0 ? null : { x: bx, y: Math.min(by + 1.6, Math.max(by, o.y + dy * best)), z: bz, distance: best, id };
  };
  const hitPerson: CrowdView['hitPerson'] = (id, dir, style) => {
    let a: Actor | null;
    if (id >= DYN) { a = actors.byId(id); if (!a) return; }
    else {
      if (id < 0 || id >= N || !visible(id)) return; a = stagePlay.get(id) ?? null; if (hidden[id] && !a) return;
      if (!a) { a = actors.promote(id, lay.x[id]!, lay.y[id]!, lay.z[id]!, lay.yaw[id]!, lookA(id), lookB(id), 'hold'); if (!a) return; hidden[id] = 1; stagePlay.set(id, a); }
    }
    pulse(a.x, a.z, style === 'served' ? 4.5 : 3.6, false);
    if (style === 'shoved') { actors.shove(a, dir.x, dir.z); if (id < N) a.b = lookB(id); return; }
    lastHit.x = a.x; lastHit.z = a.z; lastHit.age = 0; fx.burst('paper', a.x, a.y + 1.3, a.z, 7, 1);
    if (id < DYN) { // the figure leaves for good; somebody new hops into the gap
      stagePlay.delete(id); a.from = -1; actors.serveActor(a); let g = gapAt.indexOf(-1); if (g < 0) { g = 0; hidden[gapAt[0]!] = 0; } gapAt[g] = id; gapT[g] = 1.5;
    } else actors.serveActor(a);
  };
  const fillGaps = (dt: number) => {
    for (let g = 0; g < gapAt.length; g++) { const i = gapAt[g]!; if (i < 0 || (gapT[g]! -= dt) > 0) continue; gapAt[g] = -1; if (!visible(i)) { hidden[i] = 0; continue; }
      const flags = lookB(i) & (FLAG.dense | FLAG.ramp); packLook(1_500_000 + Math.floor(rand() * 1e6), lay.look, i * 2); lay.look[i * 2 + 1] = (lookB(i) | flags) >>> 0; statU[i * 8 + 4] = lookA(i); statU[i * 8 + 5] = lookB(i); stat.addUpdateRange(i * 8 + 4, 4); stat.needsUpdate = true;
      const a = actors.promote(i, lay.x[i]!, lay.y[i]!, lay.z[i]!, lay.yaw[i]!, lookA(i), lookB(i), 'hopIn'); if (a) stagePlay.set(i, a); else hidden[i] = 0; }
  };

  // ---- for speech bubbles
  const source: BubbleSource = {
    nearby(x, z, r, n, out) {
      let k = 0; const push = (id: number, px: number, py: number, pz: number) => { const e = out[k] ?? (out[k] = { id: 0, x: 0, y: 0, z: 0 }); e.id = id; e.x = px; e.y = py; e.z = pz; k++; };
      for (const a of actors.all) if (k < n && a.from < 0 && actors.alive(a) && actors.calm(a) && (a.x - x) ** 2 + (a.z - z) ** 2 < r * r) push(actors.idOf(a), a.x, actors.headY(a), a.z);
      for (let gz = z - r; gz <= z + r + 2 && k < n; gz += 2) for (let gx = x - r; gx <= x + r + 2 && k < n; gx += 2) { const c = lay.cell(gx, gz); if (c < 0) continue;
        for (let q = lay.cellStart[c]!; q < lay.cellStart[c + 1]! && k < n; q++) { const i = lay.cellItems[q]!; if (visible(i) && !hidden[i] && Math.abs(lay.y[i]! - ctx.camera.position.y) < 12 && (lay.x[i]! - x) ** 2 + (lay.z[i]! - z) ** 2 < r * r) push(i, lay.x[i]!, lay.y[i]! + 1.5 * heightOf(lookB(i)), lay.z[i]!); } }
      return k;
    },
    head(id, out) {
      if (id < DYN) { if (id < 0 || id >= N || !visible(id)) return false; const a = stagePlay.get(id); if (hidden[id] && !a) return false; out.x = a?.x ?? lay.x[id]!; out.z = a?.z ?? lay.z[id]!; out.y = a ? actors.headY(a) : lay.y[id]! + 1.5 * heightOf(lookB(id)); return true; }
      const a = actors.byId(id); if (!a || a.scale < 0.5) return false; out.x = a.x; out.y = actors.headY(a); out.z = a.z; return true;
    },
  };
  const parts: Extra[] = [createFinale(ctx, sim, world), createBubbles(ctx, source), createEventActors(ctx, sim, world, fx)];

  setRemaining(sim.state.remaining, true);
  return {
    pickPerson, hitPerson,
    update(dt) {
      R = RINGS[ctx.quality]; clock += dt; if (clock > 7200) { clock -= 7200; for (const p of U.uPulse.value) p.z = -100; } U.uT.value = clock; lastHit.age += dt;
      setRemaining(sim.state.remaining, false); fillGaps(dt); actors.update(dt, ctx.quality); dynTex.needsUpdate = true; fx.update(dt); cull(); for (const p of parts) p.update(dt);
    },
    dispose() {
      for (const f of off) f(); for (const p of parts) p.dispose(); fx.dispose(); ctx.scene.remove(group); for (const k in B) B[k as keyof typeof B].g.dispose(); for (const m of Object.values(mats)) m.dispose(); stat.dispose(); dynTex.dispose(); real.texture.dispose();
    },
  };
}
