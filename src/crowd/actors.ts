/**
 * Everyone who moves: the feeder strand, visitors at the counters, people leaving, people being shoved. A fixed pool of
 * plain records with a small state machine; each writes its pose into the dynamic texture the crowd shader reads.
 */
import { FEEDER, FEEDER_FRONT } from '@/shared/queuePath';
import { centerOf, footprint } from '@/shared/grid';
import { CELL, type Dir, type Machine, type Quality, type Sim, type WorldView } from '@/shared/types';
import { MACHINES } from '@/content/machines';
import { FLAG, heightOf, packLook } from './look';
import { DYN, DYN_STRIDE, MAX_DYN } from './shader';
import { pathSampler } from './layout';
import type { Fx } from './fx';

const enum St { Free, Feeder, Hold, HopIn, Poof, Go, Wait, Cheer, Skip, Fly }
/** Visitors allowed besides the feeder. */
const POOL: Record<Quality, number> = { low: 56, medium: 120, high: 184 };
const FEED_MAX = 60, SPACING = 0.97, GRAV = 15, OX = -44, OZ = -32, OW = 88, OH = 56;

export interface Actor {
  slot: number; gen: number; st: St; t: number; x: number; y: number; z: number; yaw: number; hop: number; vy: number; vx: number; vz: number;
  tx: number; tz: number; s: number; lane: number; squash: number; up: number; walk: number; wph: number; pitch: number; roll: number; turn: number; hat: number; scale: number; idle: number; grin: number;
  a: number; b: number; uid: number; ord: number; from: number; wob: number; wx: number; wz: number; bx: number; bz: number; spin: number; gold: boolean; fuse: number; next: St; delay: number;
}
const wrap = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

export function createActors(sim: Sim, world: WorldView, fx: Fx, rand: () => number, data: { f: Float32Array; u: Uint32Array }, hooks: { released(figure: number): void; pulse(x: number, z: number, r: number, cheer: boolean): void }) {
  const all: Actor[] = Array.from({ length: MAX_DYN }, (_, slot) => ({ slot, gen: 0, st: St.Free, t: 0, x: 0, y: 0, z: 0, yaw: 0, hop: 0, vy: 0, vx: 0, vz: 0, tx: 0, tz: 0, s: 0, lane: 0, squash: 1, up: 0, walk: 0, wph: 0, pitch: 0, roll: 0, turn: 0, hat: 0, scale: 1, idle: 1, grin: 0, a: 0, b: 0, uid: 0, ord: 0, from: -1, wob: -1, wx: 0, wz: 0, bx: 0, bz: 0, spin: 0, gold: false, fuse: 0, next: St.Skip, delay: 0 }));
  const free: number[] = all.map((_, i) => MAX_DYN - 1 - i), lookWords = new Uint32Array(2);
  let seed = 900_000, movers = 0;
  const alloc = (st: St, x: number, y: number, z: number, yaw: number): Actor | null => {
    const i = free.pop(); if (i === undefined) return null; const d = all[i]!;
    d.gen++; d.st = st; d.t = 0; d.x = x; d.y = y; d.z = z; d.yaw = yaw; d.hop = d.vy = d.vx = d.vz = d.up = d.walk = d.pitch = d.roll = d.turn = d.hat = d.spin = d.grin = d.delay = d.fuse = 0; d.squash = d.scale = d.idle = 1; d.from = -1; d.wob = -1; d.uid = 0; d.ord = 0; d.gold = false; d.next = St.Skip; d.wph = rand() * 6;
    if (st !== St.Feeder) movers++;
    return d;
  };
  const freshLook = (d: Actor) => { packLook(seed++, lookWords, 0); d.a = lookWords[0]!; d.b = lookWords[1]!; };
  const release = (d: Actor) => { if (d.st === St.Free) return; if (d.st !== St.Feeder) movers--; if (d.from >= 0) hooks.released(d.from); d.from = -1; d.st = St.Free; free.push(d.slot); };
  let quality: Quality = 'medium';
  const room = () => movers < POOL[quality];

  // ---- feeder: two strands that meet in front of the player's corner
  const path = pathSampler(FEEDER), FRONT = 14 - FEEDER_FRONT.x, strands: [Actor[], Actor[]] = [[], []], CAP = [15, 45] as const, tmp = { x: 0, y: 0, z: 0, dx: 0, dz: 1 };
  const spot = (lane: number, s: number) => { path.at(s, tmp); if (s < 0) { tmp.x -= s; } else if (s > path.length) tmp.x += s - path.length; if (lane === 1) { tmp.dx = -tmp.dx; tmp.dz = -tmp.dz; } };
  const want = (lane: number, n: number) => { const a = Math.min(CAP[0], Math.ceil(n / 4)); return lane === 0 ? a : Math.min(CAP[1], n - a); };
  const goal = (lane: number, k: number) => (lane === 0 ? FRONT - 0.5 - k * SPACING : FRONT + 0.5 + k * SPACING);
  const enroll = (lane: number, instant: boolean) => {
    const q = strands[lane]!, g = goal(lane, q.length), last = q[q.length - 1]; let s = g; if (!instant) { const edge = lane === 0 ? -1.5 : path.length + 1.5; s = lane === 0 ? Math.min(edge, (last?.s ?? edge) - 0.9) : Math.max(edge, (last?.s ?? edge) + 0.9); }
    spot(lane, s); const d = alloc(St.Feeder, tmp.x, 0, tmp.z, Math.atan2(tmp.dx, tmp.dz)); if (!d) return false; d.lane = lane; d.s = s; freshLook(d); d.y = floorAt(d.x, d.z); if (!instant) d.scale = 0.01; d.bx = (rand() - 0.5) * 0.3; d.bz = (rand() - 0.5) * 0.5; q.push(d); return true;
  };
  const leaveStrand = (d: Actor) => { for (const q of strands) { const i = q.indexOf(d); if (i >= 0) { q.splice(i, 1); movers++; return; } } };
  let turn = 0;
  /** Next visitor from the head of the queue. */
  const front = (): Actor | null => {
    turn = (turn + 1) % 4; const first = turn === 0 ? 0 : 1; for (let k = 0; k < 2; k++) { const lane = (first + k) % 2, d = strands[lane]![0]; if (d && d.wob < 0 && Math.abs(d.s - FRONT) < 4) { leaveStrand(d); return d; } } return null;
  };

  // ---- terrain: visitors hop over belts and desks instead of walking through them
  const block = new Float32Array(OW * OH); let dirty = true;
  const mapMachines = () => {
    dirty = false; block.fill(0);
    for (const m of sim.state.machines.values()) { const def = MACHINES[m.def]; if (!def) continue; const f = footprint(def, m.dir), h = def.category === 'transport' && def.w === 1 && def.h === 1 ? 0.55 : def.id === 'rope' || def.id === 'walkway' ? 0 : def.id === 'foldingTable' ? 0.9 : def.w * def.h > 6 ? 2.6 : 1.5;
      for (let i = 0; i < f.w; i++) for (let j = 0; j < f.h; j++) { const cx = m.x + i - OX, cz = m.y + j - OZ; if (cx >= 0 && cz >= 0 && cx < OW && cz < OH) block[cz * OW + cx] = h; } }
  };
  const blockAt = (x: number, z: number) => { const cx = Math.floor(x / CELL) - OX, cz = Math.floor(z / CELL) - OZ; return cx < 0 || cz < 0 || cx >= OW || cz >= OH ? 0 : block[cz * OW + cx]!; };
  const floorAt = (x: number, z: number) => { const h = world.groundHeight(x, z); return h > -1 && h < 6 ? h : 0; };

  // ---- counters and launchers, refreshed a few times per second
  const counters: { uid: number; x: number; z: number; ox: number; oz: number; line: number; r: number }[] = [], launchers: { uid: number; x: number; z: number; dir: Dir; kind: 'slide' | 'trampoline' | 'peopleCannon' }[] = [];
  let scan = 0;
  const frontOf = (m: Machine) => {
    const def = MACHINES[m.def], c = centerOf(def, m.x, m.y, m.dir), side = (m.dir % 4) as Dir, ox = side === 1 ? 1 : side === 3 ? -1 : 0, oz = side === 0 ? -1 : side === 2 ? 1 : 0, r = def.h * CELL * 0.5; return { x: c.x + ox * r, z: c.z + oz * r, ox, oz, r };
  };
  const survey = () => {
    counters.length = 0; launchers.length = 0;
    for (const m of sim.state.machines.values()) { const def = MACHINES[m.def]; if (!def) continue;
      if (def.category === 'counter' && counters.length < 40) { const f = frontOf(m); let line = 0; for (const d of all) if ((d.st === St.Wait || d.st === St.Go) && d.uid === m.uid) line++; counters.push({ uid: m.uid, x: f.x, z: f.z, ox: f.ox, oz: f.oz, line, r: f.r }); }
      else if (m.def === 'slide' || m.def === 'trampoline' || m.def === 'peopleCannon') { const c = centerOf(def, m.x, m.y, m.dir); launchers.push({ uid: m.uid, x: c.x, z: c.z, dir: m.dir, kind: m.def }); } }
  };
  const lineSpot = (uid: number, ord: number, d: Actor) => { for (const c of counters) if (c.uid === uid) { d.tx = c.x + c.ox * (0.75 + ord * 1.05) + c.oz * ((d.slot % 5) - 2) * 0.06; d.tz = c.z + c.oz * (0.75 + ord * 1.05) + c.ox * ((d.slot % 5) - 2) * 0.06; return c; } return null; };
  const sendTo = (uid: number, ord: number): boolean => { if (!room()) return false; const d = front(); if (!d) return false; d.st = St.Go; d.next = St.Wait; d.t = 0; d.uid = uid; d.ord = ord; lineSpot(uid, ord, d); return true; };

  const launcherNear = (x: number, z: number, reach: number) => { let best = null as (typeof launchers)[number] | null, bd = reach; for (const l of launchers) { const d = Math.hypot(l.x - x, l.z - z) * (l.kind === 'peopleCannon' ? 0.4 : l.kind === 'trampoline' ? 0.8 : 1); if (d < bd) { bd = d; best = l; } } return best; };
  const launch = (d: Actor, l: (typeof launchers)[number]) => {
    d.st = St.Fly; d.t = 0; d.x = l.x; d.z = l.z; d.y = floorAt(l.x, l.z); d.up = 1; d.walk = 0; d.idle = 0; d.grin = 1; d.squash = 1.35; const away = (rand() - 0.5) * 1.1;
    const side = l.x + (rand() - 0.5) * 30 > 0 ? 1 : -1, a = l.kind === 'slide' ? Math.PI - l.dir * (Math.PI / 2) + away * 0.6 : Math.PI - side * (0.75 + rand() * 0.75), v = l.kind === 'peopleCannon' ? 30 + rand() * 12 : l.kind === 'trampoline' ? 9 + rand() * 4 : 13 + rand() * 4;
    d.vx = Math.sin(a) * v; d.vz = Math.cos(a) * v; d.vy = l.kind === 'peopleCannon' ? 24 + rand() * 8 : l.kind === 'trampoline' ? 19 + rand() * 4 : 10 + rand() * 3; d.hop = l.kind === 'peopleCannon' ? 3 : l.kind === 'slide' ? 2.4 : 1; d.yaw = a; d.spin = (4 + rand() * 6) * (rand() < 0.5 ? -1 : 1); d.fuse = l.kind === 'peopleCannon' ? 3.6 : 2.6;
    fx.burst('puff', d.x, d.y + d.hop, d.z, 4, 1.2);
  };
  /** Off they go, delighted: through the nearest launcher, or skipping away and vanishing in a puff of paper. */
  const depart = (d: Actor) => {
    const l = d.from >= 0 ? null : launcherNear(d.x, d.z, 26);
    if (l) { d.st = St.Go; d.next = St.Fly; d.uid = l.uid; d.t = 0; d.tx = l.x; d.tz = l.z; d.up = 0; return; }
    d.st = St.Skip; d.t = 0; d.fuse = 2 + rand() * 1.2; const a = Math.atan2(d.x, -(d.z - 60)) + (rand() - 0.5) * 1.2, r = 14; d.tx = d.x + Math.sin(a) * r + (d.x >= 0 ? 6 : -6); d.tz = d.z - Math.cos(a) * r * 0.4;
  };
  const cheer = (d: Actor, gold: boolean) => { d.st = St.Cheer; d.t = 0; d.gold = gold; d.uid = 0; if (gold) d.b = (d.b | FLAG.gold) >>> 0; };

  // ---- served events: at most a trickle of people, whatever the number says
  let tokens = 4, pulseWait = 0, seq = 0;
  const served = (uid: number | null, people: number, gold: boolean, hit: { x: number; z: number; age: number }) => {
    const n = Math.min(3, 1 + Math.floor(Math.log10(Math.max(1, people)) * 0.8));
    if (uid === null) {
      if (hit.age < 0.8) { hooks.pulse(hit.x, hit.z, 2.2 + n, people > 2); if (gold) fx.burst('star', hit.x, 1.6, hit.z, 14, 1.4); return; }
      if (tokens >= 1 && room()) { tokens--; const d = front(); if (d) cheer(d, gold); } return;
    }
    const m = sim.state.machines.get(uid); if (!m || !MACHINES[m.def]) return;
    if (gold || pulseWait <= 0) { const f = frontOf(m); if (gold) fx.burst('star', f.x + f.ox, 1.7, f.z + f.oz, 16, 1.6); else if (people > 20) fx.burst('paper', f.x + f.ox, 1.5, f.z + f.oz, 5, 1.2); if (people > 4) hooks.pulse(f.x + f.ox * 2, f.z + f.oz * 2, 3, true); pulseWait = 0.25; }
    let got = 0;
    for (const d of all) if (d.st === St.Wait && d.uid === uid && got < n && tokens > -2) { tokens--; got++; cheer(d, gold && got === 1); } else if ((d.st === St.Wait || d.st === St.Go) && d.next === St.Wait && d.uid === uid) { d.ord = Math.max(0, d.ord - got); if (lineSpot(uid, d.ord, d) && d.st === St.Wait) { d.st = St.Go; d.t = 0; } }
    // busy factories: straight out of the launcher
    const l = launchers.length ? launchers[seq++ % launchers.length]! : null;
    for (let k = got; l && k < n && tokens >= 1 && room(); k++) { const d = alloc(St.Fly, l.x, 0, l.z, 0); if (!d) break; tokens--; freshLook(d); if (gold) d.b = (d.b | FLAG.gold) >>> 0; launch(d, l); }
    scan = Math.min(scan, 0.12);
  };

  const shove = (d: Actor, dx: number, dz: number) => { const l = Math.hypot(dx, dz) || 1; d.wob = 0; d.wx = dx / l; d.wz = dz / l; };
  /** Walks towards the target, jumping onto and over machines; true on arrival. */
  const go = (d: Actor, dt: number, speed: number): boolean => {
    const dx = d.tx - d.x, dz = d.tz - d.z, l = Math.hypot(dx, dz), step = Math.min(l, speed * dt);
    if (l > 0.02) { const a = Math.atan2(dx, dz); d.yaw += wrap(a - d.yaw) * Math.min(1, dt * 9); d.x += (dx / l) * step; d.z += (dz / l) * step; }
    const base = blockAt(d.x, d.z), ahead = l > 0.8 ? Math.max(base, blockAt(d.x + (dx / l) * 0.8, d.z + (dz / l) * 0.8)) : base; d.y = floorAt(d.x, d.z);
    if (d.hop <= base + 0.01 && d.vy <= 0) { d.hop = d.hop < base ? Math.min(base, d.hop + dt * 9) : base; if (ahead > d.hop + 0.2) { d.vy = Math.sqrt(2 * GRAV * (ahead - d.hop + 0.35)); d.squash = 1.2; } else d.vy = 0; }
    if (d.vy !== 0 || d.hop > base + 0.01) { d.vy -= GRAV * dt; d.hop += d.vy * dt; if (d.hop <= base && d.vy < 0) { d.hop = base; d.vy = 0; d.squash = 0.8; } }
    const air = d.hop > base + 0.05; d.up += ((air ? 0.7 : 0) - d.up) * Math.min(1, dt * 12); d.walk += ((l > 0.1 && !air ? 1 : 0) - d.walk) * Math.min(1, dt * 12); d.wph += step * 3.4; return l < 0.12;
  };

  const step = (d: Actor, dt: number) => {
    if (d.delay > 0) { d.delay -= dt; return; }
    d.t += dt; const t = d.t; d.squash += (1 - d.squash) * Math.min(1, dt * 9);
    switch (d.st) {
      case St.Feeder: {
        const q = strands[d.lane]!, k = q.indexOf(d), g = goal(d.lane, k) + d.bz * 0.4, gap = g - d.s, v = Math.min(5, Math.abs(gap) * 2.2 + 0.35) * dt, mv = Math.abs(gap) < v ? gap : Math.sign(gap) * v; d.s += mv; spot(d.lane, d.s);
        const moving = Math.abs(mv) / Math.max(dt, 1e-3) > 0.3; d.walk += ((moving ? 1 : 0) - d.walk) * Math.min(1, dt * 8); d.wph += Math.abs(mv) * 4;
        d.x = tmp.x + d.bx * tmp.dz; d.z = tmp.z - d.bx * tmp.dx; d.yaw += wrap(Math.atan2(tmp.dx, tmp.dz) + d.bz - d.yaw) * Math.min(1, dt * 6); d.y = floorAt(d.x, d.z); d.scale = Math.min(1, d.scale + dt * 2.5); break;
      }
      case St.Hold: if (d.wob < 0) release(d); break;
      case St.HopIn: { const k = Math.min(1, t / 0.7), e = k * k * (3 - 2 * k); d.x = d.bx + d.wx * (1 - e); d.z = d.bz + d.wz * (1 - e); d.scale = Math.min(1, k * 1.8); d.hop = Math.sin(k * Math.PI) * 0.45; if (k >= 1) { d.hop = 0; d.squash = 0.86; d.st = St.Hold; } break; }
      case St.Poof: {
        if (t < 0.16) d.squash = 1 - t * 1.6; else { const k = (t - 0.16) / 0.62; if (k >= 1) { fx.burst('puff', d.x, d.y + d.hop + 0.8, d.z, 3, 0.7); if (d.fuse) fx.burst('paper', d.x, d.y + d.hop + 0.8, d.z, 3, 0.8); release(d); return; }
          d.up = Math.min(1, k * 5); d.grin = 1; d.hop = Math.sin(Math.min(1, k * 1.1) * Math.PI * 0.6) * 1.25; d.squash = 1 + 0.25 * (1 - k); d.yaw += d.spin * dt; d.scale = 1 - Math.max(0, (k - 0.6) / 0.4) ** 2; } break; }
      case St.Go: {
        if (go(d, dt, d.next === St.Fly ? 5.2 : 4.4)) { if (d.next === St.Fly) { let l = null as (typeof launchers)[number] | null; for (const q of launchers) if (q.uid === d.uid) l = q; if (l) launch(d, l); else depart(d); } else { d.st = St.Wait; d.t = 0; } }
        else if (d.t > 16) { d.st = St.Poof; d.t = 0; } break; }
      case St.Wait: { d.walk *= Math.exp(-dt * 10); const c = lineSpot(d.uid, d.ord, d); if (c) { d.yaw += wrap(Math.atan2(-c.ox, -c.oz) - d.yaw) * Math.min(1, dt * 7); if (Math.hypot(d.tx - d.x, d.tz - d.z) > 0.3) { d.st = St.Go; d.next = St.Wait; d.t = 0; } } else depart(d); break; }
      case St.Cheer: {
        const base = blockAt(d.x, d.z); d.walk *= Math.exp(-dt * 10); d.up = Math.min(1, t * 9); d.grin = 1; d.hop = base + Math.abs(Math.sin(t * 7.5)) * 0.42 * Math.min(1, t * 6); d.squash = 1 + 0.12 * Math.cos(t * 15); d.yaw += d.spin * dt;
        if (d.gold && rand() < dt * 14) fx.burst('star', d.x, d.y + d.hop + 1.2, d.z, 1, 0.8);
        if (t > 0.84) { d.hop = base; d.spin = 0; depart(d); } break; }
      case St.Skip: {
        go(d, dt, 3.6); d.up = 0.75 + 0.25 * Math.sin(t * 9); d.hop += d.vy === 0 ? 0 : 0; d.grin = 1; const sk = Math.abs(Math.sin(t * 6)) * 0.28; d.squash = 0.94 + sk * 0.4; d.pitch = 0.08; if (d.gold && rand() < dt * 14) fx.burst('star', d.x, d.y + 1.3, d.z, 1, 0.6);
        if (t > d.fuse) { d.st = St.Poof; d.t = 0; d.fuse = 1; d.spin = 9; d.pitch = 0; } break; }
      case St.Fly: {
        d.vy -= 9.5 * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.hop += d.vy * dt; d.pitch = wrap(d.pitch + d.spin * dt); d.up = 1; d.scale = Math.min(1, (d.fuse - t) / 0.35);
        if (d.gold && rand() < dt * 20) fx.burst('star', d.x, d.y + d.hop + 0.8, d.z, 1, 0.5);
        if (t >= d.fuse || (d.hop < 0.3 && d.vy < 0)) { fx.burst('puff', d.x, d.y + Math.max(0.6, d.hop), d.z, 4, 1); if (d.gold) fx.burst('star', d.x, d.y + Math.max(0.6, d.hop), d.z, 8, 1.5); release(d); return; } break; }
      default: break;
    }
  };
  /** Shove overlay: stumble away, wobble like jelly, hop back. The hat takes a moment longer. */
  const pose = { x: 0, z: 0, hop: 0, squash: 1, pitch: 0, roll: 0, hat: 0, walk: 0 };
  const wobble = (d: Actor, dt: number) => {
    pose.x = pose.z = pose.hop = pose.pitch = pose.roll = pose.hat = pose.walk = 0; pose.squash = 1; if (d.wob < 0) return;
    const t = (d.wob += dt), out = Math.min(1, t / 0.28), back = Math.max(0, Math.min(1, (t - 0.95) / 0.4)), k = (1 - (1 - out) ** 3) * (1 - back * back * (3 - 2 * back)), lean = Math.exp(-t * 2.6) * Math.cos(t * 11) * 0.42 * Math.min(1, t * 14);
    pose.x = d.wx * 0.55 * k; pose.z = d.wz * 0.55 * k; pose.hop = (back > 0 && back < 1 ? Math.sin(back * Math.PI) * 0.3 : 0) + (t < 0.28 ? Math.sin((t / 0.28) * Math.PI) * 0.1 : 0);
    pose.squash = 1 + 0.26 * Math.exp(-t * 3.2) * Math.sin(t * 19) * (t < 0.05 ? t * 20 : 1) - (t > 1.35 ? 0.14 * Math.exp(-(t - 1.35) * 9) : 0);
    const f = d.wx * Math.sin(d.yaw) + d.wz * Math.cos(d.yaw), l = d.wx * Math.cos(d.yaw) - d.wz * Math.sin(d.yaw); pose.pitch = lean * f; pose.roll = -lean * l; pose.hat = Math.max(0, 3.1 * t - 6.2 * t * t) + (t > 0.5 ? Math.max(0, 0.9 * (t - 0.5) - 4.5 * (t - 0.5) ** 2) : 0); pose.walk = t < 0.45 ? 1 - t / 0.45 : 0;
    if (t > 1.7) d.wob = -1;
  };
  const write = (d: Actor) => {
    const { f, u } = data, o = d.slot * DYN_STRIDE * 4; f[o] = d.x + pose.x; f[o + 1] = d.y; f[o + 2] = d.z + pose.z; f[o + 3] = d.yaw; u[o + 4] = d.a; u[o + 5] = d.b; f[o + 6] = 0; f[o + 7] = d.wph;
    f[o + 8] = d.hop + pose.hop; f[o + 9] = d.squash * pose.squash; f[o + 10] = d.up; f[o + 11] = Math.max(d.walk, pose.walk); f[o + 12] = d.pitch + pose.pitch; f[o + 13] = d.roll + pose.roll; f[o + 14] = d.turn; f[o + 15] = d.hat + pose.hat; f[o + 16] = Math.max(0, d.scale); f[o + 17] = d.idle * (d.up > 0.2 ? 0 : 1); f[o + 18] = d.grin; f[o + 19] = 0;
  };
  for (let i = 0; i < 2; i++) while (strands[i]!.length < want(i, Math.min(FEED_MAX, Math.ceil(sim.state.remaining)))) if (!enroll(i, true)) break;

  return {
    all,
    markMachines(): void { dirty = true; scan = 0; },
    update(dt: number, q: Quality): void {
      quality = q; const rate = q === 'low' ? 7 : q === 'medium' ? 16 : 26; tokens = Math.min(rate * 0.6, tokens + rate * dt); pulseWait -= dt; if (dirty) mapMachines();
      const n = Math.min(FEED_MAX, Math.max(0, Math.ceil(sim.state.remaining)));
      for (let i = 0; i < 2; i++) { const line = strands[i]!, w = want(i, n); if (line.length < w) enroll(i, false); while (line.length > w) { const d = line.pop()!; movers++; d.st = St.Poof; d.t = 0; d.delay = rand() * 0.4; d.spin = 8; } }
      if ((scan -= dt) <= 0) { scan = 0.4; survey(); const lim = POOL[q] * 0.45; let waiting = 0; for (const c of counters) waiting += c.line; for (let ord = 0; ord < 3; ord++) for (const c of counters) if (c.line === ord && waiting < lim && n > ord) { if (!sendTo(c.uid, ord)) { ord = 3; break; } c.line++; waiting++; break; } }
      for (const d of all) if (d.st !== St.Free) { step(d, dt); if ((d.st as St) === St.Free) continue; wobble(d, dt); write(d); }
    },
    served,
    /** A queue figure takes the stage at its own spot; the static one hides until release. */
    promote(figure: number, x: number, y: number, z: number, yaw: number, a: number, b: number, how: 'hold' | 'poof' | 'cheer' | 'hopIn'): Actor | null {
      if (!room() && how !== 'hold') return null;
      const d = alloc(how === 'poof' ? St.Poof : how === 'hopIn' ? St.HopIn : St.Hold, x, y, z, yaw); if (!d) return null; d.a = a; d.b = b; d.from = figure;
      if (how === 'poof') { d.delay = rand() * 0.45; d.spin = (rand() < 0.5 ? -1 : 1) * (5 + rand() * 5); d.idle = 1; } else if (how === 'cheer') { d.from = -1; d.spin = 7.5; cheer(d, false); } else if (how === 'hopIn') { d.bx = x; d.bz = z; d.wx = -Math.sin(yaw) * 0.9; d.wz = -Math.cos(yaw) * 0.9; }
      return d;
    },
    shove,
    serveActor(d: Actor): void { if (d.st === St.Feeder) leaveStrand(d); else if (d.st !== St.Wait && d.st !== St.Go && d.st !== St.Hold && d.st !== St.HopIn) return; d.wob = -1; d.scale = 1; d.spin = 7.5; cheer(d, false); },
    /** Clears the stage: after loading or a new shift. */
    reset(): void { for (const d of all) if (d.st !== St.Free) release(d); movers = 0; strands[0].length = strands[1].length = 0; for (let i = 0; i < 2; i++) while (strands[i]!.length < want(i, Math.min(FEED_MAX, Math.ceil(sim.state.remaining)))) if (!enroll(i, true)) break; },
    alive: (d: Actor) => d.st !== St.Free, calm: (d: Actor) => d.st === St.Feeder || d.st === St.Wait || d.st === St.Hold,
    idOf: (d: Actor) => DYN + (d.gen % 1024) * MAX_DYN + d.slot,
    byId(id: number): Actor | null { const k = id - DYN, d = all[k % MAX_DYN]; return d && d.st !== St.Free && d.gen % 1024 === Math.floor(k / MAX_DYN) ? d : null; },
    headY: (d: Actor) => d.y + d.hop + 1.5 * heightOf(d.b) * d.scale,
  };
}
export type Actors = ReturnType<typeof createActors>;
