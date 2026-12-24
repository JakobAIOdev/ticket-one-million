/**
 * The ending: Counter 1 floats down to the player under a bunch of balloons. Purely visual, driven by state.finale.
 * One cursor (step, t) runs through the phases. If the sim is ahead, the cursor plays the rest faster instead of cutting;
 * created or loaded in the middle of the finale, it snaps to the matching pose.
 */
import * as THREE from 'three';
import { t as text } from '@/shared/i18n';
import { PAL, type RenderCtx } from '@/shared/render';
import type { FinalePhase, Sim, WorldView } from '@/shared/types';
import { rng, surface, xf } from '@/world/kit';
import { createSpeechCard } from './bubbles';
import * as M from './finaleModels';
import { createPerson } from './person';

/** Where the player stands to talk to Counter 1. */
export const FINALE_SPOT = { x: 0, z: 44.5 } as const;
/** South of every build zone, where the feeder strand used to queue, so no machine can be in the way.
 * Ground point below the booth once it has landed; its window faces +Z, the desk is about 4.4 m up. */
export const COUNTER_ONE = { x: 0, y: 4.4, z: 41 } as const;
/** The basket for the golden Form 27B when it is down. */
export const FINALE_BASKET = { x: M.BASKET.x, y: 1.3, z: COUNTER_ONE.z + M.BASKET.z } as const;

const ORDER: readonly FinalePhase[] = ['none', 'need27B', 'stamp27B', 'handOver', 'ending', 'done'];
const NEED = 1, STAMP = 2, HAND = 3, END = 4, DONE = 5;
const SIT = 3.98, DESCENT = 15, HIT = 7.18, HAND_END = 22, LIFT = 24, GONE = 62;
/** [second, line] per step; the texts are finale.<phase>.<line>. */
const SCRIPT: readonly (readonly [number, number, number])[][] = [[],
  [[0.9, 0, 5], [7, 1, 5], [13, 2, 5], [19, 3, 5], [25, 4, 5], [31, 5, 5]],
  [[1, 0, 5], [7, 1, 5], [18, 2, 5]],
  [[3.4, 0, 2.6], [8.9, 1, 4], [13.6, 2, 4.6], [18.4, 3, 4.6], [23.4, 4, 5]],
  [[0.6, 0, 4.6], [5.6, 1, 3.6], [9.6, 2, 4.4], [14.2, 3, 4.2], [18.6, 4, 4], [22.8, 5, 4.6]],
  []];
const LOOP = [0, 48, 36, 0, 0, 0] as const;

const { smoothstep, clamp, lerp, damp } = THREE.MathUtils;
/** 0..1 between a and b, eased. */
const seg = (t: number, a: number, b: number) => smoothstep(t, a, b);
const TAU = Math.PI * 2;

export function createFinale(ctx: RenderCtx, sim: Sim, world: WorldView): { update(dt: number): void; dispose(): void } {
  let scene: ReturnType<typeof build> | null = null, step = 0, t = 0, snap = true;
  const off = [
    sim.on('loaded', () => { snap = true; }),
    sim.on('finale', (e) => { if (e.phase === 'none') snap = true; }),
  ];
  const drop = () => { if (scene) { scene.dispose(); scene = null; } step = 0; t = 0; };
  return {
    update(dt) {
      const want = ORDER.indexOf(sim.state.finale);
      if (want <= 0) { if (step) drop(); snap = false; return; }
      let jump = false;
      if (snap || want < step || (step === 0 && want > NEED)) { jump = true; step = want; t = want === HAND ? HAND_END + 9 : want === END ? GONE : want === DONE ? 10 : 0.5; }
      else if (step === 0) { step = NEED; t = 0; }
      snap = false; scene ??= build(ctx, world);
      if (jump) scene.arrive = 1;
      let rate = 1;
      if (want > step) {
        if (step < HAND) { step++; t = 0; }
        else if (step === HAND) { if (t >= HAND_END) { step = END; t = 0; } else rate = 2.4; }
        else if (t >= GONE) { step = DONE; t = 0; } else if (t < LIFT && want === DONE) rate = 2.4;
      }
      if (scene.arrive < 1) scene.arrive = Math.min(1, scene.arrive + (dt / DESCENT) * (want > NEED ? 3 : 1)); else t += dt * rate;
      scene.update(dt, step, t, rate, jump);
    },
    dispose() { off.forEach((f) => f()); drop(); },
  };
}

/** Everything visible. Exists only while the finale runs. */
function build(ctx: RenderCtx, world: WorldView) {
  const root = new THREE.Group(); root.name = 'finale';
  const ground = world.groundHeight(COUNTER_ONE.x, COUNTER_ONE.z), spotY = world.groundHeight(FINALE_SPOT.x, FINALE_SPOT.z) - ground;
  root.position.set(COUNTER_ONE.x, ground, COUNTER_ONE.z); ctx.scene.add(root); // root = kiosk space without the sway
  const kiosk = new THREE.Group(); root.add(kiosk);
  const signs = M.createSigns(), gloss = M.glossMaterial(), matte = surface('matte'), metal = surface('metal');
  const own: THREE.BufferGeometry[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, cast = false) => { own.push(g); const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o; };

  mesh(M.kioskConcrete(), surface('concrete'), kiosk, true); mesh(M.kioskBrass(), metal, kiosk); mesh(M.kioskMatte(), matte, kiosk); mesh(M.kioskGlow(), surface('glow'), kiosk).receiveShadow = false;
  mesh(M.quads([['counter', 2.75, 0.564, xf(0, 6.62, 1.84, 0, 0.16)], ['serving', 1.3, 0.305, xf(0, 3.93, 1.58, 0, 0.22)]]), signs.material, kiosk);
  const flip = mesh(M.quads([['flipA', 0.92, 0.423, xf(0, -0.21, 0.007)], ['flipB', 0.92, 0.423, xf(0, -0.21, -0.007, Math.PI)]]), signs.material, kiosk); flip.scale.setScalar(1.16); flip.position.set(-0.82, 6.2, 1.62);
  const balloons = mesh(M.balloonCluster(), gloss, kiosk, true); balloons.position.y = M.CROWN;
  const basket = mesh(M.basketGeometry(), metal, kiosk), cable = mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: PAL.woodDark, roughness: 0.9 }), kiosk);
  const form = mesh(M.quads([['form', 0.45, 0.6, xf()]]), signs.gold, kiosk), outline = mesh(M.quads([['outline', 0.54, 0.72, xf()]]), signs.material, kiosk);
  const stamp = mesh(M.stampGeometry(), gloss, kiosk);
  const cone = M.lightCone(new THREE.Vector3(0, 3.3, 1.7), new THREE.Vector3(FINALE_SPOT.x - COUNTER_ONE.x, spotY + 0.045, FINALE_SPOT.z - COUNTER_ONE.z), 1.35), light = mesh(cone.geometry, cone.material, root); light.receiveShadow = false; light.renderOrder = 1050;

  // the clerk: pivot leans, hands are free
  const S = 1.42, lady = new THREE.Group(), pivot = new THREE.Group(), p = createPerson(M.LADY); lady.scale.setScalar(S); kiosk.add(lady); lady.add(pivot); pivot.add(p.body);
  mesh(M.ladyFace(), matte, pivot); const handL = p.handL, handR = p.handR; for (const h of [handL, handR]) { h.scale.setScalar(S); h.castShadow = false; kiosk.add(h); }
  const lidGeo = new THREE.SphereGeometry(1, 14, 6, 0, TAU, 0, Math.PI / 2); own.push(lidGeo);
  const white = (g: THREE.BufferGeometry) => { g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3)); return g; };
  const lids = new THREE.InstancedMesh(white(lidGeo), matte, 4); pivot.add(lids); lids.frustumCulled = false; const lidCol = new THREE.Color(M.LADY.skin).multiplyScalar(0.93), ink = new THREE.Color(PAL.ink);
  for (let i = 0; i < 4; i++) lids.setColorAt(i, i < 2 ? lidCol : ink);
  const cap = mesh(M.capGeometry(), gloss, root), cushion = mesh(M.cushionGeometry(), matte, root), suitcase = mesh(M.suitcaseGeometry(), matte, kiosk), solo = mesh(M.soloBalloon(), gloss, kiosk);
  const rookie = new THREE.Group(); root.add(rookie); mesh(M.newcomerGeometry(), matte, rookie, true); mesh(M.quads([['ticket', 0.4, 0.55, xf(0.4, 0.98, 0.3, 0.12)], ['ticket', 0.4, 0.55, xf(0.4, 0.98, 0.29, 0.12 + Math.PI)]]), signs.material, rookie); rookie.scale.setScalar(0.72);

  // paper: confetti and planes
  const N = 170, paperGeo = white(new THREE.BoxGeometry(0.1, 0.003, 0.07)); own.push(paperGeo);
  const paper = new THREE.InstancedMesh(paperGeo, matte, N); paper.frustumCulled = false; root.add(paper);
  const R = rng(1_000_001), pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), age = new Float32Array(N).fill(99), life = new Float32Array(N), size = new Float32Array(N), spin = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { spin[i * 2] = 2 + R() * 6; spin[i * 2 + 1] = R() * TAU; paper.setColorAt(i, new THREE.Color([PAL.paper, PAL.paper, PAL.terracotta, PAL.sage, PAL.brass, PAL.officeBlue, 0xd98a8a][i % 7]!)); }
  let next = 0, alive = 0, rain = 0;
  const emit = (x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, l: number) => { const i = next; next = (next + 1) % N; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; size[i] = s; life[i] = l; age[i] = 0; };
  const PL = 7, planes = mesh(M.planeGeometry(), matte, root); planes.visible = false; const fleet = new THREE.InstancedMesh(planes.geometry, matte, PL); fleet.frustumCulled = false; root.add(fleet); root.remove(planes);
  const card = createSpeechCard(27, false); ctx.scene.add(card.mesh);

  // scratch and state
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(), camK = new THREE.Vector3(), tip = new THREE.Vector3();
  const wantL = new THREE.Vector3(), wantR = new THREE.Vector3(), at = new THREE.Vector3(0, SIT, 0.5), wantAt = new THREE.Vector3(), goal = new THREE.Vector3(), capPos = new THREE.Vector3(), capQ = new THREE.Quaternion(), headQ = new THREE.Quaternion();
  const flight = new THREE.CatmullRomCurve3([[-2.55, 3.98, 0.3], [-3, 5.6, 1.2], [-4.4, 8.6, 5], [-11, 15, 16], [-40, 34, 48], [-120, 80, 125]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  const inbound = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 126, -142), new THREE.Vector3(26, 122, -70), new THREE.Vector3(-10, 34, -6), new THREE.Vector3(0, 0, 0)), here = new THREE.Vector3(), was = new THREE.Vector3();
  let clock = 0, yaw = 0, lean = 0.3, roll = 0, jolt = 0, joltV = 0, flipA = 0, flipV = 0, flipN = 0, basketY = 4.5, blink = 2, lid = 0, lastT = -1, lastStep = 0, tiltX = 0, tiltZ = 0;

  const sign = (n: number, key: string, now: boolean) => { if (n === flipN) return; flipN = n; if (n % 2) signs.state.b = key; else signs.state.a = key; signs.redraw(); if (now) { flipA = n * Math.PI; flipV = 0; } };
  const show = (serving: string, stamps: number) => { const s = signs.state; if (s.serving !== serving || s.stamps !== stamps) { s.serving = serving; s.stamps = stamps; signs.redraw(); } };
  const burst = () => {
    for (let i = 0; i < 80; i++) { const a = R() * TAU, k = 2.4 + R() * 2.8; emit(Math.cos(a) * 0.35, 4.6, 1.8 + Math.sin(a) * 0.35, Math.cos(a) * k, 0.8 + R() * 2.6, Math.sin(a) * k + 0.8, 0.8 + R() * 0.7, 5 + R() * 3); }
    for (let i = 0; i < 22; i++) { const a = R() * TAU, k = 1 + R() * 1.8; emit(Math.cos(a) * 0.25, 4.55, 1.85, Math.cos(a) * k, 1.2 + R() * 2, Math.sin(a) * k + 0.6, -(0.35 + R() * 0.5), 1.1); }
  };
  const inkBlob = new THREE.Color(PAL.stampRed);

  return {
    /** 0 = still up at the tower, 1 = landed. */
    arrive: 0,
    update(dt: number, step: number, t: number, rate: number, jump: boolean) {
      clock += dt; const cam = ctx.camera, landed = this.arrive >= 1, D = (k: number) => (jump ? 1 : 1 - Math.exp(-k * dt));
      const hand = step === HAND, end = step >= END, T = step === DONE ? GONE + t : t, handT = step > HAND ? 99 : hand ? t : -1;
      const fresh = step !== lastStep; if (fresh) { lastT = -1; lastStep = step; }
      const passed = (x: number) => !jump && lastT < x && t >= x;

      // ---- booth: flight, sway, bounce
      const a = this.arrive, k = a * a * a * (a * (a * 6 - 15) + 10); was.copy(here); inbound.getPoint(k, here);
      const vx = dt > 0 && !jump ? (here.x - was.x) / dt : 0, vz = dt > 0 && !jump ? (here.z - was.z) / dt : 0; tiltX = damp(tiltX, clamp(-vz * 0.012, -0.16, 0.16), 2, dt); tiltZ = damp(tiltZ, clamp(vx * 0.012, -0.16, 0.16), 2, dt);
      if (hand && passed(HIT)) { joltV = -2.6; burst(); show('1,000,000', 2); }
      joltV += (-150 * jolt - 7 * joltV) * Math.min(dt, 0.04); jolt += joltV * Math.min(dt, 0.04);
      const sx = Math.sin(clock * 0.62) * 0.013, sz = Math.sin(clock * 0.47 + 1) * 0.017;
      kiosk.position.set(here.x + Math.sin(clock * 0.37) * 0.05, here.y + Math.sin(clock * 0.8) * 0.05 + jolt, here.z); kiosk.rotation.set(tiltX + sx + jolt * 0.1, 0, tiltZ + sz);
      balloons.rotation.set(-tiltX * 1.5 - sx * 3 + Math.sin(clock * 0.9) * 0.015, Math.sin(clock * 0.21) * 0.08, -tiltZ * 1.5 - sz * 3.4); balloons.scale.y = 1 - jolt * 0.35;
      kiosk.updateWorldMatrix(true, false); camK.copy(cam.position).applyMatrix4(m4.copy(kiosk.matrixWorld).invert());
      cone.material.uniforms.uK!.value = landed ? damp(cone.material.uniforms.uK!.value as number, (end ? 0.45 : 1) * (0.9 + 0.1 * Math.sin(clock * 2.1)), 2, dt) : 0; light.visible = landed;

      // ---- signs
      if (landed) { if (end && T > LIFT + 2.5) sign(2, 'finale.sign.next', jump); else sign(1, 'finale.sign.open', jump); }
      show(end && T > LIFT + 2.5 ? '1,000,001' : '1,000,000', step < HAND ? 0 : handT > HIT ? 2 : 1);
      if (jump && end) { signs.state.a = 'finale.sign.next'; signs.redraw(); }
      flipV += (60 * (flipN * Math.PI - flipA) - 6 * flipV) * Math.min(dt, 0.04); flipA += flipV * Math.min(dt, 0.04); flip.rotation.set(Math.sin(clock * 1.1) * 0.05, flipA + Math.sin(clock * 0.7) * 0.05, 0);

      // ---- basket and golden form
      const down = step === STAMP ? seg(t, 0.2, 1.8) : hand ? 1 - seg(t, 0.1, 1.7) : 0, by = lerp(3.75, FINALE_BASKET.y, down); basketY = damp(basketY, by, 14, dt); if (jump) basketY = by;
      basket.position.set(M.BASKET.x, basketY, M.BASKET.z); basket.rotation.set(Math.sin(clock * 1.3) * 0.03, Math.sin(clock * 0.4) * 0.25, Math.sin(clock * 1.1) * 0.03);
      cable.position.set(M.BASKET.x, basketY + 1.0, M.BASKET.z); cable.scale.y = Math.max(0.05, 6.14 - basketY - 1.0);
      form.visible = step >= STAMP;
      if (form.visible) {
        v.set(M.BASKET.x, basketY + 0.36, M.BASKET.z); e.set(-0.32, Math.sin(clock * 1.2) * 0.35, 0); q.setFromEuler(e);
        if (step > STAMP) {
          const toFace = seg(handT, 1.7, 2.6), desk = seg(handT, 5.2, 6), up = seg(handT, 8.1, 9), hang = seg(handT, 12.4, 13.6);
          v.lerp(v2.set(0.06 + Math.sin(handT * 1.7) * 0.05, 4.86, 2.0), toFace); q.slerp(q2.setFromEuler(e.set(-0.42, 0.18 + Math.sin(handT * 1.3) * 0.22, 0.06)), toFace);
          v.lerp(v2.set(0, 4.43, 1.8), desk); q.slerp(q2.setFromEuler(e.set(-Math.PI / 2 + 0.24, 0, 0)), desk);
          v.lerp(v2.set(0.1, 5.02, 2.0), up); q.slerp(q2.setFromEuler(e.set(-0.3, Math.sin(clock * 1.4) * 0.14, 0.05)), up);
          v.lerp(v2.set(-1.52, 5.32, 1.44), hang); q.slerp(q2.setFromEuler(e.set(0, 0, 0.05)), hang);
        }
        form.position.copy(v); form.quaternion.copy(q);
      }

      // ---- the clerk
      const dist = Math.hypot(camK.x, camK.z - 1.2), stand = Math.max(seg(handT, 13.2, 14.4), end ? 1 : 0), face = clamp(Math.atan2(camK.x - at.x, camK.z - at.z), -0.75, 0.75);
      let wy = face, wl = lerp(0.5, 0.3, seg(dist, 4, 15)), wr = Math.sin(clock * 0.9) * 0.025, close = 0.12, rateAt = 7, lookForm = false;
      wantAt.set(0, lerp(SIT, SIT + 0.12, stand), 0.5); wantL.set(0.5, 4.56, 1.62); wantR.set(-0.5, 4.56, 1.62);
      lady.visible = handL.visible = handR.visible = T < GONE || !end; outline.visible = false; suitcase.visible = false; stamp.position.set(0.98, 4.5, 1.42); stamp.rotation.set(0, 0.3, 0);
      if (step === NEED) {
        // over the glasses, tapping the counter, showing the hole where Form 27B should be
        const tap = Math.max(0, Math.sin(clock * 9)) * seg(Math.sin(clock * 0.9), 0.1, 0.4), upK = landed ? seg(t, 1.6, 2.4) : 0;
        wantR.set(-0.42, 4.55 + tap * 0.12, 1.7); wantL.set(0.8, lerp(4.5, 4.92, upK), lerp(1.4, 1.9, upK)); close = 0.34; wl += 0.05;
        if (upK > 0.02) { outline.visible = true; outline.position.set(handL.position.x + 0.02, handL.position.y + 0.3, handL.position.z + 0.05); outline.rotation.set(-0.3, face * 0.5 + Math.sin(clock * 1.7) * 0.12, Math.sin(clock * 2.3) * 0.05); outline.scale.setScalar(Math.max(0.01, upK)); }
      } else if (step === STAMP) {
        wantR.set(-0.62, 4.58, 1.75); wantL.set(0.86, 5.12, 1.5); wl += 0.06; close = 0.05;
        stamp.position.set(handL.position.x + 0.02, handL.position.y - 0.62, handL.position.z + 0.02); stamp.rotation.set(0.12, 0, Math.sin(clock * 2) * 0.06);
      } else if (hand) {
        const f = form.position, grab = seg(t, 1.3, 1.9), free = seg(t, 5.6, 6.1);
        if (t < 6.1) { lookForm = t > 1.2; wantL.lerp(v.set(f.x + 0.24, f.y - 0.05, f.z), grab); wantR.lerp(v.set(f.x - 0.24, f.y - 0.05, f.z), grab); wl = lerp(wl, 0.3, grab); wr = Math.sin(t * 2.6) * 0.08 * grab; close = 0.3; }
        if (t > 5.4 && t < 9) { // the big one: lift, hold it, slam
          const lift = seg(t, 5.9, 6.7), slam = clamp((t - 7.02) / 0.16, 0, 1) ** 2, back = seg(t, 7.95, 8.6), hy = lerp(lerp(4.5, 5.5 + Math.sin(t * 34) * 0.012, lift), 4.47, slam);
          stamp.position.set(lerp(lerp(0.98, 0.72, lift), 0, slam), hy, lerp(1.42, 1.86, lift)); stamp.rotation.set(-0.3 * lift * (1 - slam) + 0.24 * slam, 0.3 * (1 - lift), 0.3 * lift * (1 - slam));
          stamp.position.lerp(v.set(0.98, 4.5 + Math.sin(back * Math.PI) * 0.4, 1.42), back); stamp.rotation.x *= 1 - back;
          const g = Math.min(free, 1 - back); wantL.lerp(v.set(stamp.position.x + 0.16, stamp.position.y + 0.58, stamp.position.z), g); wantR.lerp(v.set(stamp.position.x - 0.16, stamp.position.y + 0.58, stamp.position.z), g); rateAt = 40; lookForm = t < 7.6;
          wl = lerp(wl, lift * (1 - slam) > 0.5 ? 0.02 : 0.46, g); close = slam > 0 && t < 7.6 ? 0.95 : 0.1;
        }
        if (t > 8.4 && t < 13.8) { const g = seg(t, 8.4, 9) * (1 - seg(t, 13.3, 13.8)); wantL.lerp(v.set(f.x + 0.24, f.y - 0.08, f.z), g); wantR.lerp(v.set(f.x - 0.24, f.y - 0.08, f.z), g); }
        if (t > 13.8) { wl = 0.12; const g = seg(t, 14.2, 15) * (1 - seg(t, 17.2, 18.2)); wantR.lerp(v.set(-0.5, 5.95, 0.95), g); wantL.lerp(v.set(0.5, 5.95, 0.95), g); if (t > 15 && t < 18.2) { const o = seg(t, 15, 16.4); wantR.lerp(v.set(-0.34, 5.35, 1.95), o * g); wantL.lerp(v.set(0.34, 5.35, 1.95), o * g); } }
        if (t > 20 && t < 23.5) wantR.set(-0.6, 5.5 + Math.sin(t * 9) * 0.16, 1.5);
      } else if (end && lady.visible) {
        // out through the side, suitcase in one hand, balloon in the other
        const w1 = seg(T, 1.6, 2.6), w2 = seg(T, 2.4, 4.6), fly = clamp((T - LIFT) / (GONE - LIFT), 0, 1), walking = T > 1.6 && T < 4.7;
        wantAt.lerp(v.set(-0.3, 3.92, 0), w1).lerp(v.set(-2.55, 3.98, 0.3), w2); if (walking) wantAt.y += Math.abs(Math.sin(T * 8)) * 0.07;
        if (fly > 0) { flight.getPoint(Math.pow(fly, 1.55), wantAt); }
        wy = walking ? -Math.PI / 2 : clamp(Math.atan2(camK.x - at.x, camK.z - at.z), -2.6, 2.6); wl = walking ? 0.1 : T < LIFT ? 0.16 : 0.06; wr = fly > 0 ? Math.sin(T * 1.1) * 0.16 : wr; rateAt = fly > 0 ? 12 : 9;
        const c = Math.cos(yaw), s = Math.sin(yaw), place = (o: THREE.Vector3, x: number, y: number, z: number) => o.set(at.x + (x * c + z * s) * S, at.y + y * S, at.z + (z * c - x * s) * S);
        const grab = seg(T, 5, 6), wave = T > 7 ? Math.sin(T * 5.2) : 0, hello = seg(T, LIFT - 4, LIFT - 3) * (Math.sin(T * 0.8) > -0.3 ? 1 : 0.35);
        place(wantL, 0.52, 0.74 + hello * 0.55 + wave * 0.16 * hello, 0.16); place(wantR, -0.52, 0.8, 0.2); if (fly > 0) place(wantR, -0.4, 1.7, 0.16); else wantR.lerp(v.set(M.RAIL.x + 0.05, M.RAIL.y + 0.32, M.RAIL.z - 0.05), grab);
        suitcase.visible = T > 0.9; suitcase.scale.setScalar(Math.max(0.01, seg(T, 0.9, 1.3)));
      }
      if (step !== HAND && step !== STAMP) stamp.visible = true;
      at.lerp(wantAt, D(end ? 12 : 6)); const spinTo = wy - yaw; yaw += spinTo * D(6); lean += (wl - lean) * D(7); roll += (wr - roll) * D(6);
      lady.position.copy(at); lady.rotation.y = yaw; pivot.rotation.set(lean, 0, roll); pivot.scale.y = 1 + Math.sin(clock * 2.1) * 0.006 - Math.max(0, -jolt) * 0.6;
      handL.position.lerp(wantL, D(rateAt * 1.6)); handR.position.lerp(wantR, D(rateAt * 1.6)); handL.rotation.set(-0.3, yaw, 0); handR.rotation.set(-0.3, yaw, 0);
      if (suitcase.visible) { suitcase.position.copy(handL.position); suitcase.rotation.set(0, yaw + Math.PI / 2 - 0.5, Math.sin(clock * 2.3) * 0.08); }
      solo.visible = !end || T < GONE; if (end && T > 5.6) solo.position.lerp(v.copy(handR.position), T > 6.4 || jump ? 1 : D(12)); else solo.position.set(M.RAIL.x, M.RAIL.y, M.RAIL.z);
      solo.rotation.set(Math.sin(clock * 0.8) * 0.06, 0, Math.sin(clock * 0.63) * 0.07 + (end ? 0 : 0.12));

      // ---- eyes: pupils follow the player (or the form), lids blink
      if (lady.visible) {
        lady.updateWorldMatrix(true, false); pivot.updateWorldMatrix(false, false);
        if (lookForm) v.copy(form.position).applyMatrix4(kiosk.matrixWorld); else v.copy(cam.position);
        v.applyMatrix4(m4.copy(pivot.matrixWorld).invert()); v.y -= M.EYE.y; v.z -= M.EYE.z; v.normalize(); const dx = clamp(v.x * 0.075, -0.05, 0.05), dy = clamp(v.y * 0.075, -0.052, 0.05);
        if ((blink -= dt) < 0) blink = 2.2 + R() * 3; const shut = blink < 0.14 ? 1 : close; lid = blink < 0.14 || jump ? shut : damp(lid, shut, 16, dt);
        for (let i = 0; i < 2; i++) {
          const s = i ? -1 : 1, E = M.EYE; q.setFromEuler(e.set(lerp(-1.25, 0.62, lid), 0, 0)); lids.setMatrixAt(i, m4.compose(v2.set(E.x * s, E.y, E.z), q, one.set(E.rx * 1.07, E.ry * 1.07, E.rz * 1.08)));
          const jig = joltV * 0.006, px = dx - 0.008 * s, py = clamp(dy + jig, -0.055, 0.055), pz = E.rz * Math.sqrt(Math.max(0.1, 1 - (px / E.rx) ** 2 - (py / E.ry) ** 2)); q.setFromEuler(e.set(Math.PI / 2 - py * 9, 0, -px * 9, 'YXZ')); e.order = 'XYZ';
          lids.setMatrixAt(2 + i, m4.compose(v2.set(E.x * s + px, E.y + py, E.z + pz - 0.004), q, one.set(0.045, 0.016, 0.048)));
        }
        lids.instanceMatrix.needsUpdate = true;
      }
      lids.visible = lady.visible;

      // ---- the cap: head → hands → cushion → player
      cap.visible = step < END || T < 1.1; cushion.visible = false;
      if (cap.visible) {
        pivot.updateWorldMatrix(true, false); m4.copy(root.matrixWorld).invert().multiply(pivot.matrixWorld); m4.decompose(v2, headQ, one); capPos.set(0, 1.405, 0.045).applyMatrix4(m4); q2.setFromEuler(e.set(0.1, 0, 0.05)); capQ.copy(headQ).multiply(q2); let cs = S * 1.03;
        if (handT > 15) {
          const off = seg(handT, 15, 16.2), go = seg(handT, 16.8, 21); v.copy(handL.position).add(handR.position).multiplyScalar(0.5).applyMatrix4(kiosk.matrix); v.y += 0.05;
          capPos.lerp(v, off); capPos.y += Math.sin(off * Math.PI) * 0.35; q2.identity(); capQ.slerp(q2, off);
          // a spot in front of the player, but never far from the booth
          cam.getWorldDirection(goal); goal.multiplyScalar(2.3).add(cam.position).sub(root.position); const gx = goal.x - 0, gz = goal.z - 3.5, gl = Math.hypot(gx, gz), g2 = gl > 7 ? 7 / gl : 1; goal.set(gx * g2, clamp(goal.y - 0.72, 0.9, 4), 3.5 + gz * g2);
          v.lerpVectors(capPos, goal, go); v.y += Math.sin(go * Math.PI) * 0.7 + Math.sin(clock * 1.6) * 0.03 * go; v.x += Math.sin(go * TAU) * 0.35;
          capPos.copy(v); q2.setFromEuler(e.set(0.12 * go, go * TAU + Math.sin(clock * 0.8) * 0.2 * go, 0)); capQ.multiply(q2); cs = lerp(cs, 0.92, go);
          if (step >= END) { const on = seg(T, 0, 0.9); v2.copy(cam.position).sub(root.position); v2.y += 0.5; capPos.lerp(v2, on); }
          const cu = seg(handT, 16.4, 17.4) * (step >= END ? 1 - seg(T, 0, 0.5) : 1); cushion.visible = cu > 0.01; cushion.position.set(v.x, v.y - 0.2, v.z); cushion.rotation.set(Math.sin(clock * 1.3) * 0.05, clock * 0.25, Math.sin(clock * 1.1) * 0.05); cushion.scale.setScalar(Math.max(0.01, cu * 0.8));
        }
        cap.position.copy(capPos); cap.quaternion.copy(capQ); cap.scale.setScalar(cs);
      }

      // ---- the next in line
      rookie.visible = end && T > LIFT - 2;
      if (rookie.visible) { const w = seg(T, LIFT - 2, LIFT + 3.5), hop = w < 1 ? Math.abs(Math.sin(T * 7)) * 0.12 * (1 - w * w * w) : Math.max(0, Math.sin(clock * 1.9 - 1)) ** 8 * 0.05; rookie.position.set(lerp(9.5, 2.75, w), spotY + hop, lerp(8, 2.3, w)); rookie.rotation.set(0, 0, 0, 'YXZ'); const up = Math.atan2(-rookie.position.x, 1.3 - rookie.position.z), you = Math.atan2(cam.position.x - root.position.x - rookie.position.x, cam.position.z - root.position.z - rookie.position.z), glance = seg(Math.sin(clock * 0.55), 0.55, 0.75) * (w >= 1 ? 1 : 0); let turn = you - up; turn -= TAU * Math.round(turn / TAU); rookie.rotation.y = lerp(-2.2, up, w) + turn * glance * 0.9; rookie.rotation.x = -0.17 * w * (1 - glance) + Math.sin(clock * 0.9) * 0.02; }

      // ---- confetti and paper planes
      if (step === END && T > LIFT - 1 && T < LIFT + 22 && !jump && (rain -= dt) < 0) { rain = 0.13; emit((R() - 0.5) * 13, 9.5 + R() * 3, 1 + (R() - 0.3) * 9, (R() - 0.5) * 0.5, -0.4, (R() - 0.5) * 0.5, 0.9 + R() * 0.7, 14); }
      alive = 0;
      for (let i = 0; i < N; i++) {
        const A = age[i]! + dt, L = life[i]!; if (age[i]! >= 99 || A > L) { age[i] = 99; m4.makeScale(0, 0, 0); paper.setMatrixAt(i, m4); continue; }
        age[i] = A; alive++; const j = i * 3, ink = size[i]! < 0, drag = ink ? 0.4 : 1.7, s = Math.abs(size[i]!), damping = Math.exp(-drag * dt);
        vel[j] = vel[j]! * damping; vel[j + 2] = vel[j + 2]! * damping; vel[j + 1] = ink ? vel[j + 1]! - 7 * dt : vel[j + 1]! * damping - 1.5 * dt; let y = pos[j + 1]! + vel[j + 1]! * dt; const floor = spotY + 0.03, lying = y <= floor; if (lying) y = floor;
        if (!lying) { pos[j] = pos[j]! + (vel[j]! + Math.sin(A * spin[i * 2]! * 0.6) * 0.35) * dt; pos[j + 2] = pos[j + 2]! + vel[j + 2]! * dt; } pos[j + 1] = y;
        e.set(lying ? 0 : A * spin[i * 2]!, spin[i * 2 + 1]!, lying ? 0 : A * spin[i * 2]! * 0.7); const z = s * (1 - seg(A, L - 0.8, L)); one.set(ink ? z * 0.8 : z, ink ? z * 12 : 1, z); paper.setMatrixAt(i, m4.compose(v.set(pos[j]!, y, pos[j + 2]!), q.setFromEuler(e), one));
        if (ink) paper.setColorAt(i, inkBlob);
      }
      paper.visible = alive > 0; if (alive) { paper.instanceMatrix.needsUpdate = true; if (paper.instanceColor && hand) paper.instanceColor.needsUpdate = true; }
      const air = end ? seg(T, LIFT - 1, LIFT + 1) * (1 - seg(T, GONE + 14, GONE + 18)) : 0; fleet.visible = air > 0.01;
      if (fleet.visible) { for (let i = 0; i < PL; i++) { const w = 0.42 + (i % 3) * 0.09, a0 = clock * w + i * 2.1, r = 4.2 + (i % 4) * 1.15, x = Math.sin(a0) * r, z = Math.cos(a0) * r * 0.9 + 1, y = 5.6 + (i % 3) * 1.1 + Math.sin(a0 * 2.3 + i) * 0.8; const dy2 = Math.cos(a0 * 2.3 + i) * 0.8 * 2.3 / r; q.setFromEuler(e.set(-Math.atan(dy2), a0 + Math.PI / 2, -0.45, 'YXZ')); e.order = 'XYZ'; fleet.setMatrixAt(i, m4.compose(v.set(x, y, z), q, one.setScalar(1.5 * air))); } fleet.instanceMatrix.needsUpdate = true; }

      // ---- her lines
      if (landed) {
        const loop = LOOP[step]!, now = loop ? t % loop : t, before = loop && lastT >= 0 ? lastT % loop : lastT;
        for (const [when, line, hold] of SCRIPT[step]!) if (now >= when && (before < when || before > now) && now - when < 1) { const key = `finale.${ORDER[step]}.${line}`; if (text(key) !== key && rate < 2) card.say(key, hold); }
        lastT = t;
      }
      if (fresh && step > HAND) card.hide();
      if (card.active) {
        if (at.x < -1.2) tip.set(at.x - 1.0, at.y + 2.15, at.z + 1.5); else tip.set(2.55, 5.0, 2.65);
        tip.applyMatrix4(kiosk.matrixWorld); const d = tip.distanceTo(cam.position); card.update(dt, cam, tip.x, tip.y, tip.z, clamp(0.5 + d * 0.27, 1.5, 3.6));
      }
    },
    dispose() {
      ctx.scene.remove(root); ctx.scene.remove(card.mesh); card.dispose(); signs.dispose(); gloss.dispose(); cone.material.dispose(); (cable.material as THREE.Material).dispose(); p.dispose(); paper.dispose(); fleet.dispose(); lids.dispose(); for (const g of own) g.dispose();
    },
  };
}
