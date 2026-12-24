/**
 * Everything the player builds. One instanced batch per machine type, one shared material, all animated parts in one
 * texture; goods, particles and status badges are one draw call each. Reads sim.state and listens to events only.
 */
import * as THREE from 'three';
import { MACHINES } from '@/content/machines';
import { FEEDER_FRONT } from '@/shared/queuePath';
import { STEP, centerOf, footprint, portAt } from '@/shared/grid';
import { type RenderCtx } from '@/shared/render';
import { CELL, SIM_DT, type Dir, type Intern, type Item, type Machine, type MachineDef, type MachineId, type MachineStatus, type MachinesView, type Sim } from '@/shared/types';
import { Batch, type SlotOwner } from './batch';
import { beltCornerE, beltCornerW, beltPose, beltShape, type BeltShape, type Pose } from './belts';
import { Particles, type ParticleKind } from './fx';
import { Goods } from './goods';
import { ITEM_STACK, createItemMesh } from './items';
import { BELT_TOP, clamp01, type Anim, type AnimateFn, type ModelData } from './kit';
import { PartStore, UNI, overlayMaterial } from './material';
import { buildModel, modelOf } from './models';
import { internModel, tubePipeModel } from './models/extras';
import { STATUS_ICON, StatusIcons } from './status';
import { Thumbs } from './thumbs';

const STATUS_CODE: Record<MachineStatus, number> = { ok: 0, idle: 1, noInput: 2, outputBlocked: 3, noPower: 4, noPeople: 2, jammed: 5 };
const LEVEL_SPEED = [1, 1.5, 2.25, 3.4, 5];
const BELTISH = new Set<MachineId>(['belt', 'fastBelt', 'splitter', 'merger', 'tunnel']);
const MIN_LOOP = 0.45;

class Ent implements SlotOwner {
  slot = -1; batch!: Batch; model!: ModelData; base = 0;
  x = 0; z = 0; yaw = 0; radius = 1; hw = 1; hd = 1; mask = 1;
  born = 0; dying = -1; squash = 0; flash = 0; pulse = 0; run = 0; bad = 0; lastStatus: MachineStatus = 'ok';
  t = 0; p = 0; pp = 0; simP = 0; simPrev = 0; eff = 0; level = 1; seed: number;
  far = false;
  readonly mem = new Float32Array(4);
  readonly uid: number; readonly m: Machine; readonly def: MachineDef;
  constructor(m: Machine) { this.m = m; this.uid = m.uid; this.def = MACHINES[m.def]; this.seed = ((m.uid * 2654435761) >>> 0) / 4294967296; }
}
class InternEnt implements SlotOwner {
  slot = -1; base = 0; x0 = 0; z0 = 0; x1 = 0; z1 = 0; yaw = 0; walk = 0; phase = 0; seen = 0;
  readonly ref: { i: Intern }; readonly seed: number;
  constructor(i: Intern) { this.ref = { i }; this.x0 = this.x1 = i.x; this.z0 = this.z1 = i.z; this.seed = (i.uid * 0.618034) % 1; }
}
interface Flight { item: Item; ax: number; ay: number; az: number; bx: number; by: number; bz: number; t: number; wait: number; dur: number; tube: boolean; self: boolean; px: number; py: number; pz: number }

export function createMachines(ctx: RenderCtx, sim: Sim): MachinesView {
  const root = new THREE.Group(); root.name = 'machines'; ctx.scene.add(root);
  const store = new PartStore(), batches = new Map<ModelData, Batch>(), farBatches = new Map<ModelData, Batch>(), ents = new Map<number, Ent>(), dying: Ent[] = [], interns = new Map<number, InternEnt>();
  const goods = new Goods(), flyers = createItemMesh(64), flights: Flight[] = [], fx = new Particles(), icons = new StatusIcons();
  root.add(goods.near.mesh, goods.far.mesh, flyers.mesh, fx.mesh, icons.mesh);
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const shapeW = () => buildModel('belt', beltCornerW, 'beltW'), shapeE = () => buildModel('belt', beltCornerE, 'beltE');
  const byUid = (uid: number) => sim.state.machines.get(uid), at = (x: number, y: number) => sim.machineAt(x, y);
  const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0 }, shape: BeltShape = { shape: 0, mask: 0 };
  let time = 0, beltsDirty = false, lastTick = -1, clearLater = false;

  const batchFor = (m: ModelData): Batch => { let b = batches.get(m); if (!b) batches.set(m, (b = new Batch(root, m, 16))); return b; };

  const farFor = (m: ModelData): Batch => { let b = farBatches.get(m); if (!b) farBatches.set(m, (b = new Batch(root, m, 16, true))); return b; };
  /** Moves a machine between the detailed and the far batch. */
  function setFar(e: Ent, far: boolean): void { e.far = far; e.batch.remove(e); e.batch = far ? farFor(e.model) : batchFor(e.model); e.batch.add(e); pose_(e); sync(e); }

  // ---------- part matrices ----------
  const world = new Float32Array(64 * 12); // composed matrices of the current model, for parents
  function writeParts(model: ModelData, base: number): void {
    const d = store.data, ps = model.parts;
    for (let i = 1; i < ps.length; i++) {
      const p = ps[i]!, cx = Math.cos(p.rx), sx = Math.sin(p.rx), cy = Math.cos(p.ry), sy = Math.sin(p.ry), cz = Math.cos(p.rz), sz = Math.sin(p.rz);
      // R = Rx * Ry * Rz (three's XYZ order), then scale
      let a = cy * cz * p.sx, b = -cy * sz * p.sy, c = sy * p.sz, e = (cx * sz + sx * sy * cz) * p.sx, f = (cx * cz - sx * sy * sz) * p.sy, g = -sx * cy * p.sz, h = (sx * sz - cx * sy * cz) * p.sx, k = (sx * cz + cx * sy * sz) * p.sy, l = cx * cy * p.sz;
      let tx = p.px + p.x - (a * p.px + b * p.py + c * p.pz), ty = p.py + p.y - (e * p.px + f * p.py + g * p.pz), tz = p.pz + p.z - (h * p.px + k * p.py + l * p.pz);
      if (p.parent) {
        const o = p.parent.index * 12, w = world, A = w[o]!, B = w[o + 1]!, C = w[o + 2]!, X = w[o + 3]!, E = w[o + 4]!, F = w[o + 5]!, G = w[o + 6]!, Y = w[o + 7]!, H = w[o + 8]!, K = w[o + 9]!, L = w[o + 10]!, Z = w[o + 11]!;
        const a2 = A * a + B * e + C * h, b2 = A * b + B * f + C * k, c2 = A * c + B * g + C * l, e2 = E * a + F * e + G * h, f2 = E * b + F * f + G * k, g2 = E * c + F * g + G * l, h2 = H * a + K * e + L * h, k2 = H * b + K * f + L * k, l2 = H * c + K * g + L * l;
        const x2 = A * tx + B * ty + C * tz + X, y2 = E * tx + F * ty + G * tz + Y, z2 = H * tx + K * ty + L * tz + Z;
        a = a2; b = b2; c = c2; e = e2; f = f2; g = g2; h = h2; k = k2; l = l2; tx = x2; ty = y2; tz = z2;
      }
      const w = i * 12; world[w] = a; world[w + 1] = b; world[w + 2] = c; world[w + 3] = tx; world[w + 4] = e; world[w + 5] = f; world[w + 6] = g; world[w + 7] = ty; world[w + 8] = h; world[w + 9] = k; world[w + 10] = l; world[w + 11] = tz;
      const o = (base + i - 1) * 12; for (let j = 0; j < 12; j++) d[o + j] = world[w + j]!;
    }
  }
  function restParts(model: ModelData, base: number): void { for (const p of model.parts) p.reset(); writeParts(model, base); }

  // ---------- animation context (one object, reused) ----------
  let cur: Ent | null = null, ex = 0, ez = 0, ec = 1, es = 0, near = true;
  const anim: Anim = {
    t: 0, time: 0, dt: 0, p: 0, run: 0, status: 'ok', level: 1, seed: 0, fillIn: 0, fillOut: 0, pulse: 0, mem: new Float32Array(4),
    hit(v) { const a = cur ? cur.pp : 0, b = anim.p; return a !== b && (a < b ? a < v && b >= v : a < v || b >= v); },
    chance(ps) { return near && fx.rand() < ps * anim.dt; },
    emit(kind: ParticleKind, x, y, z, n = 1, vx = 0, vy = 0, vz = 0) { if (near) fx.spawn(kind, ex + x * ec + z * es, y, ez - x * es + z * ec, n, vx * ec + vz * es, vy, -vx * es + vz * ec); },
  };
  const animate = (e: Ent, fn: AnimateFn, dt: number): void => {
    const m = e.m; cur = e; ex = e.x; ez = e.z; ec = Math.cos(e.yaw); es = Math.sin(e.yaw);
    anim.t = e.t; anim.time = time + e.seed * 50; anim.dt = dt; anim.p = e.p; anim.run = e.run; anim.status = m.status; anim.level = m.level; anim.seed = e.seed; anim.pulse = e.pulse; anim.mem = e.mem;
    anim.fillIn = e.def.bufferIn ? clamp01(m.input.length / e.def.bufferIn) : 0; anim.fillOut = e.def.bufferOut ? clamp01(m.output.length / e.def.bufferOut) : 0;
    const ps = e.model.parts; for (let i = 0; i < ps.length; i++) ps[i]!.reset();
    fn(anim); writeParts(e.model, e.base); cur = null;
  };

  // ---------- machines ----------
  function place(e: Ent): void {
    const m = e.m, f = footprint(e.def, m.dir), c = centerOf(e.def, m.x, m.y, m.dir);
    e.x = c.x; e.z = c.z; e.yaw = -m.dir * Math.PI / 2; e.hw = f.w - 0.08; e.hd = f.h - 0.08; e.level = m.level; e.eff = e.def.cycle / LEVEL_SPEED[m.level - 1]!;
    e.radius = Math.hypot(f.w, f.h, e.model.height / 2) + 0.5;
  }
  function assign(e: Ent, model: ModelData): void {
    if (e.model === model) return;
    if (e.batch) { e.batch.remove(e); store.release(e.base, e.model.parts.length - 1); }
    e.model = model; e.batch = e.far ? farFor(model) : batchFor(model); e.batch.add(e); e.base = store.alloc(model.parts.length - 1); restParts(model, e.base);
  }
  function addMachine(m: Machine, pop: boolean): Ent {
    const e = new Ent(m); assign(e, modelOf(m.def)); place(e); e.born = pop ? 0 : 1; e.simP = e.simPrev = e.p = m.progress; ents.set(m.uid, e); pose_(e); sync(e);
    if (BELTISH.has(m.def) || e.def.outputs.length) beltsDirty = true;
    return e;
  }
  function pose_(e: Ent): void {
    let s = 1, y = 1;
    if (e.dying >= 0) { const k = 1 - e.dying; s = k * (1 + 0.5 * e.dying); y = k * k; }
    else if (e.born < 1) { const t = e.born; const w = 1 + Math.sin(t * Math.PI * 2.5) * 0.24 * (1 - t); y = Math.min(1, t * 5) * w; s = Math.min(1, 0.6 + t * 2.5) * (2 - w); }
    if (e.squash > 0) { const w = Math.sin((1 - e.squash) * 11) * 0.09 * e.squash; y *= 1 + w; s *= 1 - w * 0.7; }
    e.batch.setMatrix(e.slot, e.x, 0, e.z, e.yaw, Math.max(0.001, s), Math.max(0.001, y), Math.max(0.001, s));
  }
  function sync(e: Ent): void {
    const m = e.m; e.batch.setInst(e.slot, e.base, m.def === 'belt' || m.def === 'fastBelt' ? e.mask : 1 << (m.level - 1), m.level, STATUS_CODE[m.status]);
    e.batch.setFx(e.slot, e.flash, m.def === 'fastBelt' ? Math.min(11, 8 * (0.8 + m.level * 0.2)) : m.def === 'belt' ? Math.min(9, 3 * LEVEL_SPEED[m.level - 1]!) : 1.6, m.def === 'fastBelt' ? 2 : e.seed, Math.round(e.run * 16) / 16);
  }
  function dust(e: Ent, n: number): void { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; fx.spawn('dust', e.x + Math.cos(a) * e.hw, 0.15, e.z + Math.sin(a) * e.hd, 1, Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6); } }
  function kill(uid: number): void {
    const e = ents.get(uid); if (!e) return; ents.delete(uid); e.dying = 0; dying.push(e); dust(e, 6 + e.def.w * e.def.h * 2);
    if (hlUid === uid) hlUid = null; beltsDirty = true;
  }
  function updateBelts(): void {
    beltsDirty = false;
    for (const e of ents.values()) if (e.m.def === 'belt' || e.m.def === 'fastBelt') {
      beltShape(e.m, at, byUid, shape); e.mask = shape.mask;
      const model = shape.shape === 0 ? modelOf('belt') : shape.shape === 1 ? shapeW() : shapeE();
      if (model !== e.model) { assign(e, model); pose_(e); }
      sync(e);
    }
    updatePipes();
  }

  // ---------- tube mail lines ----------
  interface Pipe extends SlotOwner { a: number; b: number }
  let pipes: Pipe[] = [];
  const PIPE_Y = 3.0;
  function updatePipes(): void {
    const model = tubePipeModel(), b = batchFor(model); for (const p of pipes) b.remove(p); pipes = [];
    for (const e of ents.values()) if (e.m.def === 'tubeMail' && e.m.link !== null) {
      const o = ents.get(e.m.link); if (!o || (o.m.link === e.uid && o.uid < e.uid)) continue;
      const p: Pipe = { slot: -1, a: e.uid, b: o.uid }; b.add(p); pipes.push(p);
      const dx = o.x - e.x, dz = o.z - e.z, l = Math.hypot(dx, dz);
      b.setMatrix(p.slot, (e.x + o.x) / 2, PIPE_Y, (e.z + o.z) / 2, Math.atan2(dx, dz), 1, 1, Math.max(0.1, l)); b.setInst(p.slot, 0, 127, 1, 0); b.setFx(p.slot, 0, 0, 0, 1);
    }
  }

  // ---------- interns ----------
  function syncInterns(tick: number): void {
    const model = internModel(), b = batchFor(model), list = sim.state.interns;
    for (let k = 0; k < list.length; k++) {
      const i = list[k]!; let e = interns.get(i.uid);
      if (!e) { e = new InternEnt(i); e.base = store.alloc(model.parts.length - 1); restParts(model, e.base); b.add(e); interns.set(i.uid, e); fx.spawn('dust', i.x, 0.3, i.z, 6); }
      e.ref.i = i; e.x0 = e.x1; e.z0 = e.z1; e.x1 = i.x; e.z1 = i.z; e.seen = tick; if (Math.hypot(e.x1 - e.x0, e.z1 - e.z0) > 3) { e.x0 = e.x1; e.z0 = e.z1; }
      for (let j = 0; j < i.carrying.length && j < 12; j++) goods.put(i.carrying[j]!, i.x + Math.sin(e.yaw) * 0.5, 0.78 + j * ITEM_STACK * 0.8, i.z + Math.cos(e.yaw) * 0.5, e.yaw, 0);
    }
    for (const [uid, e] of interns) if (e.seen !== tick) { store.release(e.base, model.parts.length - 1); b.remove(e); interns.delete(uid); }
  }
  function updateInterns(dt: number, a: number): void {
    if (!interns.size) return; const model = internModel(), b = batchFor(model), ps = model.parts;
    for (const e of interns.values()) {
      const x = e.x0 + (e.x1 - e.x0) * a, z = e.z0 + (e.z1 - e.z0) * a, dx = e.x1 - e.x0, dz = e.z1 - e.z0, v = Math.hypot(dx, dz) / SIM_DT;
      e.walk += (Math.min(1, v / 2) - e.walk) * Math.min(1, dt * 10); e.phase += dt * (3 + v * 2.6) * (0.2 + e.walk);
      if (v > 0.2) { let d = Math.atan2(dx, dz) - e.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; e.yaw += d * Math.min(1, dt * 9); }
      for (let i = 0; i < ps.length; i++) ps[i]!.reset();
      const s = Math.sin(e.phase), carry = e.ref.i.carrying.length > 0, body = ps[1]!, L = ps[2]!, R = ps[3]!;
      body.y = Math.abs(s) * 0.09 * e.walk; body.rz = s * 0.07 * e.walk; body.rx = 0.1 * e.walk; body.sy = 1 + Math.sin(time * 2.4 + e.seed * 9) * 0.015 - Math.abs(s) * 0.03 * e.walk;
      if (carry) { L.x = -0.13; R.x = 0.13; L.z = R.z = 0.34; L.y = R.y = 0.08; } else { L.z = s * 0.22 * e.walk; R.z = -s * 0.22 * e.walk; L.y = Math.abs(s) * 0.05; R.y = Math.abs(s) * 0.05; }
      if (ps[4]) ps[4].ry = time * 6 + e.phase;
      writeParts(model, e.base); b.setMatrix(e.slot, x, 0, z, e.yaw); b.setInst(e.slot, e.base, 127, 1, 0); b.setFx(e.slot, 0, 0, e.seed, 1);
    }
  }

  // ---------- goods ----------
  /** Same flights by item id: hubs keep hundreds in the air while thousands of goods ask every tick. */
  const inAir = new Map<number, Flight>();
  function flightOf(id: number): Flight | null { const f = inAir.get(id); if (!f) return null; inAir.delete(id); const i = flights.indexOf(f); if (i >= 0) flights.splice(i, 1); return f; }
  function show(it: Item, x: number, y: number, z: number, yaw: number, tilt: number, belt = false): void {
    const f = flights.length ? flightOf(it.id) : null; if (f) goods.put(it, x, y, z, yaw, tilt, f.px, f.py, f.pz); else goods.put(it, x, y, z, yaw, tilt, NaN, 0, 0, belt);
  }
  function tickMachine(e: Ent): void {
    const m = e.m; e.simPrev = e.simP; e.simP = m.progress; if (e.def.manual && e.simP < e.simPrev - 0.01) e.mem[3] = 1;
    let d = e.simP - e.simPrev; if (d < 0) d += 1; if (d > 1e-4 && m.status === 'ok') { const eff = SIM_DT / d; e.eff += (Math.min(eff, e.eff * 1.5) - e.eff) * 0.1; }
    if (m.level !== e.level) { place(e); }
    if (m.belt.length) {
      const c = m.belt, tun = m.def === 'tunnel'; let kind: Parameters<typeof beltPose>[0] = m.def === 'splitter' ? 'splitter' : m.def === 'merger' ? 'merger' : 'belt';
      if (tun) { const o = m.link !== null ? byUid(m.link) : undefined; if (o) { const s = STEP[m.dir]!; kind = (o.x - m.x) * s.x + (o.y - m.y) * s.y > 0 ? 'tunnelIn' : 'tunnelOut'; } }
      for (let i = 0; i < c.length; i++) {
        const b = c[i]!; beltPose(kind, m.dir, b.from, e.mask < 127 && e.mask & 64 ? b.t * 0.76 : b.t, pose); // stop short of an open end
        let gap = 9; for (let j = 0; j < c.length; j++) { const q = c[j]!.t - b.t; if (j !== i && q >= 0 && q < gap) gap = q; } // shingle when packed, like a newspaper belt
        const tilt = gap * CELL < 0.95 || (gap === 9 && c.length > 2) ? 0.2 : 0;
        show(b.item, e.x + pose.x, BELT_TOP + 0.012 + pose.y + tilt * 0.42, e.z + pose.z, pose.yaw, tilt, true);
      }
    }
    const S = e.model.slots; if (!S.length) return;
    const ec_ = Math.cos(e.yaw), es_ = Math.sin(e.yaw); let ni = 0, no = 0;
    for (let k = 0; k < S.length; k++) {
      const s = S[k]!, list = s.kind === 'in' ? m.input : m.output; let at0 = s.kind === 'in' ? ni : no; const n = Math.min(s.max, list.length - at0);
      for (let i = 0; i < n; i++) { const x = s.x + s.dx * i, z = s.z + s.dz * i, it = list[at0 + i]!; show(it, e.x + x * ec_ + z * es_, s.y + s.dy * i, e.z - x * es_ + z * ec_, e.yaw + s.yaw + (((it.id * 37) % 11) - 5) * 0.012, 0); }
      at0 += Math.max(0, n); if (s.kind === 'in') ni = at0; else no = at0;
    }
  }
  function updateFlights(dt: number): void {
    flyers.begin();
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]!; if (f.wait > 0) { f.wait -= dt; continue; } f.t += dt; if (f.t > f.dur + (f.self ? 0 : 0.6)) { if (f.self) { fx.spawn('paper', f.px, f.py, f.pz, 5); fx.spawn('heart', f.px, f.py + 0.8, f.pz, 1); } flights.splice(i, 1); inAir.delete(f.item.id); continue; }
      const k = Math.min(1, f.t / f.dur); let x = f.ax, y = f.ay, z = f.az, sc = 1, yaw = 0, tilt = 0;
      if (f.tube) {
        const up = PIPE_Y - 1.4, L = Math.hypot(f.bx - f.ax, f.bz - f.az), tot = up * 2 + L, s = k * tot; sc = 0.42;
        if (s < up) y = 1.4 + s; else if (s < up + L) { const q = (s - up) / L; x += (f.bx - f.ax) * q; z += (f.bz - f.az) * q; y = PIPE_Y; } else { x = f.bx; z = f.bz; y = PIPE_Y - (s - up - L); }
        yaw = Math.atan2(f.bx - f.ax, f.bz - f.az); if (k >= 1) sc = 0;
      } else {
        const L = Math.hypot(f.bx - f.ax, f.bz - f.az); x += (f.bx - f.ax) * k; z += (f.bz - f.az) * k; y = f.ay + (f.by - f.ay) * k + 4 * k * (1 - k) * (2 + L * 0.22);
        yaw = Math.atan2(f.bx - f.ax, f.bz - f.az) + Math.PI; tilt = f.t * 9; if (fx.rand() < dt * 9) fx.spawn('paper', x, y, z, 1, 0, -1, 0, 0.8);
      }
      f.px = x; f.py = y; f.pz = z; if (sc > 0) flyers.add(f.item, x, y, z, yaw, tilt, sc);
    }
    flyers.end();
  }

  function rebuild(): void {
    for (const b of batches.values()) b.clear(); for (const b of farBatches.values()) b.clear();
    for (const e of ents.values()) store.release(e.base, e.model.parts.length - 1); for (const e of dying) store.release(e.base, e.model.parts.length - 1);
    const im = interns.size ? internModel().parts.length - 1 : 0; for (const e of interns.values()) store.release(e.base, im);
    ents.clear(); dying.length = 0; interns.clear(); pipes = []; flights.length = 0; inAir.clear(); goods.clear(); hlUid = null; lastTick = -1;
    for (const m of sim.state.machines.values()) addMachine(m, false);
    beltsDirty = true; clearLater = true;
  }

  // ---------- highlight and ghost ----------
  const outline = overlayMaterial('outline'), ghostMat = overlayMaterial('ghost');
  let hlUid: number | null = null, hlMesh: THREE.InstancedMesh | null = null, hlModel: ModelData | null = null;
  const overlay = (model: ModelData, mat: THREE.Material): THREE.InstancedMesh => {
    const g = new THREE.BufferGeometry(); for (const k of Object.keys(model.geometry.attributes)) g.setAttribute(k, model.geometry.attributes[k]!); g.setIndex(model.geometry.index); g.setDrawRange(model.near[0], model.near[1]);
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); g.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, 1]), 4));
    const m = new THREE.InstancedMesh(g, mat, 1); m.frustumCulled = false; root.add(m); return m;
  };
  const drop = (m: THREE.InstancedMesh | null) => { if (m) { m.removeFromParent(); m.dispose(); m.geometry.dispose(); } };
  function updateHighlight(): void {
    const e = hlUid === null ? undefined : ents.get(hlUid);
    if (!e) { if (hlMesh) hlMesh.visible = false; return; }
    if (hlModel !== e.model) { drop(hlMesh); hlMesh = overlay(e.model, outline); hlModel = e.model; }
    const h = hlMesh!, a = h.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute; h.visible = true;
    a.setXYZW(0, e.base, e.batch.inst.array[e.slot * 4 + 1]!, e.m.level, 0); a.needsUpdate = true;
    h.instanceMatrix.array.set(e.batch.mesh.instanceMatrix.array.subarray(e.slot * 16, e.slot * 16 + 16)); h.instanceMatrix.needsUpdate = true;
  }
  let ghost: { def: MachineId; x: number; y: number; dir: Dir; valid: boolean } | null = null, gMesh: THREE.InstancedMesh | null = null, gDef: MachineId | null = null, gBase = 0, gx = 0, gz = 0, gyaw = 0, gPop = 0;
  const arrowGeo = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.17, 0.45], [0.17, 0.45], [0.17, 0], [0.42, 0], [0, -0.5], [-0.42, 0], [-0.17, 0]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
  arrowGeo.rotateX(Math.PI / 2); // tip towards -Z
  const arrows = new THREE.InstancedMesh(arrowGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 }), 8), cIn = new THREE.Color(0x4f86d0), cOut = new THREE.Color(0xe8804e), mm = new THREE.Matrix4();
  arrows.visible = false; arrows.frustumCulled = false; arrows.renderOrder = 4; root.add(arrows);
  function updateGhost(dt: number): void {
    if (!ghost) { if (gMesh) gMesh.visible = false; arrows.visible = false; return; }
    const g = ghost, def = MACHINES[g.def], c = centerOf(def, g.x, g.y, g.dir), yaw = -g.dir * Math.PI / 2, model = modelOf(g.def);
    if (gDef !== g.def) {
      drop(gMesh); if (gDef) store.release(gBase, modelOf(gDef).parts.length - 1); gMesh = overlay(model, ghostMat); gMesh.renderOrder = 3; gDef = g.def; gBase = store.alloc(model.parts.length - 1); restParts(model, gBase); gPop = 0; gx = c.x; gz = c.z; gyaw = yaw;
    }
    const m = gMesh!; if (!m.visible) { gx = c.x; gz = c.z; gyaw = yaw; gPop = 0; } m.visible = true; gPop = Math.min(1, gPop + dt * 6);
    const k = 1 - Math.exp(-dt * 24); gx += (c.x - gx) * k; gz += (c.z - gz) * k; let dy = yaw - gyaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2; gyaw += dy * k;
    const s = 0.85 + 0.15 * gPop + Math.sin(time * 5) * 0.006; mm.makeRotationY(gyaw).scale(v3.set(s, s, s)).setPosition(gx, 0.02, gz); m.setMatrixAt(0, mm); m.instanceMatrix.needsUpdate = true;
    const a = m.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute; a.setXYZW(0, gBase, g.def === 'belt' || g.def === 'fastBelt' ? 107 : 1, 1, 0); a.needsUpdate = true;
    (ghostMat.uniforms.uColor!.value as THREE.Color).set(g.valid ? 0x7ec95a : 0xe0452f);
    let n = 0; const bob = Math.sin(time * 5) * 0.12;
    for (const isIn of [true, false]) for (const p of isIn ? def.inputs : def.outputs) {
      if (n === 8) break; const q = portAt(def, g.x, g.y, g.dir, p), f = STEP[q.side]!, d = 1.65 + (isIn ? -bob : bob), rot = -(isIn ? (q.side + 2) % 4 : q.side) * Math.PI / 2;
      mm.makeRotationY(rot).setPosition((q.cell.x + 0.5) * CELL + f.x * d, 0.62, (q.cell.y + 0.5) * CELL + f.y * d); arrows.setMatrixAt(n, mm); arrows.setColorAt(n++, isIn ? cIn : cOut);
    }
    arrows.count = n; arrows.visible = n > 0; arrows.instanceMatrix.needsUpdate = true; if (arrows.instanceColor) arrows.instanceColor.needsUpdate = true;
  }
  const v3 = new THREE.Vector3();

  // ---------- thumbnails ----------
  const thumbs = new Thumbs(ctx.renderer, store, (scene, id) => {
    const model = modelOf(id), b = new Batch(scene, model, 1), base = store.alloc(model.parts.length - 1), o: SlotOwner = { slot: -1 };
    for (const p of model.parts) p.reset();
    const it: Item = { id: 0, kind: MACHINES[id].consumes ?? 'stamped', value: 1, refinements: [], golden: false }, ot: Item = { ...it, kind: MACHINES[id].produces ?? 'stamped' }, stack = createItemMesh(48);
    stack.begin(); model.slots.forEach((s, k) => { for (let i = 0; i < Math.min(id === 'storage' ? 8 - k * 2 : 3, s.max); i++) stack.add(s.kind === 'in' ? it : ot, s.x + s.dx * i, s.y + s.dy * i, s.z + s.dz * i, s.yaw + ((i * 7) % 5 - 2) * 0.02); }); stack.end(); scene.add(stack.mesh);
    b.add(o); b.setMatrix(0, 0, 0, 0, 0); b.setInst(0, base, id === 'belt' || id === 'fastBelt' ? 107 : 1, 1, 0); b.setFx(0, 0, id === 'fastBelt' ? 8 : 1, id === 'fastBelt' ? 2 : 0, 1); writeParts(model, base);
    return { batch: b, done: () => { stack.dispose(); store.release(base, model.parts.length - 1); } };
  });
  let thumbWait = 1.5;

  // ---------- events ----------
  const offs = [
    sim.on('built', ({ uid }) => { const m = byUid(uid); if (m && !ents.has(uid)) { const e = addMachine(m, true); dust(e, 5 + e.def.w * e.def.h * 2); } }),
    sim.on('demolished', ({ uid }) => kill(uid)),
    sim.on('changed', ({ uid }) => {
      const e = ents.get(uid); if (!e) return; const up = e.m.level > e.level, ox = e.x, oz = e.z, oy = e.yaw; place(e); e.squash = 1; beltsDirty = true;
      if (up) { e.flash = 1; fx.spawn('ring', e.x, 0.3, e.z, 1, 0, 0, 0, e.hw * 1.3); for (let i = 0; i < 10; i++) { const a = i * 0.628; fx.spawn('star', e.x + Math.cos(a) * e.hw, 0.4 + (i % 3) * 0.4, e.z + Math.sin(a) * e.hd, 1, Math.cos(a), 1.6, Math.sin(a)); } } else if (e.x !== ox || e.z !== oz || e.yaw !== oy) dust(e, 6);
    }),
    sim.on('produced', ({ uid }) => { const e = ents.get(uid); if (e) { e.pulse = 1; if (e.def.manual) e.mem[3] = 1; } }),
    sim.on('stamped', ({ uid, grade }) => { const e = ents.get(uid); if (!e) return; e.squash = Math.max(e.squash, 0.6); e.mem[3] = 1; if (grade === 'perfect') fx.spawn('star', e.x, 1.2, e.z, 9, 0, 1, 0); else if (grade === 'ok') fx.spawn('paper', e.x, 1.1, e.z, 3); else fx.spawn('dust', e.x, 1.1, e.z, 3); }),
    sim.on('served', ({ uid, golden }) => { const e = uid === null ? undefined : ents.get(uid); if (!e) return; e.pulse = 1; const c = ctx.camera.position; if ((c.x - e.x) ** 2 + (c.z - e.z) ** 2 < 2500) { fx.spawn('coin', e.x, Math.min(2.2, e.model.height), e.z, golden ? 10 : 2); if (golden) fx.spawn('star', e.x, 2, e.z, 8); } }),
    sim.on('launched', ({ from, to, item }) => {
      const a = ents.get(from), b = ents.get(to); if (!a || !b) return; const tube = a.m.def === 'tubeMail', f = STEP[a.m.dir]!; a.pulse = 1;
      if (flights.length > 400) return; // an unlinked cannon fires into the waiting crowd
      const self = from === to, j = flights.length ? flights[flights.length - 1]! : null, wait = !tube && j && j.t < 0.001 ? j.wait + 0.07 : 0, bx = self ? FEEDER_FRONT.x + (fx.rand() - 0.5) * 22 : b.x + (fx.rand() - 0.5) * (tube ? 0 : 0.7), bz = self ? FEEDER_FRONT.z + 1 + fx.rand() * 3 : b.z;
      const L = Math.hypot(b.x - a.x, b.z - a.z), tx = !tube, dur = self ? 0.7 + Math.hypot(bx - a.x, bz - a.z) / 25 : 0.4 + L / 25; // same time as the sim
      flights.push({ item, ax: a.x + (tx ? f.x * 1.4 : 0), ay: tx ? 2.6 : 1.4, az: a.z + (tx ? f.y * 1.4 : 0), bx, by: self ? 1.2 : Math.min(2.2, b.model.height), bz, t: 0, wait, dur, tube, self, px: a.x, py: 1.4, pz: a.z }); inAir.set(item.id, flights[flights.length - 1]!);
    }),
    sim.on('loaded', rebuild),
  ];
  rebuild();

  function update(dt: number, alpha: number): void {
    dt = Math.min(dt, 0.1); time += dt; UNI.uTime.value = time; near = true;
    fx.density = ctx.quality === 'low' ? 0.5 : 1;
    // the event stream normally keeps us in sync; this only heals missed events
    if (ents.size !== sim.state.machines.size) { for (const m of sim.state.machines.values()) if (!ents.has(m.uid)) addMachine(m, true); for (const uid of ents.keys()) if (!sim.state.machines.has(uid)) kill(uid); }
    if (beltsDirty) updateBelts();
    const st = sim.state.time, cam = ctx.camera.position;
    if (st !== lastTick || clearLater) {
      clearLater = false; lastTick = st; tickNo++; goods.begin(); for (const e of ents.values()) tickMachine(e); syncInterns(tickNo); goods.end();
    }
    pv.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    const farAt = ctx.quality === 'low' ? 18 : ctx.quality === 'medium' ? 30 : 55;
    icons.begin();
    for (const e of ents.values()) {
      const m = e.m, moving = e.born < 1 || e.squash > 0, d2 = (cam.x - e.x) ** 2 + (cam.z - e.z) ** 2 + cam.y * cam.y, lim = farAt * (e.far ? 0.92 : 1);
      if (d2 > lim * lim !== e.far) setFar(e, !e.far);
      if (moving) { e.born = Math.min(1, e.born + dt * 2.2); e.squash = Math.max(0, e.squash - dt * 1.8); pose_(e); }
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 1.6);
      if (e.pulse > 0) e.pulse = Math.max(0, e.pulse - dt * 2.6);
      const passive = e.def.cycle === 0, want = m.status === 'ok' || (passive && m.status === 'idle') ? 1 : 0;
      e.run += (want - e.run) * Math.min(1, dt * (want ? 7 : 2.5)); if (e.run < 0.01) e.run = 0; else if (e.run > 0.99) e.run = 1; e.t += dt * e.run;
      e.pp = e.p;
      if (passive) e.p = (e.t * 0.5) % 1;
      else if (e.eff >= MIN_LOOP) { let a = e.simPrev, b = e.simP; if (b < a - 0.001) b += 1; e.p = (a + (b - a) * Math.min(1, alpha)) % 1; }
      else e.p = (e.p + (dt * e.run) / MIN_LOOP) % 1;
      const icon = STATUS_ICON[m.status]; e.bad = icon ? Math.min(6, e.bad + dt) : Math.max(0, e.bad - dt * 6);
      sphere.center.set(e.x, e.model.height / 2, e.z); sphere.radius = e.radius; const seen = frustum.intersectsSphere(sphere);
      const calm = m.status === 'noInput', late = calm ? 3.5 : 1.2; // waiting is normal, so its badge comes later and smaller
      if (seen && icon && e.bad > late && !BELTISH.has(m.def)) { const k = clamp01((e.bad - late) * 4); icons.add(icon, e.x, e.model.height + 0.35 + Math.sin(time * 2.4 + e.seed * 6) * 0.06, e.z, (calm ? 0.72 : 0.95) * (k + Math.sin(k * Math.PI) * 0.25), k); }
      if (!seen) continue;
      sync(e);
      const f = e.model.animate; if (f) { near = (cam.x - e.x) ** 2 + (cam.z - e.z) ** 2 < 3600; animate(e, f, dt); near = true; }
      if (e.mem[3]! > 0) e.mem[3] = Math.max(0, e.mem[3]! - dt * 3.5);
    }
    icons.end();
    for (let i = dying.length - 1; i >= 0; i--) { const e = dying[i]!; e.dying += dt * 4.5; if (e.dying >= 1) { e.batch.remove(e); store.release(e.base, e.model.parts.length - 1); dying.splice(i, 1); } else pose_(e); }
    updateInterns(dt, Math.min(1, alpha)); goods.update(dt, Math.min(1, alpha), cam.x, cam.z, farAt * 0.8); updateFlights(dt); fx.update(dt); updateHighlight(); updateGhost(dt);
    store.tex.needsUpdate = true;
    if (thumbWait > 0) thumbWait -= dt; else { thumbs.env = ctx.scene.environment; thumbWait = thumbs.step() ? 0.12 : 1e9; }
  }
  let tickNo = 0;

  return {
    update,
    pick(o, d, max) {
      let best = max, uid = -1;
      for (const e of ents.values()) {
        const x = e.x - o.x, z = e.z - o.z; if (x * x + z * z > (max + e.radius) ** 2) continue;
        let t0 = 0, t1 = best; const h = Math.max(0.45, e.model.height);
        for (let k = 0; k < 3; k++) {
          const p = k === 0 ? o.x - e.x : k === 1 ? o.y - h / 2 : o.z - e.z, v = k === 0 ? d.x : k === 1 ? d.y : d.z, H = k === 0 ? e.hw : k === 1 ? h / 2 : e.hd;
          if (Math.abs(v) < 1e-8) { if (Math.abs(p) > H) t1 = -1; continue; }
          const a = (-H - p) / v, b = (H - p) / v; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
        }
        if (t0 <= t1 && t0 < best) { best = t0; uid = e.uid; }
      }
      return uid < 0 ? null : { uid, distance: best };
    },
    setHighlight(uid) { hlUid = uid; },
    setGhost(g) { ghost = g; },
    icon(def) { thumbs.env = ctx.scene.environment; return thumbs.get(def); },
    dispose() {
      offs.forEach((f) => f()); for (const b of batches.values()) b.dispose(); for (const b of farBatches.values()) b.dispose(); drop(hlMesh); drop(gMesh); arrows.dispose(); arrowGeo.dispose(); (arrows.material as THREE.Material).dispose();
      outline.dispose(); ghostMat.dispose(); goods.dispose(); flyers.dispose(); fx.dispose(); icons.dispose(); thumbs.dispose(); store.tex.dispose(); root.removeFromParent();
    },
  };
}

export { createItemMesh, ITEM_SIZE, ITEM_STACK, type ItemMesh } from './items';
