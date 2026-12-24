/**
 * Test page for hands, carried stack, view model and avatars.
 * URL: ?view=fp|avatars|hands & play=<action> & t=<seconds, freezes> & n=<items> & mode= & ring=0..1 & aim=0..1
 *      & fov= & walk=1 & calm=1 & dist=<camera distance> & ui=0 & wall=1
 */
import * as THREE from 'three';
import { PAL, PLAYER_COLORS, mat, type RenderCtx } from '@/shared/render';
import type { EmoteId, Item, PlayerState, Presence, Sim, SimEvents, NetSession, WorldView, PlayerView } from '@/shared/types';
import { createViewModel } from '@/player/kit/viewModel';
import { createHand } from '@/player/kit/hands';
import { createCarryStack } from '@/player/kit/stack';
import { createAvatars } from '@/net/avatars';
import type { HandAction, HandPose, ViewModelInput } from '@/player/kit/types';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number): number => (q.has(k) ? Number(q.get(k)) : d);
const view = q.get('view') ?? 'fp', freeze = q.has('t') ? num('t', 0) : null;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(PAL.skyHorizon); scene.fog = new THREE.Fog(PAL.fog, 30, 110);
const camera = new THREE.PerspectiveCamera(num('fov', 75), 1, 0.05, 300); scene.add(camera);
const sunDir = new THREE.Vector3(0.55, 0.62, 0.56).normalize();
const sun = new THREE.DirectionalLight(PAL.sun, 3); sun.position.copy(sunDir).multiplyScalar(40); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0004;
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 90 });
scene.add(sun, new THREE.HemisphereLight(PAL.skyTop, PAL.concreteDark, 1.7));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), mat(PAL.paving)); ground.receiveShadow = true; scene.add(ground);
const box = (w: number, h: number, d: number, x: number, z: number, c: number): void => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true; scene.add(m); };
box(5, 3, 2, -6, -9, PAL.concrete); box(2, 1.2, 2, 4, -6, PAL.officeBlue); box(30, 9, 3, 0, -24, PAL.concreteDark);
if (q.has('wall')) box(3, 2.4, 1, 0, -0.85, PAL.sage);
const ctx: RenderCtx = { scene, camera, renderer, quality: 'medium', sunDir };

let nextId = 1;
const KINDS = ['paper', 'form', 'stamped'] as const;
const item = (i: number): Item => ({
  id: nextId++, kind: KINDS[Math.floor(i / 4) % 3]!, value: 1, golden: i % 11 === 9,
  refinements: i % 7 === 3 ? ['laminated'] : i % 7 === 5 ? ['bound'] : i % 13 === 8 ? ['laminated', 'bound', 'sealed'] : [],
});
const items = (n: number): Item[] => Array.from({ length: n }, (_, i) => item(i));

const ACTIONS: HandAction[] = ['grab', 'put', 'throw', 'shove', 'stampOk', 'stampPerfect', 'stampMiss', 'build', 'demolish', 'link', 'press', 'wave', 'cheer', 'point', 'facepalm', 'dance'];
const updates: ((dt: number, t: number) => void)[] = [];
let trigger: (a: HandAction) => void = () => {};
const input: ViewModelInput = {
  items: items(num('n', 0)), vx: 0, vz: 0, vy: 0, grounded: true, yawRate: 0, pitchRate: 0, stepPhase: 0, stepAmp: 0,
  mode: (q.get('mode') as PlayerView['mode']) ?? 'walk', ring: q.has('ring') ? { t: num('ring', 0), window: 0.12 } : null,
  aim: q.has('aim') ? num('aim', 0) : null, reducedMotion: q.has('calm'),
};

if (view === 'fp') {
  camera.position.set(0, 1.55, 0.2);
  const vm = createViewModel({ skin: PAL.skin[num('skin', 0)], cuff: PLAYER_COLORS[num('color', 0)] });
  camera.add(vm.group);
  trigger = (a) => {
    if (a.startsWith('stamp')) input.ring = null;
    if (a === 'throw') { input.aim = null; (input.items as Item[]).pop(); }
    if (a === 'grab') (input.items as Item[]).push(item(nextId), item(nextId));
    if (a === 'put') (input.items as Item[]).splice(-3);
    vm.play(a);
  };
  updates.push((dt, t) => {
    if (q.has('walk')) { input.stepAmp = 1; input.stepPhase = (t * 9) % 6.283; input.vz = -5; }
    vm.update(dt, input);
  });
} else if (view === 'hands') {
  camera.position.set(0, 0.75, 1.15); camera.lookAt(0, 0.12, 0);
  (['open', 'relaxed', 'grip', 'fist', 'point', 'flat', 'thumb'] as HandPose[]).forEach((p, i) => {
    for (const s of ['right', 'left'] as const) {
      const h = createHand(s, { skin: PAL.skin[i % 5], cuff: PLAYER_COLORS[i] });
      h.group.position.set((i - 3) * 0.26, s === 'right' ? 0.12 : 0.42, s === 'right' ? 0.3 : -0.05);
      if (s === 'left') h.group.rotation.set(1.3, 0, 0);
      h.setPose(p); scene.add(h.group); updates.push((dt) => h.update(dt));
    }
  });
  [1, 10, 60].forEach((n, i) => { const s = createCarryStack({ maxHeight: 0.8 }); s.setItems(items(n)); s.group.position.set((i - 1) * 0.45, 0, -0.45); scene.add(s.group); updates.push((dt) => s.update(dt, num('ax', 0), 0)); });
} else {
  const dist = num('dist', 6);
  camera.position.set(0, 1.9, dist); camera.lookAt(0, 0.9, 0);
  const players = new Map<string, PlayerState>(), presence = new Map<string, Presence>();
  const names = ['Kim', 'Dr. Paragraph', 'Ada', 'Counter 7', 'Maximilian the Third', '<b>Bo</b>', 'Zoé'];
  const handlers = new Map<string, Set<(e: never) => void>>();
  const emit = <E extends keyof SimEvents>(k: E, e: SimEvents[E]): void => handlers.get(k)?.forEach((f) => f(e as never));
  const count = [0, 1, 10, 60, 0, 25, 5];
  const modes: PlayerView['mode'][] = ['walk', 'walk', 'walk', 'walk', 'build', 'demolish', 'link'];
  names.forEach((name, i) => {
    const id = `p-${i}`;
    players.set(id, { id, name, color: i + 1, online: true, carry: q.has('n') ? items(num('n', 0)) : items(count[i]!) });
    presence.set(id, { x: (i - 3) * 1.45, y: 0, z: i % 2 ? -0.6 : 0.3, yaw: Math.PI + num('yaw', 0) - (i - 3) * 0.1, pitch: 0, moving: false, airborne: false, mode: (q.get('mode') as PlayerView['mode']) ?? modes[i]!, emote: null });
  });
  const sim = { state: { players }, me: 'local', on: (k: string, f: (e: never) => void) => { let s = handlers.get(k); if (!s) handlers.set(k, (s = new Set())); s.add(f); return () => s.delete(f); } } as unknown as Sim;
  const world = { groundHeight: () => 0 } as unknown as WorldView;
  const net = { sim, presence, status: 'joined' } as unknown as NetSession;
  const av = createAvatars(ctx, net, world);
  let next = 0;
  updates.push((dt, t) => {
    if (t >= next) {
      next = t + 1 / 15;
      for (const [id, p] of presence) {
        const i = Number(id.slice(2));
        if (q.has('walk')) { const a = t * 0.9 + i * 0.9, r = num('r', 3); presence.set(id, { ...p, x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: Math.PI - a, moving: true }); }
        else if (q.has('jump')) { const h = (t * 1.1 + i * 0.13) % 1; presence.set(id, { ...p, y: 4 * h * (1 - h) * 0.9, airborne: h > 0.05 && h < 0.95 }); }
      }
    }
    av.update(dt, 0);
  });
  trigger = (a) => {
    for (const [id, p] of presence) {
      if (a.startsWith('stamp')) emit('stamped', { uid: 1, player: id, grade: a === 'stampOk' ? 'ok' : a === 'stampMiss' ? 'miss' : 'perfect' });
      else if (a === 'build') emit('built', { uid: 1, player: id });
      else if (a === 'grab' || a === 'put' || a === 'throw') emit('carry', { player: id, reason: a === 'grab' ? 'take' : a });
      else { presence.set(id, { ...p, emote: a as EmoteId }); setTimeout(() => presence.set(id, { ...presence.get(id)!, emote: null }), 1800); }
    }
  };
  /** Leak and cost check: rebuilds everything a few times and reports leftovers. */
  const stress = (): Record<string, unknown> => {
    const mem = (): string => `${renderer.info.memory.geometries}g ${renderer.info.memory.textures}t`;
    const run = (v: typeof av, n: number): number => { const t0 = performance.now(); for (let i = 0; i < n; i++) v.update(1 / 60, 0); return (performance.now() - t0) / n; };
    run(av, 60); render(); const before = mem(), nodes = scene.children.length, out: string[] = [];
    for (let k = 0; k < 4; k++) { const b = createAvatars(ctx, net, world); run(b, 40); render(); b.dispose(); render(); out.push(mem()); }
    const ms = run(av, 600);
    const kim = players.get('p-0')!; kim.online = false; run(av, 90); const gone = !scene.getObjectByName('avatar-p-0');
    kim.online = true; kim.color = 5; run(av, 90); const back = !!scene.getObjectByName('avatar-p-0');
    return { before, out, nodes, nodesAfter: scene.children.length, msPerFrame: ms.toFixed(3), gone, back, pick: av.pick({ x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, 20) };
  };
  Object.assign(window, { av, players, presence, stress });
}

const bar = document.getElementById('bar')!;
if (q.get('ui') === '0') bar.remove();
const button = (label: string, f: () => void): void => { const b = document.createElement('button'); b.textContent = label; b.onclick = f; bar.appendChild(b); };
for (const a of ACTIONS) button(a, () => trigger(a));
for (const m of ['walk', 'build', 'demolish', 'link'] as const) button(`mode ${m}`, () => { input.mode = m; });
button('ring', () => { input.ring = input.ring ? null : { t: 0.8, window: 0.1 }; });
button('aim', () => { input.aim = input.aim === null ? 1 : null; });
for (const n of [0, 1, 10, 60]) button(`${n} items`, () => { input.items = items(n); });

const resize = (): void => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
let time = 0;
const step = (dt: number): void => { time += dt; for (const u of updates) u(dt, time); };
const render = (): void => renderer.render(scene, camera);
/** Deterministic stepping for screenshots: settle, play, advance t seconds, draw. */
const shot = (play: string | null, t: number, settle = 1.2): void => {
  for (let i = 0; i < settle * 60; i++) step(1 / 60);
  if (play) trigger(play as HandAction);
  for (let s = 0; s < t - 1e-6; s += 1 / 120) step(1 / 120);
  render();
};
Object.assign(window, { shot, step, render, input, trigger, info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), camera, setItems: (n: number) => { input.items = items(n); } });
if (freeze !== null) shot(q.get('play'), freeze);
else {
  if (q.has('play')) setTimeout(() => trigger(q.get('play') as HandAction), 600);
  let last = performance.now();
  renderer.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt); render(); });
}
document.body.dataset.ready = '1';
