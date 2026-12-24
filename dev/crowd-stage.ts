/**
 * Dev page for the finale and the speech bubbles, without the crowd.
 * URL: dev/crowd-stage.html?finale=stamp27B&bubbles=1&q=medium&parts=ground,office&texts=1
 * finale=<phase> starts mid-phase (snapped); dev.phase('handOver') plays the change like the sim does. window.dev as in world.ts.
 */
import * as THREE from 'three';
import { type FinalePhase, type GameState, type Quality, type Sim, type SimEvents } from '@/shared/types';
import { PAL, type RenderCtx } from '@/shared/render';
import { register, setLang } from '@/shared/i18n';
import { createPerson, randomLook } from '@/crowd/person';
import { createWorld, createComposer } from '@/world/index';
import { createFinale } from '@/crowd/finale';
import { createBubbles } from '@/crowd/bubbles';

setLang('en');
const P = new URLSearchParams(location.search);
if (P.get('texts') !== '0') for (const [path, load] of Object.entries(import.meta.glob('../src/content/i18n/en/{barks,story}.ts'))) { const m = (await load()) as Record<string, Record<string, string>>; register('en', path.includes('barks') ? m.barks! : m.finale!); }
const state = { time: 0, remaining: Number(P.get('r') ?? 0), chapter: 6, machines: new Map(), interns: [], finale: P.get('finale') ?? 'none', shift: 0 } as unknown as GameState;
const subs = new Map<string, Set<(e: never) => void>>();
const emit = <K extends keyof SimEvents>(k: K, e: SimEvents[K]) => { subs.get(k)?.forEach((f) => f(e as never)); };
const sim = { state, me: 'local', on: (k: string, f: (e: never) => void) => { let s = subs.get(k); if (!s) subs.set(k, (s = new Set())); s.add(f); return () => { s!.delete(f); }; }, dispatch: () => ({ ok: true }), tick: () => {} } as unknown as Sim;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game') as HTMLCanvasElement, antialias: false, preserveDrawingBuffer: true });
const ctx: RenderCtx = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(70, 1, 0.1, 2000), renderer, quality: (P.get('q') ?? 'medium') as Quality, sunDir: new THREE.Vector3(-0.62, 0.52, 0.58).normalize() };
ctx.camera.position.set(0, 1.65, 12); ctx.camera.lookAt(0, 4.4, 6);
const parts = P.get('parts')?.split(',') ?? [], composer = createComposer(ctx), world = createWorld(ctx, sim, { parts });
if (!parts.includes('ground')) { const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: PAL.paving, roughness: 0.95 })); g.receiveShadow = true; ctx.scene.add(g); }
const views: { update(dt: number): void }[] = [{ update: (dt) => world.update(dt, 1) }, createFinale(ctx, sim, world)];
if (P.get('bubbles')) {
  const ppl = Array.from({ length: 24 }, (_, i) => { const p = createPerson(randomLook(i + 1)); p.group.position.set((i % 6) * 1.7 - 4.2 + (i % 3) * 0.3, 0, 7 - Math.floor(i / 6) * 1.8); ctx.scene.add(p.group); return p; });
  views.push(createBubbles(ctx, {
    nearby(x, z, r, n, out) { let k = 0; ppl.forEach((p, id) => { const q = p.group.position; if (k < n && Math.hypot(q.x - x, q.z - z) < r) Object.assign(out[k++]!, { id, x: q.x, y: q.y, z: q.z }); }); return k; },
    head(id, out) { const p = ppl[id]; if (!p) return false; out.x = p.group.position.x; out.y = 1.62 * p.look.height; out.z = p.group.position.z; return true; },
  }));
}
const fit = () => { ctx.camera.aspect = innerWidth / innerHeight; ctx.camera.updateProjectionMatrix(); composer.setSize(innerWidth, innerHeight); }; fit(); addEventListener('resize', fit);
let cpu = 0;
const tick = (dt: number) => { state.time += dt; const t = performance.now(); for (const v of views) v.update(dt); cpu = performance.now() - t; };
const dev = {
  THREE, ctx, sim, state, world, emit, views,
  cam(x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 70) { const c = ctx.camera; c.position.set(x, y, z); c.lookAt(tx, ty, tz); c.fov = fov; c.updateProjectionMatrix(); },
  step(s = 0.1, dt = 1 / 30) { const n = Math.max(1, Math.round(s / dt)); for (let i = 0; i < n; i++) tick(dt); composer.render(dt); },
  phase(p: FinalePhase) { state.finale = p; emit('finale', { phase: p }); },
  info() { const i = renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, updateMs: +cpu.toFixed(2) }; },
};
(window as unknown as { dev: typeof dev }).dev = dev;
dev.step(0.1);
if (P.get('live')) { let last = performance.now(); const loop = (n: number) => { tick(Math.min(0.1, (n - last) / 1000)); composer.render(0); last = n; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
