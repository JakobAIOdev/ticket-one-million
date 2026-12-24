/**
 * Dev page for world + crowd. URL: dev/world.html?r=1000000&q=medium&ch=1&parts=ground,scenery,office&crowd=1
 * window.dev: { cam(x,y,z, tx,ty,tz, fov?), step(seconds), set(patch), emit(type, payload), info(), people() }
 * Without &live=1 nothing animates by itself: step() advances deterministically, then renders. That makes screenshots cheap.
 */
import * as THREE from 'three';
import { CHAPTER_END } from '@/shared/queuePath';
import { SPAWN, TOTAL_PEOPLE, type GameState, type Quality, type Sim, type SimEvents } from '@/shared/types';
import type { RenderCtx } from '@/shared/render';
import { setLang } from '@/shared/i18n';

setLang('en');
const P = new URLSearchParams(location.search), remaining = Number(P.get('r') ?? TOTAL_PEOPLE);
const chapterOf = (r: number) => { const i = CHAPTER_END.findIndex((e) => r > e); return i < 0 ? 6 : i + 1; };
const state = { version: 1, time: 0, remaining, money: 0, permits: 0, chapter: Number(P.get('ch') ?? chapterOf(remaining)), machines: new Map(), interns: [], upgrades: {}, ownedPermits: [], achievements: [],
  players: new Map([['local', { id: 'local', name: 'Player', color: 0, online: true, carry: [] }]]), mood: 60, rates: { peoplePerSec: 0, moneyPerSec: 0, powerSupply: 0, powerDemand: 0, flowSupply: 0, flowDemand: 0 },
  player: { carryMax: 4, walkSpeed: 5, jump: 1, reach: 3, throwPower: 1, stampSpeed: 1, perfectWindow: 0.1 }, rng: 1, nextId: 1, event: null, objective: null, finale: P.get('finale') ?? 'none', shift: 0,
  stats: { served: 0, earned: 0, stamped: 0, perfect: 0, thrown: 0, built: 0, shoved: 0 } } as unknown as GameState;
const subs = new Map<string, Set<(e: never) => void>>();
const emit = <K extends keyof SimEvents>(k: K, e: SimEvents[K]) => { subs.get(k)?.forEach((f) => f(e as never)); };
const fakeSim = { state, me: 'local', on: (k: string, f: (e: never) => void) => { let s = subs.get(k); if (!s) subs.set(k, (s = new Set())); s.add(f); return () => { s!.delete(f); }; }, dispatch: () => ({ ok: true }), tick: () => {} } as unknown as Sim;
let sim: Sim = fakeSim;
if (P.get('sim') === 'real') { sim = (await import('@/sim')).createSim(7); await import('@/content/i18n'); } // real rules: use dev.sim.dispatch(), dev.tick(seconds)

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
const ctx: RenderCtx = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(70, 1, 0.1, 2000), renderer, quality: (P.get('q') ?? 'medium') as Quality, sunDir: new THREE.Vector3(-0.62, 0.52, 0.58).normalize() };
ctx.camera.position.set(SPAWN.x, 1.65, SPAWN.z); ctx.camera.lookAt(0, 22, -90);

const { createWorld, createComposer } = await import('@/world/index');
const composer = createComposer(ctx), world = createWorld(ctx, sim, { parts: P.get('parts')?.split(',') });
const views: { update(dt: number, a: number): void }[] = [world];
const crowdModule = import.meta.glob('../src/crowd/index.ts')['../src/crowd/index.ts'] as undefined | (() => Promise<{ createCrowd(c: RenderCtx, s: Sim, w: typeof world): import('@/shared/types').CrowdView }>);
let crowd: import('@/shared/types').CrowdView | null = null;
if (P.get('crowd') !== '0' && crowdModule) { crowd = (await crowdModule()).createCrowd(ctx, sim, world); views.push(crowd); }
if (P.get('people')) { const { createPerson, randomLook } = await import('@/crowd/person'); const n = Number(P.get('people')); for (let i = 0; i < n; i++) { const p = createPerson(randomLook(i + 1), { detail: (P.get('lod') ?? 'high') as 'high' }); p.group.position.set((i % 8) * 1.1 - 3.85, 0, 24 - Math.floor(i / 8) * 1.5); ctx.scene.add(p.group); } }
const fit = () => { ctx.camera.aspect = innerWidth / innerHeight; ctx.camera.updateProjectionMatrix(); composer.setSize(innerWidth, innerHeight); }; fit(); addEventListener('resize', fit);
let cpu = 0;
const frame = (dt: number) => { state.time += dt; const t = performance.now(); for (const v of views) v.update(dt, 1); cpu = performance.now() - t; composer.render(dt); };
const dev = {
  THREE, ctx, sim, state, world, crowd, emit,
  cam(x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 70) { ctx.camera.position.set(x, y, z); ctx.camera.lookAt(tx, ty, tz); ctx.camera.fov = fov; ctx.camera.updateProjectionMatrix(); },
  step(s = 0.1, dt = 1 / 30) { const n = Math.max(1, Math.round(s / dt)); for (let i = 0; i < n - 1; i++) { state.time += dt; for (const v of views) v.update(dt, 1); } frame(dt); },
  set(patch: Partial<GameState>) { const c = state.chapter; Object.assign(state, patch); if (patch.remaining !== undefined && patch.chapter === undefined) state.chapter = chapterOf(patch.remaining); if (state.chapter > c) for (let i = c + 1; i <= state.chapter; i++) emit('chapter', { chapter: i }); if (patch.finale) emit('finale', { phase: patch.finale }); },
  tick(s: number) { for (let i = 0; i < s * 20; i++) sim.tick(0.05); },
  info() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, updateMs: +cpu.toFixed(2) }; },
  /** Average GPU+CPU frame time over n frames (forces completion with readPixels). */
  bench(n = 30) { const gl = renderer.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { frame(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(2); },
};
(window as unknown as { dev: typeof dev }).dev = dev;
dev.step(0.2);
if (P.get('live')) { let last = performance.now(); const loop = (n: number) => { const dt = Math.min(0.1, (n - last) / 1000); last = n; frame(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  const keys = new Set<string>(); addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code)); let yaw = 0, pitch = 0; canvas.onclick = () => canvas.requestPointerLock();
  addEventListener('mousemove', (e) => { if (document.pointerLockElement) { yaw -= e.movementX * 0.002; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.002)); } });
  setInterval(() => { const c = ctx.camera; c.rotation.set(pitch, yaw, 0, 'YXZ'); const s = keys.has('ShiftLeft') ? 0.6 : 0.12, f = +keys.has('KeyW') - +keys.has('KeyS'), r = +keys.has('KeyD') - +keys.has('KeyA'); const n = world.collide(c.position.x + (-Math.sin(yaw) * f + Math.cos(yaw) * r) * s, c.position.z + (-Math.cos(yaw) * f - Math.sin(yaw) * r) * s, 0.35); c.position.set(n.x, world.groundHeight(n.x, n.z) + 1.65, n.z); }, 16); }
