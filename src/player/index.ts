/**
 * First-person controller. createPlayer returns PlayerView plus PlayerExtras:
 *  - setSettings(s): sensitivity, fov, invertY, reducedMotion.
 *  - presence(): Presence to hand to net.sendPresence (reused object).
 *  - action: what E would do right now, for the HUD prompt.
 *  - startMove(uid), emote(id).
 * Keys: WASD/arrows, Shift sprint, Space jump, E use (Shift+E forces take), left click throw/build/confirm,
 * right click cancel, middle click copy, F shove, Q drop (or leave a mode), R rotate (Shift+R back), wheel rotate,
 * G demolish, V move machine, L link, U level up, 1-5 emotes. Tab, B, T, Esc, P, M belong to UI and app.
 * Stamp ring: the perfect zone is the end of the ring, t >= 1 - window.
 */
import * as THREE from 'three';
import { PAL, type RenderCtx } from '@/shared/render';
import {
  CELL, SPAWN, type AudioApi, type AvatarsView, type Cell, type Command, type CrowdView, type Dir, type EmoteId, type FailReason,
  type Item, type Machine, type MachineId, type MachinesView, type PlayerView, type Presence, type Settings, type Sim, type StampGrade,
  type Target, type WorldView,
} from '@/shared/types';
import { MACHINES } from '@/content/machines';
import { STEP, centerOf } from '@/shared/grid';
import { EVENT_ROOM } from '@/crowd/events';
import { COUNTER_ONE, FINALE_BASKET } from '@/crowd/finale';
import { Input } from './input';
import { playerHex } from './color';
import { createBody, launch, speedForRange, stepBody, type MoveEnv, type MoveInput, type MoveResult } from './movement';
import { heightOf, isFlat, isStuck, machineDrift, machineGround, nearestFree, resolveMachines } from './solids';
import {
  LINKABLE, aimGround, continueDir, dragTo, facing, isLine, originFor, sinkDir, startDrag, startRing, stepRepeat, stepRing,
  type Drag, type Repeat, type Ring,
} from './logic';
import { createThrowing, type HitTest } from './throwing';
import { createBeacon } from './beacon';
import { createViewModel } from './kit/viewModel';
import type { ViewModelInput } from './kit/types';

export type PlayerAction = 'take' | 'put' | 'operate' | 'fix' | 'ride' | 'event' | 'finale' | null;
export interface PlayerExtras {
  setSettings(s: Settings): void;
  presence(): Presence;
  readonly action: PlayerAction;
  startMove(uid: number): void;
  /** The ghost in build mode and why this spot is refused. */
  readonly build: { def: MachineId; moving: boolean; reason: FailReason | null } | null;
  /** First end of the connection in link mode. */
  readonly linkFrom: number | null;
  emote(id: EmoteId): void;
}
const EYE = 1.62, BUILD_RANGE = 16, FAR_RANGE = 40, EMOTE_TIME = 2.2;
const EMOTES: readonly EmoteId[] = ['wave', 'cheer', 'point', 'facepalm', 'dance'];
const NONE: readonly Item[] = [];
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function createPlayer(
  ctx: RenderCtx, sim: Sim, world: WorldView, machines: MachinesView, crowd: CrowdView, avatars: AvatarsView, audio: AudioApi, canvas: HTMLCanvasElement,
): PlayerView & PlayerExtras {
  const { camera, scene } = ctx;
  const body = createBody(SPAWN.x, SPAWN.z, world.groundHeight(SPAWN.x, SPAWN.z));
  let settings: Settings = { lang: 'en', quality: 'medium', master: 1, music: 1, sfx: 1, sensitivity: 1, fov: 75, invertY: false, reducedMotion: false };
  let yaw = 0, pitch = 0, mode: PlayerView['mode'] = 'walk', target: Target = null, action: PlayerAction = null;
  const position = { x: body.x, y: body.y, z: body.z };

  const at = (x: number, y: number) => sim.machineAt(x, y);
  const under = (x: number, z: number) => sim.machineAt(Math.floor(x / CELL), Math.floor(z / CELL));
  const heightAt = (x: number, z: number): number => world.groundHeight(x, z);
  const env: MoveEnv = {
    ground: (x, z, feet) => machineGround(at, x, z, feet, world.groundHeight(x, z)),
    resolve(x, z, r, feet, out) {
      out.x = x; out.z = z;
      const e = sim.state.event, room = e && !e.done ? EVENT_ROOM[e.id] : 0;
      if (e && room > 0) { const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), min = room + r; if (d < min) { out.x = d > 0.01 ? e.x + (dx / d) * min : e.x; out.z = d > 0.01 ? e.z + (dz / d) * min : e.z - min; } }
      for (let k = 0; k < 2; k++) {
        const c = world.collide(out.x, out.z, r); out.x = c.x; out.z = c.z;
        if (!resolveMachines(at, r, feet, world.groundHeight(out.x, out.z), out)) break;
      }
    },
    bounce(x, z, impact, held) {
      const m = under(x, z);
      if (m?.def === 'trampoline') return Math.min(17, Math.max(8, impact * (held ? 1.12 : 0.92)) + (held ? 1.5 : 0));
      if (m?.def === 'bouncyCastle') return held ? Math.min(12, Math.max(8, impact)) : impact > 5 ? impact * 0.75 : 0;
      return 0;
    },
    drift: (x, z, out) => machineDrift(at, x, z, out),
  };

  const makeView = (color: number) => createViewModel({ cuff: playerHex(color) });
  let viewColor = sim.state.players.get(sim.me)?.color ?? 0;
  let view = makeView(viewColor);
  camera.add(view.group);
  if (!camera.parent) scene.add(camera);
  camera.rotation.order = 'YXZ';
  const throwing = createThrowing(ctx, heightAt), beacon = createBeacon(scene, PAL.stampRed), alert = createBeacon(scene, PAL.brass);

  // ---------- Interaction state ----------
  let ring: (Ring & { uid: number }) | null = null;
  let ringPublic: { t: number; window: number } | null = null; const ringOut = { t: 0, window: 0 };
  let late: { uid: number; grade: StampGrade; left: number } | null = null;
  let hold: { uid: number; act: PlayerAction; rep: Repeat } | null = null;
  let aim: number | null = null;
  let shoveWait = 0, emoteId: EmoteId | null = null, emoteLeft = 0, shake = 0;
  // build
  let def: MachineId = 'belt', dir: Dir = 0, turned = false, moving: number | null = null;
  let drag: Drag | null = null, linkFrom: number | null = null, autoLink = false;
  const lastSwept: Cell = { x: NaN, y: NaN };
  const ghost: { def: MachineId; x: number; y: number; dir: Dir; valid: boolean } = { def, x: NaN, y: NaN, dir, valid: false }; let ghostOn = false;
  const buildOut: { def: MachineId; moving: boolean; reason: FailReason | null } = { def, moving: false, reason: null };
  let highlighted: number | null = null;
  // rides
  let ride: { uid: number; kind: 'slide' | 'peopleCannon'; t: number } | null = null;
  let eject: { x: number; z: number } | null = null;
  // camera feel
  let lift = 0, dip = 0, dipV = 0, fovKick = 0, lastYaw = 0, lastPitch = 0, bobAmp = 0;

  const input = new Input(canvas, (locked) => { if (!locked) { ring = null; aim = null; drag = null; throwing.hide(); } });
  const carry = (): readonly Item[] => sim.state.players.get(sim.me)?.carry ?? NONE;
  const free = (): number => Math.max(0, carry().length - throwing.airborne);
  const send = (cmd: Command): boolean => sim.dispatch(cmd).ok;
  const can = (cmd: Command): boolean => sim.validate(cmd, sim.me).ok;
  const deny = (): void => { audio.play('deny'); shake = 1; };

  // ---------- Events: own hands only ----------
  const offs = [
    sim.on('carry', (e) => {
      if (e.player !== sim.me) return;
      if (e.reason === 'take' || e.reason === 'receive') view.play('grab');
      else if (e.reason !== 'throw') view.play('put');
    }),
    sim.on('built', (e) => {
      if (e.player !== sim.me) return;
      view.play('build');
      const m = sim.state.machines.get(e.uid);
      if (!m || !LINKABLE.has(m.def) || m.def === 'tunnel' || m.link !== null) return; // tunnels pair up by themselves
      const from = linkFrom !== null ? sim.state.machines.get(linkFrom) : undefined;
      if (from && from.uid !== m.uid && can({ type: 'link', uid: from.uid, to: m.uid })) { send({ type: 'link', uid: from.uid, to: m.uid }); view.play('link'); linkFrom = null; }
      else {
        const go = m.def === 'formCannon' && mode === 'build';
        if (go) { setMode('link'); autoLink = true; }
        linkFrom = m.uid;
      }
    }),
    sim.on('demolished', (e) => { if (e.uid === linkFrom) linkFrom = null; if (ride?.uid === e.uid) ride = null; }),
    sim.on('loaded', () => { setMode('walk'); ride = null; }),
  ];

  function setMode(m: PlayerView['mode']): void {
    mode = m; ring = null; hold = null; aim = null; drag = null; autoLink = false; moving = null; linkFrom = null;
    if (ghostOn) { machines.setGhost(null); ghostOn = false; }
    throwing.hide();
  }
  function startBuild(d: MachineId, dr?: Dir): void { setMode('build'); def = d; buildOut.def = d; buildOut.moving = false; buildOut.reason = null; turned = dr !== undefined; dir = dr ?? facing(yaw); }
  function startMove(uid: number): void {
    const m = sim.state.machines.get(uid); if (!m) return;
    startBuild(m.def, m.dir); moving = uid; buildOut.moving = true;
  }

  const eye = new THREE.Vector3(), look = new THREE.Vector3(), hand = new THREE.Vector3(), aimAt = { x: 0, z: 0 };

  // ---------- Targeting ----------
  const nearPoint = (x: number, z: number, reach: number, up = 1.1): number | null => {
    const y = world.groundHeight(x, z) + up, dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = Math.hypot(dx, dy, dz);
    return d < reach && (dx * look.x + dy * look.y + dz * look.z) / Math.max(0.01, d) > (d < 1.6 ? 0.5 : 0.86) ? d : null;
  };
  function findTarget(): Target {
    const s = sim.state, reach = s.player.reach;
    if (mode === 'build') return null;
    const range = mode === 'link' ? FAR_RANGE : mode === 'demolish' ? BUILD_RANGE : reach;
    const hit = machines.pick(eye, look, range);
    if (mode !== 'walk') return hit ? { kind: 'machine', uid: hit.uid, distance: hit.distance } : null;
    if (s.event && !s.event.done && can({ type: 'eventAction' })) { const d = nearPoint(s.event.x, s.event.z, reach + 1.5); if (d !== null) return { kind: 'event', distance: d }; }
    if (s.finale !== 'none' && s.finale !== 'done' && s.finale !== 'ending' && can({ type: 'finaleAction', grade: 'ok' })) {
      const d = nearPoint(FINALE_BASKET.x, FINALE_BASKET.z, reach + 2, FINALE_BASKET.y) ?? nearPoint(COUNTER_ONE.x, COUNTER_ONE.z, reach + 4, COUNTER_ONE.y);
      if (d !== null) return { kind: 'finale', distance: d };
    }
    let best: Target = hit ? { kind: 'machine', uid: hit.uid, distance: hit.distance } : null;
    const a = avatars.pick(eye, look, reach); if (a && (!best || a.distance < best.distance)) best = { kind: 'player', id: a.id, distance: a.distance };
    const p = crowd.pickPerson(eye, look, best ? best.distance : reach); if (p && (!best || p.distance < best.distance)) best = { kind: 'queue', x: p.x, z: p.z, distance: p.distance };
    return best;
  }

  /** What E does for the current target. */
  function actionFor(tg: Target, forceTake: boolean): PlayerAction {
    if (!tg) return null;
    if (tg.kind === 'event') return can({ type: 'eventAction' }) ? 'event' : null;
    if (tg.kind === 'finale') return can({ type: 'finaleAction', grade: 'ok' }) ? 'finale' : null;
    if (tg.kind === 'player') return free() > 0 && can({ type: 'give', to: tg.id, max: 1 }) ? 'put' : null;
    if (tg.kind !== 'machine') return null;
    const m = sim.state.machines.get(tg.uid); if (!m) return null;
    if (m.status === 'jammed' && can({ type: 'fix', uid: m.uid })) return 'fix';
    const take = can({ type: 'take', uid: m.uid, max: 1 });
    if (forceTake && take) return 'take';
    if (free() > 0 && can({ type: 'put', uid: m.uid, max: 1 })) return 'put';
    if (take) return 'take';
    if (MACHINES[m.def].manual && canOperate(m)) return 'operate';
    if (m.def === 'slide' || m.def === 'peopleCannon') return 'ride';
    return null;
  }

  /** The sim pauses briefly after each manual cycle; the next ring may already run meanwhile. */
  function canOperate(m: Machine): boolean {
    const r = sim.validate({ type: 'operate', uid: m.uid, grade: 'ok' }, sim.me), d = MACHINES[m.def];
    return r.ok || (r.reason === 'blocked' && d.category !== 'fun' && m.status !== 'jammed' && !late && (!d.consumes || m.input.length > 0) && m.output.length < d.bufferOut);
  }
  const stamping = (): boolean => { if (!ring) return false; const m = sim.state.machines.get(ring.uid); return !m || MACHINES[m.def].category === 'stamp'; };
  function finishRing(grade: StampGrade, uid: number): void {
    if (grade === 'miss') { audio.play('stampMiss'); view.play('stampMiss'); return; } // starts over, costs only the swing
    const m = uid >= 0 ? sim.state.machines.get(uid) : undefined;
    // The own hand moves at once; in co-op the result follows a few ticks later.
    const slam = grade === 'perfect' ? 'stampPerfect' : 'stampOk';
    if (uid < 0) { if (send({ type: 'finaleAction', grade })) view.play(slam); return; }
    if (!m) return;
    view.play(MACHINES[m.def].category === 'stamp' ? slam : 'press');
    const r = sim.dispatch({ type: 'operate', uid, grade });
    if (!r.ok && r.reason === 'blocked') late = { uid, grade, left: 2 }; // a very quick perfect: deliver it as soon as the sim is ready
  }
  function deliverLate(dt: number): void {
    if (!late) return;
    late.left -= dt; const r = sim.dispatch({ type: 'operate', uid: late.uid, grade: late.grade });
    if (r.ok || r.reason !== 'blocked' || late.left <= 0) late = null;
  }

  function interact(dt: number): void {
    const click = input.pressed.has('Mouse0'), press = input.pressed.has('KeyE'), held = press || input.held.has('KeyE');
    const force = input.held.has('ShiftLeft') || input.held.has('ShiftRight');
    if (ring) {
      const uid = target?.kind === 'machine' ? target.uid : target?.kind === 'finale' ? -1 : null;
      const res = ring.uid !== uid ? 'cancel' : stepRing(ring, dt, held, click);
      input.pressed.delete('Mouse0'); // this click belonged to the ring, it must not throw as well
      if (res) { const u = ring.uid; ring = null; if (res !== 'cancel') { finishRing(res, u); if (hold) hold.rep.wait = 0; } }
      if (ring || !held) return;
    }
    action = actionFor(target, force);
    if (!held) { hold = null; return; }
    const uid = target?.kind === 'machine' ? target.uid : -1;
    if (press && !action && target && target.kind !== 'queue') audio.play('deny');
    if (press || !hold || hold.uid !== uid) {
      // Sweeping the view over the next machine while holding E carries on there; rides and events need a fresh press.
      const act = !press && (action === 'ride' || action === 'event') ? null : action;
      hold = { uid, act, rep: { wait: 0, count: hold && !press ? Math.min(6, hold.rep.count) : 0 } };
    }
    const m = uid >= 0 ? sim.state.machines.get(uid) : undefined;
    // Manual stations flow on by themselves (put, stamp, take); others keep to what the key press started.
    const act = m && MACHINES[m.def].manual ? action : hold.act === action ? action : null;
    switch (act) {
      case null: return;
      case 'operate': {
        if (!m) return;
        const d = MACHINES[m.def];
        if (d.category === 'fun') { if (press && send({ type: 'operate', uid, grade: 'ok' })) view.play('press'); return; }
        ring = { ...startRing(Math.min(3, d.cycle / Math.max(0.1, sim.state.player.stampSpeed)), sim.state.player.perfectWindow), uid };
        return;
      }
      case 'finale':
        if (sim.state.finale === 'stamp27B') ring = { ...startRing(2.2, sim.state.player.perfectWindow), uid: -1 };
        else if (press && send({ type: 'finaleAction' })) view.play('put');
        return;
      case 'event': if (press && send({ type: 'eventAction' })) view.play('press'); return;
      case 'ride': if (press && m) startRide(m.uid); return;
      case 'fix': if (stepRepeat(hold.rep, dt) && send({ type: 'fix', uid })) view.play('press'); return;
      default: {
        const n = stepRepeat(hold.rep, dt); if (!n) return;
        if (target?.kind === 'player') send({ type: 'give', to: target.id, max: Math.min(n, free()) });
        else if (act === 'put') send({ type: 'put', uid, max: Math.min(n, free()) });
        else send({ type: 'take', uid, max: n });
      }
    }
  }

  // ---------- Throwing ----------
  /** Stamped forms go first: they are what people want. The sim picks in the same order. */
  function nextThrow(): Item | null {
    const items = carry(); let any: Item | null = null;
    for (let i = items.length - 1; i >= 0; i--) { const it = items[i]!; if (throwing.isFlying(it.id)) continue; if (it.kind === 'stamped') return it; any ??= it; }
    return any;
  }
  function throwInput(dt: number): void {
    if (ring) { aim = null; throwing.hide(); return; }
    if (input.pressed.has('Mouse0') && free() > 0 && !input.held.has('KeyE')) aim = 0; // a late click while stamping is no throw
    if (aim === null) return;
    const power = sim.state.player.throwPower;
    if (input.held.has('Mouse0')) {
      aim = Math.min(1, aim + dt / 0.9);
      if (aim > 0.14) throwing.preview(hand, yaw, pitch, power, aim, body.vx, body.vz, probe);
      return;
    }
    const it = nextThrow();
    if (it && throwing.throw(it, hand, yaw, pitch, power, aim, body.vx, body.vz)) { view.play('throw'); audio.play('throw'); }
    aim = null; throwing.hide();
  }
  const o3 = new THREE.Vector3(), d3 = new THREE.Vector3(), push = { x: 0, z: 0 };
  /** hitTest without consequences, for the aiming arc. */
  const probe: HitTest = (ox, oy, oz, nx, ny, nz, dist, landed) => {
    o3.set(ox, oy, oz); d3.set(nx, ny, nz);
    if (crowd.pickPerson(o3, d3, dist + 0.35)) return can({ type: 'throwHit', people: 1 }) ? 'used' : 'back';
    const a = avatars.pick(o3, d3, dist + 0.2);
    if (a) return can({ type: 'give', to: a.id, max: 1 }) ? 'used' : 'back';
    const mh = machines.pick(o3, d3, dist + 0.05), m = mh ? sim.state.machines.get(mh.uid) : landed ? under(ox, oz) : undefined;
    if (!m) return 'pass';
    return can({ type: 'put', uid: m.uid, max: 1 }) ? 'used' : isFlat(m.def) ? 'pass' : 'back';
  };
  const hitTest: HitTest = (ox, oy, oz, nx, ny, nz, dist, landed) => {
    o3.set(ox, oy, oz); d3.set(nx, ny, nz); push.x = nx; push.z = nz;
    const p = crowd.pickPerson(o3, d3, dist + 0.35);
    if (p) {
      // The crowd wants to know who was hit before the sim reports them as served.
      const ok = can({ type: 'throwHit', people: 1 }); crowd.hitPerson(p.id, push, ok ? 'served' : 'shoved');
      return ok && send({ type: 'throwHit', people: 1 }) ? 'used' : 'back';
    }
    const a = avatars.pick(o3, d3, dist + 0.2);
    if (a) return send({ type: 'give', to: a.id, max: 1 }) ? 'used' : 'back';
    const mh = machines.pick(o3, d3, dist + 0.05);
    const m = mh ? sim.state.machines.get(mh.uid) : landed ? under(ox, oz) : undefined;
    if (m) {
      if (send({ type: 'put', uid: m.uid, max: 1 })) return 'used';
      if (!isFlat(m.def)) return 'back';
    }
    return 'pass';
  };

  // ---------- Build, demolish, link ----------
  const build = (x: number, y: number, d: Dir): boolean => send({ type: 'build', def, x, y, dir: d });
  const beltAt = (x: number, y: number) => { const m = at(x, y); return m && (m.def === 'belt' || m.def === 'fastBelt') ? m : undefined; };
  /** Belts drawn over existing belts turn or replace them instead of failing. */
  function place(x: number, y: number, d: Dir): boolean {
    if (build(x, y, d)) return true;
    const m = def === 'rope' ? undefined : beltAt(x, y);
    if (!m) return false;
    if (m.def !== def) return send({ type: 'demolish', uid: m.uid }) && build(x, y, d);
    return m.dir === d || send({ type: 'move', uid: m.uid, x, y, dir: d });
  }
  function buildMode(): void {
    const line = isLine(def) && moving === null;
    const turn = (input.pressed.has('KeyR') ? (input.held.has('ShiftLeft') ? 3 : 1) : 0) + (input.wheel > 0 ? 1 : input.wheel < 0 ? 3 : 0);
    if (line && !drag && !turned) dir = facing(yaw);
    aimGround(eye.x, eye.y, eye.z, look.x, look.y, look.z, BUILD_RANGE, heightAt, aimAt);
    let c = originFor(MACHINES[def], dir, aimAt.x, aimAt.z);
    if (line && !drag && !turned && def !== 'rope') dir = continueDir(at, c) ?? dir;
    if (turn) { dir = ((dir + turn) % 4) as Dir; turned = true; audio.play('uiHover'); c = originFor(MACHINES[def], dir, aimAt.x, aimAt.z); }
    let gx = c.x, gy = c.y, gd = dir;
    if (line) {
      if (input.pressed.has('Mouse0')) drag = startDrag(c, dir);
      if (drag) {
        for (const p of dragTo(drag, c)) place(p.x, p.y, p.dir);
        gx = drag.x; gy = drag.y; gd = drag.turned && def !== 'rope' ? sinkDir(at, drag, drag.dir) ?? drag.dir : drag.dir; // the last belt bends into the machine
        if (!input.held.has('Mouse0')) { if (!place(gx, gy, gd)) deny(); drag = null; turned = false; }
      }
    } else if (input.pressed.has('Mouse0')) {
      if (moving === null) { if (!build(c.x, c.y, dir)) deny(); }
      else if (send({ type: 'move', uid: moving, x: c.x, y: c.y, dir })) { view.play('build'); setMode('walk'); return; }
      else deny();
    }
    const r = moving === null ? sim.validate({ type: 'build', def, x: gx, y: gy, dir: gd }, sim.me) : sim.canBuild(def, gx, gy, gd, moving);
    const valid = r.ok || (r.reason === 'blocked' && line && def !== 'rope' && beltAt(gx, gy) !== undefined);
    buildOut.def = def; buildOut.moving = moving !== null; buildOut.reason = r.ok || valid ? null : r.reason;
    if (!ghostOn || ghost.def !== def || ghost.x !== gx || ghost.y !== gy || ghost.dir !== gd || ghost.valid !== valid) {
      ghost.def = def; ghost.x = gx; ghost.y = gy; ghost.dir = gd; ghost.valid = valid; ghostOn = true; machines.setGhost(ghost);
    }
  }
  function demolishMode(): void {
    if (target?.kind !== 'machine') return;
    const m = sim.state.machines.get(target.uid); if (!m) return;
    const click = input.pressed.has('Mouse0');
    const sweep = input.held.has('Mouse0') && isLine(m.def) && (lastSwept.x !== m.x || lastSwept.y !== m.y);
    if (!click && !sweep) return;
    lastSwept.x = m.x; lastSwept.y = m.y;
    if (send({ type: 'demolish', uid: m.uid })) view.play('demolish'); else if (click) deny();
  }
  function linkMode(): void {
    const from = linkFrom !== null ? sim.state.machines.get(linkFrom) : undefined;
    const m = target?.kind === 'machine' ? sim.state.machines.get(target.uid) : undefined;
    const click = input.pressed.has('Mouse0');
    if (!from) {
      throwing.hide();
      if (click) { if (m && LINKABLE.has(m.def)) { linkFrom = m.uid; view.play('link'); audio.play('uiClick'); } else deny(); }
      return;
    }
    const ok = !!m && m.uid !== from.uid && can({ type: 'link', uid: from.uid, to: m.uid });
    const a = centerOf(MACHINES[from.def], from.x, from.y, from.dir), ay = heightAt(a.x, a.z) + heightOf(from.def);
    if (m && m.uid !== from.uid) { const b = centerOf(MACHINES[m.def], m.x, m.y, m.dir); throwing.line(a.x, ay, a.z, b.x, heightAt(b.x, b.z) + heightOf(m.def), b.z, ok); }
    else { aimGround(eye.x, eye.y, eye.z, look.x, look.y, look.z, FAR_RANGE, heightAt, aimAt); throwing.line(a.x, ay, a.z, aimAt.x, heightAt(aimAt.x, aimAt.z) + 0.3, aimAt.z, false); }
    if (!click) return;
    if (ok && m && send({ type: 'link', uid: from.uid, to: m.uid })) {
      view.play('link'); const again = autoLink; if (again) startBuild(from.def, dir); else setMode('walk');
    } else deny();
  }

  // ---------- Rides ----------
  function startRide(uid: number): void {
    const m = sim.state.machines.get(uid); if (!m || (m.def !== 'slide' && m.def !== 'peopleCannon')) return;
    ride = { uid, kind: m.def, t: 0 }; hold = null; aim = null; audio.play('jump');
  }
  /** Shortens a launch until its landing spot is walkable scenery. */
  function safeRange(x: number, z: number, sx: number, sz: number, want: number): number {
    for (let d = want; d > 6; d -= 2) {
      const tx = x + sx * d, tz = z + sz * d, c = world.collide(tx, tz, 1);
      if (Math.hypot(c.x - tx, c.z - tz) < 0.05 && Math.abs(world.groundHeight(tx, tz) - world.groundHeight(x, z)) < 6) return d;
    }
    return 6;
  }
  function updateRide(dt: number): void {
    const m = ride && sim.state.machines.get(ride.uid);
    if (!ride || !m) { ride = null; return; }
    ride.t += dt;
    const s = STEP[m.dir]!, c = centerOf(MACHINES[m.def], m.x, m.y, m.dir), base = world.groundHeight(c.x, c.z);
    body.vx = body.vy = body.vz = 0; body.grounded = false;
    if (ride.kind === 'slide') { // up the ladder, sit down, off we go; numbers follow the model in src/machines/models/flow.ts
      const climb = 0.35, k = clamp((ride.t - climb) / 1.0, 0, 1), e = k * k, up = clamp(ride.t / climb, 0, 1), along = k > 0 ? -1.9 + 5.4 * e : -3.4 + 1.5 * up;
      body.x = c.x + s.x * along; body.z = c.z + s.y * along; body.y = base + (k > 0 ? 2.45 - 2.1 * e : 2.45 * up) - 0.65 * up;
      if (k >= 1) { ride = null; body.y = base + 0.4; lift = -0.6; launch(body, s.x * 9.5, 5.5, s.y * 9.5); audio.play('jump'); }
    } else { // peek out of the muzzle, duck, bang
      const k = Math.min(1, ride.t / 0.9), out = 1.3, top = 2.7;
      body.x = c.x + s.x * out; body.z = c.z + s.y * out; body.y = base + top - 1.25 - 0.3 * Math.sin(k * Math.PI * 0.5);
      if (k >= 1) {
        const vy = 19, v = speedForRange(safeRange(body.x, body.z, s.x, s.y, 44), vy, top);
        body.y = base + heightOf('peopleCannon') - 0.2; lift = -0.7; ride = null; launch(body, s.x * v, vy, s.y * v);
        audio.play('cannon', { x: body.x, y: body.y, z: body.z }); view.play('cheer'); dipV -= 5;
      }
    }
  }

  // ---------- Frame ----------
  const mi: MoveInput = { fwd: 0, side: 0, sprint: false, jumpHeld: false, yaw: 0 };
  const res: MoveResult = { jumped: false, landed: 0, bounced: 0, steps: 0 };
  const stats = { walkSpeed: 4.5, jumpHeight: 1.1 };
  const shown: Item[] = [];
  const vi: ViewModelInput = { items: shown, vx: 0, vz: 0, vy: 0, grounded: true, yawRate: 0, pitchRate: 0, stepPhase: 0, stepAmp: 0, mode, ring: null, aim: null, reducedMotion: false };
  const pres: Presence = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, moving: false, airborne: false, mode, emote: null };

  function move(dt: number): void {
    if (input.pressed.has('Space')) body.jumpBuffer = 0.13;
    mi.fwd = input.axis('KeyS', 'KeyW', 'ArrowDown', 'ArrowUp'); mi.side = input.axis('KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight');
    mi.sprint = input.held.has('ShiftLeft') || input.held.has('ShiftRight'); mi.jumpHeld = input.held.has('Space'); mi.yaw = yaw;
    stats.walkSpeed = clamp(sim.state.player.walkSpeed, 1, 20); 
    stats.jumpHeight = clamp(sim.state.player.jump ** 2 / 24, 0.3, 5); // the stat is a take-off speed
    if (ride) { updateRide(dt); return; }
    if (eject) { // a machine was built on our feet: glide out next to it
      const k = 1 - Math.exp(-14 * dt); body.x += (eject.x - body.x) * k; body.z += (eject.z - body.z) * k; body.vx = body.vz = 0;
      if (Math.hypot(eject.x - body.x, eject.z - body.z) < 0.06) { body.x = eject.x; body.z = eject.z; eject = null; }
      return;
    }
    const base = world.groundHeight(body.x, body.z);
    if (body.vy <= 0 && isStuck(at, body.x, body.z, 0.15, body.y, base)) {
      eject = nearestFree(at, 0.35, base, base, body.x, body.z, (x, z) => { const c = world.collide(x, z, 0.35); return Math.hypot(c.x - x, c.z - z) < 0.01; });
      if (eject) return;
    }
    const y0 = body.y, wasGrounded = body.grounded;
    stepBody(body, mi, stats, env, dt, res);
    if (body.grounded && wasGrounded) lift = clamp(lift + (y0 - body.y), -0.7, 0.7); // smooth steps for the eye
    if (res.jumped) audio.play('jump');
    if (res.steps && body.grounded) audio.play('step', body);
    if (res.landed > 3) { audio.play('land', body); dipV -= Math.min(4, res.landed * 0.28); }
    if (res.bounced) { audio.play('jump', body); dipV += 1.2; }
    // Stepping onto the trampoline starts the fun.
    if (body.grounded && under(body.x, body.z)?.def === 'trampoline') { body.vy = 7; body.grounded = false; body.air = 1; }
    if (!Number.isFinite(body.x + body.y + body.z) || body.y < -60 || Math.hypot(body.x, body.z) > 600) teleport(SPAWN.x, SPAWN.z);
  }
  function teleport(x: number, z: number): void {
    const base = world.groundHeight(x, z), n = nearestFree(at, 0.35, base, base, x, z) ?? { x, z };
    Object.assign(body, createBody(n.x, n.z, world.groundHeight(n.x, n.z))); ride = null; eject = null; lift = 0;
    position.x = body.x; position.y = body.y; position.z = body.z;
  }
  function emote(id: EmoteId): void { emoteId = id; emoteLeft = EMOTE_TIME; view.play(id); }

  function keys(): void {
    if (input.pressed.has('KeyG')) setMode(mode === 'demolish' ? 'walk' : 'demolish');
    if (input.pressed.has('Mouse1')) {
      const h = machines.pick(eye, look, BUILD_RANGE), m = h && sim.state.machines.get(h.uid);
      if (m && sim.isUnlocked(m.def)) { startBuild(m.def, m.dir); audio.play('uiClick'); } else audio.play('deny');
    }
    if (input.pressed.has('Mouse2') && mode !== 'walk') setMode('walk');
    if (input.pressed.has('KeyQ')) { if (mode !== 'walk') setMode('walk'); else if (free() > 0) send({ type: 'dropCarry' }); }
    const m = target?.kind === 'machine' ? sim.state.machines.get(target.uid) : undefined;
    if (input.pressed.has('KeyU') && m) { if (send({ type: 'levelUp', uid: m.uid })) view.play('press'); else deny(); }
    if (input.pressed.has('KeyV') && mode === 'walk' && m) startMove(m.uid);
    if (input.pressed.has('KeyL')) {
      if (mode === 'link') setMode('walk');
      else { setMode('link'); if (m && LINKABLE.has(m.def)) linkFrom = m.uid; }
    }
    if (mode !== 'build') for (let i = 0; i < 5; i++) if (input.pressed.has(`Digit${i + 1}`)) emote(EMOTES[i]!);
    if (input.pressed.has('KeyF') && shoveWait <= 0) {
      shoveWait = 0.6; view.play('shove'); audio.play('shove');
      const p = crowd.pickPerson(eye, look, sim.state.player.reach);
      if (p) { push.x = look.x; push.z = look.z; crowd.hitPerson(p.id, push, 'shoved'); send({ type: 'shove' }); }
    }
  }

  function updateCamera(dt: number): void {
    const calm = settings.reducedMotion;
    lift *= Math.exp(-14 * dt); if (Math.abs(lift) < 1e-4) lift = 0;
    const h = Math.min(dt, 1 / 30); dipV += (-150 * dip - 17 * dipV) * h; dip += dipV * h;
    bobAmp += ((calm ? 0 : body.amp) - bobAmp) * (1 - Math.exp(-10 * dt));
    const speed = Math.hypot(body.vx, body.vz), walk = stats.walkSpeed;
    const kick = calm ? 0 : body.launched ? 10 : body.grounded || body.jumping ? clamp((speed - walk * 1.15) / (walk * 0.45), 0, 1) * 6 : 0;
    fovKick += (kick - fovKick) * (1 - Math.exp(-7 * dt));
    if (shake > 0) shake = Math.max(0, shake - dt * 5);
    const side = Math.sin(body.phase) * 0.028 * bobAmp;
    camera.position.set(body.x + Math.cos(yaw) * side, body.y + EYE + lift + (calm ? 0 : clamp(dip, -0.35, 0.2)) + Math.cos(body.phase * 2) * 0.034 * bobAmp, body.z - Math.sin(yaw) * side);
    camera.rotation.set(pitch, yaw, Math.sin(body.phase) * 0.0035 * bobAmp + (calm ? 0 : Math.sin(shake * 18) * 0.006 * shake));
    const fov = settings.fov + fovKick; if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    eye.copy(camera.position); look.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  }

  return {
    position,
    get yaw() { return yaw; },
    get target() { return target; },
    get mode() { return mode; },
    get stampRing() { return ringPublic; },
    get locked() { return input.locked; },
    get action() { return mode === 'walk' ? (ring ? 'operate' : action) : null; },
    get build() { return mode === 'build' ? buildOut : null; },
    get linkFrom() { return mode === 'link' ? linkFrom : null; },
    startBuild: (d) => startBuild(d),
    startMove,
    cancelMode: () => { if (mode !== 'walk') setMode('walk'); },
    setEnabled(on) { if (!on) { ring = null; hold = null; aim = null; drag = null; throwing.hide(); } input.setEnabled(on); },
    teleport,
    emote,
    setSettings(s) { settings = { ...s }; },
    presence() {
      pres.x = body.x; pres.y = body.y; pres.z = body.z; pres.yaw = yaw; pres.pitch = pitch; pres.moving = Math.hypot(body.vx, body.vz) > 0.4;
      pres.airborne = !body.grounded; pres.mode = mode; pres.emote = emoteId; return pres;
    },
    update(dt) {
      dt = Math.min(dt, 0.1);
      const sens = 0.0022 * settings.sensitivity;
      yaw -= input.dx * sens; pitch = clamp(pitch - input.dy * sens * (settings.invertY ? -1 : 1), -1.52, 1.52);
      if (yaw > Math.PI) { yaw -= Math.PI * 2; lastYaw -= Math.PI * 2; } else if (yaw < -Math.PI) { yaw += Math.PI * 2; lastYaw += Math.PI * 2; }
      move(dt); updateCamera(dt);
      position.x = body.x; position.y = body.y; position.z = body.z;
      if (shoveWait > 0) shoveWait -= dt;
      if (emoteLeft > 0 && (emoteLeft -= dt) <= 0) emoteId = null;
      if (moving !== null && !sim.state.machines.has(moving)) setMode('walk');
      const color = sim.state.players.get(sim.me)?.color ?? viewColor; // changes when joining a room
      if (color !== viewColor) { viewColor = color; camera.remove(view.group); view.dispose(); view = makeView(color); camera.add(view.group); }

      deliverLate(dt);
      target = findTarget();
      view.muzzle(hand);
      if (input.active && !ride) {
        keys();
        if (mode === 'walk') { interact(dt); throwInput(dt); }
        else { action = null; if (mode === 'build') buildMode(); else if (mode === 'demolish') demolishMode(); else linkMode(); }
      } else { action = null; ring = null; }
      const mark = sim.state.objective?.marker ?? null, on = mark ? under(mark.x, mark.z) : undefined;
      beacon.update(dt, input.enabled && mode === 'walk' ? mark : null, mark ? heightAt(mark.x, mark.z) + (on ? heightOf(on.def) + 1.5 : 2.6) : 0, body, yaw, settings.reducedMotion);
      const ev = sim.state.event && !sim.state.event.done ? sim.state.event : null, jam = ev?.id === 'paperJam' ? under(ev.x, ev.z) : undefined;
      alert.update(dt, input.enabled && mode === 'walk' ? ev : null, ev ? heightAt(ev.x, ev.z) + (jam ? heightOf(jam.def) + 1.5 : 2.9) : 0, body, yaw, settings.reducedMotion);
      if (!input.held.has('Mouse0')) lastSwept.x = NaN;
      throwing.update(dt, hand, hitTest, () => view.play('grab'));

      const hl = target?.kind === 'machine' ? target.uid : null;
      if (hl !== highlighted) { highlighted = hl; machines.setHighlight(hl); }
      if (ring && !stamping() && Math.floor(ring.t * ring.duration / 0.5) !== Math.floor((ring.t * ring.duration - dt) / 0.5)) view.play('press'); // rummage and pump
      if (ring) { ringOut.t = ring.t; ringOut.window = ring.window; ringPublic = ringOut; } else ringPublic = null;

      shown.length = 0; for (const it of carry()) if (!throwing.isFlying(it.id)) shown.push(it);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      vi.vx = body.vx * c - body.vz * s; vi.vz = body.vx * s + body.vz * c; vi.vy = body.vy; vi.grounded = body.grounded;
      vi.yawRate = dt > 0 ? (yaw - lastYaw) / dt : 0; vi.pitchRate = dt > 0 ? (pitch - lastPitch) / dt : 0; lastYaw = yaw; lastPitch = pitch;
      vi.stepPhase = body.phase; vi.stepAmp = body.amp; vi.mode = mode; vi.ring = stamping() ? ringPublic : null; vi.aim = aim; vi.reducedMotion = settings.reducedMotion;
      view.update(dt, vi);
      input.endFrame();
    },
    dispose() {
      offs.forEach((f) => f()); input.dispose(); throwing.dispose(); beacon.dispose(); alert.dispose(); machines.setGhost(null); machines.setHighlight(null);
      camera.remove(view.group); view.dispose();
    },
  };
}
