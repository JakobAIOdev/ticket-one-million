import * as THREE from 'three';
import { MACHINES } from '../src/content/machines';
import { createMachines } from '../src/machines';
import { centerOf } from '../src/shared/grid';
import { PAL, type RenderCtx } from '../src/shared/render';
import { MACHINE_IDS, SIM_DT, type Dir, type MachineCategory, type MachineId, type Quality } from '../src/shared/types';
import { createLighting } from '../src/world/lighting';
import { configureRenderer, createComposer } from '../src/world/post';
import { createSim } from '../src/sim';
import { fakeSim } from './machines.fake';

const canvas = document.getElementById('c') as HTMLCanvasElement, q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const ctx: RenderCtx = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(42, 1, 0.1, 900), renderer, quality: (q.get('quality') as Quality) ?? 'medium', sunDir: new THREE.Vector3(-0.55, 0.62, 0.56).normalize() };
configureRenderer(renderer, ctx.quality); renderer.info.autoReset = false; ctx.scene.background = new THREE.Color(PAL.skyHorizon);
const light = createLighting(ctx), post = createComposer(ctx);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: PAL.paving, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
{ const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#cdbfa2'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(200, 200); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; ground.material.map = t; }
ctx.scene.add(ground);
const F = fakeSim(); let S = F.sim, view = createMachines(ctx, S), real: ReturnType<typeof createSim> | null = null;
/** Swaps the fake for the real simulation: rich player, everything unlocked. */
function useReal() {
  view.dispose(); const sim = (real = createSim(5)), s = sim.state as { money: number; chapter: number; remaining: number }; s.chapter = 5; s.remaining = 500_000; S = sim; view = createMachines(ctx, S);
  F.add = ((def: MachineId, x: number, y: number, dir: Dir = 0, level = 1) => { s.money = 1e15; const r = sim.dispatch({ type: 'build', def, x, y, dir }); if (!r.ok) { console.warn('build failed', def, x, y, r.reason); return { input: [], output: [], uid: 0 } as never; } for (let i = 1; i < level; i++) sim.dispatch({ type: 'levelUp', uid: r.uid! }); return sim.state.machines.get(r.uid!)!; }) as typeof F.add;
}

const target = new THREE.Vector3(); let az = 0.55, el = 0.5, dist = 14, slow = 1;
const look = () => { ctx.camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist); ctx.camera.lookAt(target); ctx.camera.updateMatrixWorld(); };
const levels = [1, 2, 3, 4, 5];
/** Two rows per category so that everything is in one picture. */
function gallery(cat?: string, level = 1) {
  F.clear(); F.setGallery(true); let x = 0, y = 0, row = 0; const ids = MACHINE_IDS.filter((i) => !cat || MACHINES[i].category === cat || i === cat), wrap = cat ? 18 : 30;
  for (const id of ids) { const d = MACHINES[id]; if (x + d.w > wrap) { x = 0; y += row + 2; row = 0; } const m = F.add(id, x - Math.floor(wrap / 2), y - 4, 0, level); if (id === 'storage') for (let i = 0; i < 30; i++) m.output.push(F.item('stamped')); if (id === 'tubeMail' || id === 'formCannon') m.link = m.uid; x += d.w + 1; row = Math.max(row, d.h); }
  const all = [...F.machines.values()], cs = all.map((m) => centerOf(MACHINES[m.def], m.x, m.y, m.dir)); const xs = cs.map((c) => c.x), zs = cs.map((c) => c.z);
  target.set((Math.min(...xs) + Math.max(...xs)) / 2, 0.8, (Math.min(...zs) + Math.max(...zs)) / 2); dist = Math.max(12, (Math.max(...xs) - Math.min(...xs)) * 0.95 + 9, (Math.max(...zs) - Math.min(...zs)) * 1.5 + 9); F.emit('loaded', {});
}
/** The same machine at several levels next to each other. */
function single(id: MachineId, ls: number[] = [1], dir: Dir = 0) {
  F.clear(); F.setGallery(true); const d = MACHINES[id], w = dir % 2 ? d.h : d.w;
  ls.forEach((l, i) => { const m = F.add(id, i * (w + 1), 0, dir, l); if (id === 'storage') for (let k = 0; k < 12 * l; k++) m.output.push(F.item('stamped')); if (id === 'tubeMail' || id === 'formCannon') m.link = m.uid; });
  const n = ls.length * (w + 1) - 1; target.set(n, d.h * 0.35 + 0.35, d.h); dist = Math.max(n * 2.1, d.h * 2, 3) * 0.95 + 2; F.emit('loaded', {});
}
function factory() {
  if (!real) F.clear(); F.setGallery(false); const A = F.add;
  for (let r = 0; r < 3; r++) {
    const x = r * 7 - 9; // one production line going north
    A('paperTree', x, 12, 0, r + 1); A('belt', x, 11, 0); A('belt', x, 10, 0); A('printer', x, 8, 0, r * 2 + 1); A('belt', x, 7, 1); A('belt', x + 1, 7, 0); A('stampBot', x + 1, 6, 0, r * 2 + 1); A('belt', x + 1, 5, 0);
    A('laminator', x + 1, 3, 0, r + 1); A('belt', x + 1, 2, 3); A('belt', x, 2, 0); A('counter', x, 0, 0, r * 2 + 1);
    A('wasteBin', x + 3, 12); A('belt', x + 3, 11, 3); A('belt', x + 2, 11, 3); A('belt', x + 1, 11, 3);
  }
  const a = A('tunnel', 9, 10, 1), b = A('tunnel', 13, 10, 1); if (real) real.dispatch({ type: 'link', uid: a.uid, to: b.uid }); else { a.link = b.uid; b.link = a.uid; } A('paperMill', 9, 12, 0); A('fastBelt', 10, 11, 3); A('fastBelt', 9, 11, 3); A('fastBelt', 8, 11, 0); A('fastBelt', 8, 10, 1); A('splitter', 14, 10, 1); A('belt', 14, 9, 0); A('storage', 14, 8, 0); A('belt', 14, 11, 1); A('belt', 15, 11, 0); A('merger', 15, 10, 0); A('belt', 15, 9, 1); A('storage', 16, 9, 1);
  const c = A('formCannon', -13, 8, 0, 3), l = A('pigeonLoft', -13, 0); if (real) real.dispatch({ type: 'link', uid: c.uid, to: l.uid }); else c.link = l.uid; A('belt', -13, 10, 0); A('belt', -13, 11, 0); A('stampDesk', -13, 12); for (let i = 0; i < 9; i++) c.input.push(F.item('stamped'));
  const t = A('tubeMail', 13, 4), u = A('tubeMail', 7, 0); if (real) real.dispatch({ type: 'link', uid: t.uid, to: u.uid }); else t.link = u.uid; A('belt', 13, 5, 0); A('belt', 13, 6, 0); A('stampDesk', 13, 7);
  A('hamsterWheel', 9, 7); A('windmill', 10, 2, 0, 3); A('plant', -10, 6); A('officeCat', 16, 3); A('coffeeMachine', -10, 3); A('internOffice', 16, 5); A('gong', -10, 10); A('foldingTable', -16, 5);
  if (!real) for (let i = 0; i < 4; i++) (F.state.interns as unknown[]).push({ uid: 9000 + i, home: 0, x: i * 4 - 6, z: 16, tx: 0, tz: 0, carrying: i % 2 ? [F.item('form'), F.item('form'), F.item('stamped')] : [] });
  target.set(2, 0.5, 13); dist = 34; az = 0.5; el = 0.52; if (!real) F.emit('loaded', {});
}
/** 600 machines, about 2500 goods on belts. */
function bench() {
  F.clear(); F.setGallery(false); let n = 0; const ids = MACHINE_IDS.filter((i) => MACHINES[i].category !== 'transport');
  for (let r = 0; r < 20; r++) for (let i = 0; i < 21; i++) { const m = F.add(i % 7 === 3 ? 'fastBelt' : 'belt', i - 34, r - 18 + (r >> 1), 1); for (let k = 0; k < 4; k++) m.belt.push({ item: F.item((['paper', 'form', 'stamped'] as const)[k % 3]!), t: k * 0.25, from: 3 }); n++; }
  for (let k = 0; n < 600; k++) { const c = k % 9, r = Math.floor(k / 9), id = ids[k % ids.length]!; F.add(id, -11 + c * 5, -22 + r * 4, 0, (k % 5) + 1); n++; }
  const st = [...F.machines.values()].filter((m) => m.def === 'belt').length; void st;
  for (let k = 0; k < 14; k++) { const m = F.add('storage', -34 + k * 2, 14); for (let i = 0; i < 44; i++) m.output.push(F.item('stamped')); }
  target.set(-10, 0, -4); dist = 85; el = 0.62; az = 0.4; F.emit('loaded', {});
}
let interns = 0, over = false, acc = 0, last = performance.now(), cpu = 0, frames = 0;
const stats = { calls: 0, tris: 0, cpuMs: 0, fps: 0 };
function step(dt: number) {
  acc += dt; while (acc >= SIM_DT) { acc -= SIM_DT; S.tick(SIM_DT); interns += SIM_DT; (F.state.interns as unknown as { x: number; z: number }[]).forEach((i, k) => { i.x = Math.cos(interns * 0.35 + k * 1.5) * 9 + 1; i.z = 15 + Math.sin(interns * 0.35 + k * 1.5) * 2.2; }); }
  const t0 = performance.now(); view.update(dt, acc / SIM_DT); cpu += performance.now() - t0; frames++;
}
function frame(now: number) {
  requestAnimationFrame(frame); if (over) return; const dt = Math.min(0.05, (now - last) / 1000) * slow; last = now; draw(dt);
}
function draw(dt: number) { look(); step(dt); light.update(dt); renderer.info.reset(); post.render(dt); stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; if (frames >= 30) { stats.cpuMs = cpu / frames; cpu = frames = 0; } }
const size = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); post.setSize(w, h); ctx.camera.aspect = w / h; ctx.camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();
let drag = false; canvas.onpointerdown = () => (drag = true); onpointerup = () => (drag = false); onpointermove = (e) => { if (drag) { az -= e.movementX * 0.006; el = Math.max(0.05, Math.min(1.5, el + e.movementY * 0.005)); } }; canvas.onwheel = (e) => { dist *= 1 + e.deltaY * 0.001; };

function icons() { const box = document.getElementById('icons')!; box.style.display = 'flex'; box.innerHTML = ''; for (const id of MACHINE_IDS) { const f = document.createElement('figure'), i = new Image(); i.src = view.icon(id); f.append(i, id); box.append(f); } }
const api = { useReal, sim: () => S, view: () => view, gallery, single, factory, bench, icons, F, ctx, stats, THREE, hideIcons: () => { document.getElementById('icons')!.style.display = 'none'; }, cam: (o: { az?: number; el?: number; dist?: number; x?: number; y?: number; z?: number }) => { az = o.az ?? az; el = o.el ?? el; dist = o.dist ?? dist; target.set(o.x ?? target.x, o.y ?? target.y, o.z ?? target.z); },
  /** Run deterministic frames without waiting for the display. */
  run: (sec: number) => { over = true; for (let t = 0; t < sec; t += 1 / 30) { look(); step(1 / 30); } draw(1 / 60); }, live: () => { over = false; } };
Object.assign(window, { dev: api });
const bar = document.getElementById('bar')!, btn = (t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; bar.append(b); }; let cur: string | undefined, lvl = 1;
btn('all', () => gallery((cur = undefined), lvl)); for (const c of ['paper', 'print', 'stamp', 'refine', 'transport', 'counter', 'flow', 'power', 'staff', 'fun'] as MachineCategory[]) btn(c, () => gallery((cur = c), lvl));
for (const l of levels) btn('L' + l, () => gallery(cur, (lvl = l))); btn('factory', factory); btn('bench', bench); btn('icons', icons);
if (q.get('bar') === '0') bar.style.display = 'none';
const v = q.get('view'); if (q.get('sim') === 'real') useReal(); if (v === 'factory') factory(); else if (v === 'bench') bench(); else gallery(); requestAnimationFrame(frame);
