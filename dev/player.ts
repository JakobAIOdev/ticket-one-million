/**
 * Test yard for the controller: real sim, plus the real world, machines and crowd when they exist, otherwise simple stand-ins.
 * URL: ?host=ws://localhost:8791&name=Ada&color=1 opens a co-op room, ?join=A38-KLM&url=ws://localhost:8791 joins one.
 * ?plain uses the stand-ins for world, machines and crowd. ?m=belt starts in build mode. window.__dev exposes everything.
 */
import * as THREE from 'three';
import { createPlayer } from '@/player';
import { createNet } from '@/net';
import { createAvatars } from '@/net/avatars';
import { heightOf } from '@/player/solids';
import { MACHINES } from '@/content/machines';
import { centerOf, footprint } from '@/shared/grid';
import { FEEDER } from '@/shared/queuePath';
import { mat, PAL, PLAYER_COLORS, type RenderCtx } from '@/shared/render';
import { CELL, type AudioApi, type CrowdView, type MachineId, type MachinesView, type Settings, type Sim, type WorldView } from '@/shared/types';

const q = new URLSearchParams(location.search), plain = q.has('plain');
const mods = import.meta.glob(['/src/sim/index.ts', '/src/world/index.ts', '/src/machines/index.ts', '/src/crowd/index.ts']);
const load = async <T>(name: string, key: string): Promise<T | null> => {
  const f = mods[`/src/${name}/index.ts`]; if (!f || (plain && name !== 'sim')) return null;
  try { return ((await f()) as Record<string, T>)[key] ?? null; } catch (e) { console.warn(`${name} not usable yet`, e); return null; }
};
const canvas = document.querySelector('canvas')!, hud = document.getElementById('hud')!, ringEl = document.getElementById('ring')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, 0.05, 900);
const ctx: RenderCtx = { scene, camera, renderer, quality: 'medium', sunDir: new THREE.Vector3(0.5, 0.7, 0.4).normalize() };

function flatWorld(): WorldView {
  scene.background = new THREE.Color(PAL.skyHorizon);
  const sun = new THREE.DirectionalLight(PAL.sun, 2.6); sun.position.set(20, 40, 30); scene.add(sun, new THREE.HemisphereLight(PAL.skyTop, PAL.paving, 1.3));
  const g = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), mat(PAL.paving)); scene.add(g, new THREE.GridHelper(240, 120, PAL.concreteDark, PAL.pavingAlt).translateY(0.01));
  return { groundHeight: () => 0, collide: (x, z) => ({ x, z }), update() {}, dispose() {} };
}
function boxMachines(sim: Sim): MachinesView {
  const group = new THREE.Group(); scene.add(group); const boxes = new Map<number, THREE.Mesh>(); let ghost: THREE.Mesh | null = null, hl: number | null = null;
  const ray = new THREE.Raycaster(), geo = new THREE.BoxGeometry(1, 1, 1);
  const shape = (m: THREE.Mesh, id: MachineId, x: number, y: number, dir: 0 | 1 | 2 | 3) => {
    const f = footprint(MACHINES[id], dir), c = centerOf(MACHINES[id], x, y, dir), h = Math.max(0.05, heightOf(id)); m.scale.set(f.w * CELL - 0.2, h, f.h * CELL - 0.2); m.position.set(c.x, h / 2, c.z);
  };
  return {
    pick(o, d, max) { ray.set(o as THREE.Vector3, d as THREE.Vector3); ray.far = max; group.updateMatrixWorld(); const h = ray.intersectObjects(group.children)[0]; return h ? { uid: h.object.userData.uid as number, distance: h.distance } : null; },
    setHighlight(u) { hl = u; },
    setGhost(g) { if (ghost) scene.remove(ghost); ghost = null; if (g) { ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: g.valid ? PAL.leaf : PAL.stampRed, transparent: true, opacity: 0.5 })); shape(ghost, g.def, g.x, g.y, g.dir); scene.add(ghost); } },
    icon: () => '',
    update() {
      for (const m of sim.state.machines.values()) { let b = boxes.get(m.uid); if (!b) { b = new THREE.Mesh(geo); b.userData.uid = m.uid; boxes.set(m.uid, b); group.add(b); } b.material = mat(m.uid === hl ? PAL.gold : MACHINES[m.def].category === 'transport' ? PAL.metal : PAL.terracotta); shape(b, m.def, m.x, m.y, m.dir); }
      for (const [u, b] of boxes) if (!sim.state.machines.has(u)) { group.remove(b); boxes.delete(u); }
    },
    dispose() {},
  };
}
function capsuleCrowd(): CrowdView {
  const ps: THREE.Mesh[] = []; const geo = new THREE.CapsuleGeometry(0.35, 0.9, 6, 14);
  for (let i = 0; i < 24; i++) { const p = new THREE.Mesh(geo, mat(PAL.cloth[i % PAL.cloth.length]!)); p.position.set(FEEDER[0]!.x - i * 1.15, 0.8, FEEDER[0]!.z); scene.add(p); ps.push(p); }
  const ray = new THREE.Raycaster();
  return {
    pickPerson(o, d, max) { ray.set(o as THREE.Vector3, d as THREE.Vector3); ray.far = max; const h = ray.intersectObjects(ps)[0]; return h ? { x: h.object.position.x, y: 0, z: h.object.position.z, distance: h.distance, id: ps.indexOf(h.object as THREE.Mesh) } : null; },
    hitPerson(id, _d, style) { ps[id]!.position.y = style === 'served' ? 2 : 1.3; },
    update(dt) { for (const p of ps) p.position.y = Math.max(0.8, p.position.y - dt * 3); }, dispose() {},
  };
}
const createSim = await load<(seed?: number) => Sim>('sim', 'createSim');
if (!createSim) { hud.textContent = 'src/sim is not there yet'; throw new Error('no sim'); }
const net = createNet(createSim(1)), sim = net.sim;
const world = (await load<(c: RenderCtx, s: Sim) => WorldView>('world', 'createWorld'))?.(ctx, sim) ?? flatWorld();
const machines = (await load<(c: RenderCtx, s: Sim) => MachinesView>('machines', 'createMachines'))?.(ctx, sim) ?? boxMachines(sim);
const crowd = (await load<(c: RenderCtx, s: Sim, w: WorldView) => CrowdView>('crowd', 'createCrowd'))?.(ctx, sim, world) ?? capsuleCrowd();
const avatars = createAvatars(ctx, net, world);
const sounds: string[] = [];
const audio: AudioApi = { unlock() {}, setSettings() {}, update() {}, play(id) { sounds.push(id); if (sounds.length > 200) sounds.shift(); } };
const player = createPlayer(ctx, sim, world, machines, crowd, avatars, audio, canvas);
const settings: Settings = { lang: 'en', quality: 'medium', master: 1, music: 1, sfx: 1, sensitivity: 1, fov: Number(q.get('fov') ?? 75), invertY: false, reducedMotion: q.has('calm') };
player.setSettings(settings);
const size = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const start = q.get('m') as MachineId | null; if (start && MACHINES[start]) player.startBuild(start);
const who = q.get('name') ?? 'Clerk', color = PLAYER_COLORS[Number(q.get('color') ?? 0)] ?? PLAYER_COLORS[0];
if (q.get('host')) await net.host(q.get('host')!, who, color); else if (q.get('join')) await net.join(q.get('url')!, q.get('join')!, who, color);
let last = performance.now(), sendIn = 0;
const frame = (now: number) => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const a = net.advance(dt); world.update(dt, a); player.update(dt, a); avatars.update(dt, a);
  sendIn -= dt; if (sendIn <= 0) { sendIn = 1 / 15; net.sendPresence(player.presence()); } machines.update(dt, a); crowd.update(dt, a); renderer.render(scene, camera);
  const p = player.position, r = player.stampRing;
  ringEl.style.display = r ? 'block' : 'none';
  if (r) ringEl.style.background = `conic-gradient(#d9a63a ${r.t * 360}deg,#fbf5e4aa 0 ${(1 - r.window) * 360}deg,#7fae3e 0)`;
  hud.textContent = `${p.x.toFixed(1)} ${p.y.toFixed(2)} ${p.z.toFixed(1)}  mode ${player.mode}  locked ${player.locked}\ntarget ${JSON.stringify(player.target)}\naction ${player.action}  carry ${sim.state.players.get(sim.me)!.carry.map((i) => i.kind[0]).join('')}\nmoney ${Math.floor(sim.state.money)}  left ${sim.state.remaining}\n${net.status} ${net.room ?? ''} ${Math.round(net.pingMs)} ms, ${net.presence.size} others`;
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
Object.assign(window, { __dev: { net, sim, player, world, machines, crowd, camera, sounds, renderer } });
