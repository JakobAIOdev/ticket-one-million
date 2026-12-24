import * as THREE from 'three';
import { type RenderCtx } from '@/shared/render';
import type { AvatarsView, EmoteId, NetSession, PlayerId, PlayerState, Presence, WorldView } from '@/shared/types';
import { playerHex } from '@/player/color';
import { warmProps, type PropId } from '@/player/kit/props';
import { HandRig, L, R } from '@/player/kit/rig';
import { clamp, Spring } from '@/player/kit/spring';
import { createCarryStack } from '@/player/kit/stack';
import type { CarryStack, HandAction } from '@/player/kit/types';
import { createBody, lookFor, type Body } from './avatars-body';
import { TP_CLIPS } from './avatars-clips';
import { angleDelta, PoseBuffer, rayCapsule, type Pose3 } from './avatars-core';
import { NameTag } from './avatars-tag';

/** Presence x/y/z = feet of the player, yaw 0 looks to -Z, positive pitch looks up. */
const EMOTES: readonly EmoteId[] = ['wave', 'cheer', 'point', 'facepalm', 'dance'];
const HEIGHT = 1.72, RADIUS = 0.36, NEAR = 0.55;
const PROP: Record<Presence['mode'], PropId | null> = { walk: null, build: 'blueprint', demolish: 'mallet', link: 'plug' };

class Avatar {
  readonly root = new THREE.Group();
  readonly buffer = new PoseBuffer();
  readonly pose: Pose3 = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  leaving = false;
  gone = false;
  /** Has been on stage; the root may still be hidden while the camera is inside. */
  shown = false;
  private readonly hull = new THREE.Group();
  private readonly body: Body;
  private readonly rig: HandRig;
  private readonly stack: CarryStack;
  private readonly tag = new NameTag();
  private readonly pop = new Spring(0, 3.6, 0.42);
  private readonly squash = new Spring(0, 4.2, 0.3);
  private readonly stackLift = new Spring(0, 3.5, 0.5);
  private readonly eyeX = new Spring(0, 4, 0.22);
  private readonly eyeY = new Spring(0, 4, 0.22);
  private bodyYaw = 0; private headYaw = 0;
  private vx = 0; private vz = 0; private amp = 0; private phase = 0; private air = 0;
  private wasAir = false; private emote: EmoteId | null = null;
  private time: number; private blink = 2; private placed = false;

  constructor(readonly id: PlayerId, readonly color: number) {
    const hex = color, look = lookFor(id, hex);
    this.time = (id.charCodeAt(id.length - 1) % 17) * 0.7;
    this.body = createBody(look);
    this.body.mesh.rotation.y = Math.PI;
    this.rig = new HandRig(TP_CLIPS, { skin: look.skin, cuff: hex, scale: 1.3, shadow: true });
    this.stack = createCarryStack({ maxHeight: 0.8, scale: 1.05 });
    this.hull.add(this.body.mesh);
    this.root.add(this.hull, this.rig.right.group, this.rig.left.group, this.stack.group, this.tag.sprite);
    this.root.name = `avatar-${id}`; this.root.visible = false;
  }

  react(a: HandAction): void {
    this.rig.play(a);
    this.squash.v += a === 'grab' || a === 'put' ? -0.5 : -0.9;
  }

  update(dt: number, now: number, p: Presence | undefined, s: PlayerState | undefined, ground: WorldView, cam: THREE.Vector3): void {
    this.time += dt;
    const q = this.pose, px = q.x, pz = q.z;
    let jumped = false;
    if (p) jumped = this.buffer.push(now, p.x, p.y, p.z, p.yaw, p.pitch);
    if (!this.buffer.sample(now, q)) return;
    if (jumped || !this.placed) { this.bodyYaw = q.yaw; this.vx = this.vz = 0; this.placed = true; }
    this.root.visible = this.shown = true;
    const y = Math.max(q.y, ground.groundHeight(q.x, q.z));
    this.root.position.set(q.x, y, q.z);

    // ---- velocity in body space
    let ax = 0, az = 0;
    if (!jumped && dt > 0) {
      const e = 1 - Math.exp(-dt * 12), nx = this.vx + ((q.x - px) / dt - this.vx) * e, nz = this.vz + ((q.z - pz) / dt - this.vz) * e;
      const c = Math.cos(this.bodyYaw), n = Math.sin(this.bodyYaw), wx = (nx - this.vx) / dt, wz = (nz - this.vz) / dt;
      ax = wx * c - wz * n; az = wx * n + wz * c;
      this.vx = nx; this.vz = nz;
    }
    const speed = Math.hypot(this.vx, this.vz), airborne = p?.airborne ?? false;
    const c = Math.cos(this.bodyYaw), n = Math.sin(this.bodyYaw), fwd = -(this.vx * n + this.vz * c), side = this.vx * c - this.vz * n;
    const target = airborne ? 0 : clamp(speed / 3.2, 0, 1), k = 1 - Math.exp(-dt * 10);
    this.amp += (target - this.amp) * k; this.air += ((airborne ? 1 : 0) - this.air) * k;
    this.phase += dt * (3.5 + speed * 1.75) * (this.amp > 0.02 ? 1 : 0);
    // The body follows the head with a little delay, at once while walking.
    const turn = angleDelta(this.bodyYaw, q.yaw);
    this.bodyYaw += turn * (1 - Math.exp(-dt * (4 + speed * 3)));
    const turned = clamp(angleDelta(this.bodyYaw, q.yaw), -0.9, 0.9);
    this.headYaw += (turned - this.headYaw) * (1 - Math.exp(-dt * 22));
    this.root.rotation.y = this.bodyYaw;

    if (airborne && !this.wasAir) this.squash.v += 2.4;
    if (!airborne && this.wasAir) this.squash.v -= 3.4;
    this.wasAir = airborne;

    // ---- emotes: start on change, dance repeats while it is held
    const em = p && p.emote !== null && EMOTES.includes(p.emote) ? p.emote : null;
    if (em && (em !== this.emote || (em === 'dance' && this.rig.action === null))) this.rig.play(em);
    if (!em && this.emote === 'dance' && this.rig.action === 'dance') this.rig.stop();
    this.emote = em;

    const act = this.rig.action, t = this.rig.clipTime;
    let hop = 0, nod = 0, sway = 0, lean = 0, tilt = 0;
    if (act === 'cheer') hop = Math.abs(Math.sin(t * Math.PI / 0.4)) * 0.16;
    else if (act === 'dance') { const b = t * Math.PI / 0.25; hop = Math.abs(Math.sin(b)) * 0.07; sway = Math.sin(b * 0.5 + 0.8) * 0.17; tilt = Math.sin(b * 0.5) * 0.3; }
    else if (act === 'facepalm') { const e = clamp((t - 0.25) * 8, 0, 1) * clamp((1.9 - t) * 4, 0, 1); nod = 0.26 * e; lean = 0.1 * e; tilt = Math.sin(t * 9) * 0.07 * e; }
    else if (act === 'wave') { sway = Math.sin(t * 7.1) * 0.05; tilt = -0.14 * clamp(t * 5, 0, 1) * clamp((1.7 - t) * 4, 0, 1); }

    // ---- body
    const step = Math.sin(this.phase), lift = Math.cos(this.phase), a = this.amp;
    const bob = Math.abs(lift) * 0.055 * a, breathe = Math.sin(this.time * 2.1) * 0.012 * (1 - a);
    const sq = clamp(this.squash.step(0, dt), -0.3, 0.3) + breathe + this.air * 0.04;
    this.hull.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
    this.hull.position.y = bob + hop;
    this.hull.rotation.set(-clamp(fwd * 0.026, -0.14, 0.16) - lean, 0, step * 0.075 * a + sway - clamp(side * 0.02, -0.1, 0.1));
    const { head, footL, footR, eyes, pupils } = this.body;
    // Bones live in the people kit's space, which looks to +Z.
    head.rotation.set(clamp(-q.pitch * 0.75, -0.55, 0.5) + nod, this.headYaw * 0.9, tilt - step * 0.04 * a, 'YXZ');
    const dir = fwd >= -0.3 ? 1 : -1;
    footL.position.z = 0.06 + step * 0.17 * a * dir - this.air * 0.05; footR.position.z = 0.06 - step * 0.17 * a * dir + this.air * 0.07;
    footL.position.y = 0.055 - bob - hop + Math.max(0, lift * dir) * 0.13 * a - this.air * 0.05; footR.position.y = 0.055 - bob - hop + Math.max(0, -lift * dir) * 0.13 * a - this.air * 0.02;
    if (act === 'cheer') { footL.position.y += hop; footR.position.y += hop; }
    if (act === 'dance') { const b = Math.sin(t * Math.PI / 0.5); footL.position.y += Math.max(0, b) * 0.1; footR.position.y += Math.max(0, -b) * 0.1; }
    footL.rotation.x = -step * 0.35 * a + this.air * 0.5; footR.rotation.x = step * 0.35 * a + this.air * 0.35;

    // ---- googly eyes
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.6 + ((this.time * 7.3) % 1) * 3.4;
    const lid = act === 'facepalm' && t > 0.25 ? 0.12 : this.blink < 0 ? 0.1 : 1;
    eyes.scale.y += (lid - eyes.scale.y) * (1 - Math.exp(-dt * 45)); pupils.scale.y = eyes.scale.y;
    const glance = Math.sin(this.time * 0.53) * Math.sin(this.time * 0.31 + 2) > 0.35 ? 0.016 : 0;
    pupils.position.x = eyes.position.x + clamp(this.eyeX.step(clamp(ax * 0.0016 + turned * 0.03, -0.028, 0.028) + glance * (1 - a), dt), -0.03, 0.03);
    pupils.position.y = eyes.position.y + clamp(this.eyeY.step(clamp(-this.squash.v * 0.006, -0.03, 0.03), dt), -0.034, 0.034);

    // ---- hands and what they hold
    const rig = this.rig, items = s?.carry;
    if (items) this.stack.setItems(items);
    const carrying = (items?.length ?? 0) > 0, mode = p?.mode ?? 'walk';
    rig.prop = PROP[mode] ?? null; rig.leftBusy = carrying; rig.motion = 2;
    const working = act !== null && !EMOTES.includes(act as EmoteId), high = this.air * 0.3;
    if (carrying) { rig.rest(L, 0.17, 0.62, -0.5, 0.25, -0.1, -2.2); rig.poseL = 'open'; }
    else { rig.rest(L, 0.46 + high * 0.4, 0.62 + high, -0.08, -0.75 + this.air * 0.9, 0.15, -1.1); rig.poseL = this.air > 0.5 ? 'open' : 'relaxed'; }
    if (working) { rig.rest(R, 0.3, 0.92, -0.42, 0.1, 0.1, act.startsWith('stamp') || (rig.prop && mode !== 'link') ? -1.42 : -0.5); }
    else if (rig.prop) rig.rest(R, 0.46, 0.84, -0.26, 0.2, 0.1, mode === 'link' ? -0.4 : -1.42);
    else if (carrying) rig.rest(R, 0.17, 0.62, -0.5, 0.25, -0.1, -2.2);
    else rig.rest(R, 0.46 + high * 0.4, 0.62 + high, -0.08, -0.75 + this.air * 0.9, 0.15, -1.1);
    rig.poseR = rig.prop ? 'grip' : carrying ? 'open' : this.air > 0.5 ? 'open' : 'relaxed';
    const swing = step * 0.2 * a * (carrying ? 0.12 : 1) * dir, drift = Math.sin(this.time * 2.1 - 0.7) * 0.012 + bob + hop * 0.6;
    rig.extra[R + 2] = swing; rig.extra[L + 2] = -swing;
    rig.extra[R + 1] = drift + Math.abs(swing) * 0.35; rig.extra[L + 1] = drift + Math.abs(swing) * 0.35;
    rig.extra[R + 3] = -swing * 2.2; rig.extra[L + 3] = swing * 2.2;
    rig.update(dt);
    this.stack.group.position.set(0, 0.63 + this.stackLift.step(bob + hop * 0.6, dt), -0.5);
    this.stack.update(dt, ax, az);

    // ---- name plate and pop
    if (s) this.tag.set(s.name, this.color);
    this.tag.sprite.position.y = Math.max(1.98, carrying ? 0.63 + this.stack.height + 0.3 : 0) + bob + hop;
    const tagY = y + this.tag.sprite.position.y;
    this.tag.update(Math.hypot(cam.x - q.x, cam.y - tagY, cam.z - q.z));
    if (this.leaving) this.gone = this.pop.step(-0.25, dt * 1.5) < 0.02;
    else this.pop.step(1, dt);
    this.root.scale.setScalar(Math.max(0.001, this.pop.x));
    // Players do not collide. From inside a colleague one would see nothing but coat.
    if (Math.hypot(cam.x - q.x, cam.z - q.z) < NEAR && cam.y > y - 0.2 && cam.y < y + HEIGHT + 0.4) this.root.visible = false;
  }

  dispose(): void {
    this.rig.dispose(); this.stack.dispose(); this.tag.dispose(); this.body.dispose(); this.root.removeFromParent();
  }
}

export function createAvatars(ctx: RenderCtx, net: NetSession, world: WorldView): AvatarsView {
  const layer = new THREE.Group();
  layer.name = 'avatars';
  ctx.scene.add(layer);
  warmProps();
  const avatars = new Map<PlayerId, Avatar>();
  const cam = new THREE.Vector3();
  let now = 0;

  const colorOf = (s: PlayerState): number => playerHex(s.color);
  const active = (id: PlayerId): Avatar | null => { const a = avatars.get(id); return a && !a.leaving ? a : null; };
  const off = [
    net.sim.on('stamped', (e) => active(e.player)?.react(e.grade === 'perfect' ? 'stampPerfect' : e.grade === 'ok' ? 'stampOk' : 'stampMiss')),
    net.sim.on('carry', (e) => active(e.player)?.react(e.reason === 'take' || e.reason === 'receive' ? 'grab' : e.reason === 'throw' ? 'throw' : 'put')),
    net.sim.on('built', (e) => active(e.player)?.react('build')),
  ];

  return {
    update(dt) {
      dt = Math.min(dt, 0.1);
      now += dt;
      const players = net.sim.state.players;
      for (const id of net.presence.keys()) {
        if (avatars.has(id) || id === net.sim.me) continue;
        const s = players.get(id);
        if (!s || !s.online) continue;
        const a = new Avatar(id, colorOf(s));
        avatars.set(id, a); layer.add(a.root);
      }
      ctx.camera.getWorldPosition(cam);
      for (const [id, a] of avatars) {
        const p = net.presence.get(id), s = players.get(id);
        // A changed colour simply leaves and re-enters in the new coat.
        if (!p || !s || !s.online || colorOf(s) !== a.color) a.leaving = true;
        a.update(dt, now, p, s, world, cam);
        if (a.gone || (a.leaving && !a.shown)) { a.dispose(); avatars.delete(id); }
      }
    },
    pick(o, d, max) {
      const len = Math.hypot(d.x, d.y, d.z);
      if (len < 1e-9) return null;
      let id: PlayerId | null = null, best = max;
      for (const a of avatars.values()) {
        if (a.leaving || !a.root.visible) continue;
        const r = a.root.position, t = rayCapsule(o.x, o.y, o.z, d.x / len, d.y / len, d.z / len, r.x, r.y, r.z, RADIUS, HEIGHT);
        if (t !== null && t <= best) { best = t; id = a.id; }
      }
      return id === null ? null : { id, distance: best };
    },
    dispose() {
      for (const f of off) f();
      for (const a of avatars.values()) a.dispose();
      avatars.clear(); layer.removeFromParent();
    },
  };
}
