/** /dev/audio.html: press and listen. The same page renders everything offline for dev/audio-check.mjs (window.audioCheck). */
import { createAudio } from '@/audio';
import { createEngine, type Engine } from '@/audio/engine';
import { SFX, type SoundId } from '@/audio/sfx';
import type { Settings } from '@/shared/types';
import { analyse, picture, spectrogram, type Report } from './audio-analyse';
import { fakeSim, type FakeSim } from './ui-fake';

const BASE: Settings = { lang: 'en', quality: 'medium', master: 0.8, music: 0.5, sfx: 0.8, sensitivity: 1, fov: 75, invertY: false, reducedMotion: false };
const SR = 48_000, EAR = { x: 2, y: 1.7, z: 22, yaw: 0 };

// ---------- Offline rendering ----------
export interface Case { name: string; seconds: number; chapter?: number; music?: boolean; ambience?: boolean; settings?: Partial<Settings>; rate?: number; play?: { id: SoundId; t: number; x?: number; z?: number }[]; yaw?: number; stall?: [number, number]; finale?: number; w?: number; h?: number; seed?: number; from?: number }
export interface Result { name: string; report: Report; png: string; maxVoices: number; left: number; ms: number; starts: number[] }
async function render(c: Case): Promise<Result> {
  const t0 = performance.now(), ctx = new OfflineAudioContext(2, Math.round(c.seconds * SR), SR), sim = fakeSim(c.chapter ?? 3); sim.state.event = null;
  const e = createEngine(ctx, sim, { ...BASE, ...c.settings }, c.seed ?? 11); e.music.enabled = c.music ?? false; e.ambience.enabled = c.ambience ?? false;
  const ear = { ...EAR, yaw: c.yaw ?? 0 }, counter = [...sim.state.machines.values()].filter((m) => ['foldingTable', 'counter', 'doubleCounter'].includes(m.def)).map((m) => m.uid), starts: number[] = []; let maxVoices = 0, owed = 0, seen = 0, k = 0;
  const plays = [...(c.play ?? [])], step = 0.05;
  const tick = (t: number): void => {
    if (c.stall && t > c.stall[0] && t < c.stall[1]) return;
    if (c.finale && t >= c.finale && sim.state.finale !== 'done') { sim.state.finale = 'done'; sim.emit('finale', { phase: 'done' }); }
    e.update(ear); while (plays[0] && plays[0].t <= t + 1e-6) { const p = plays.shift()!; e.play(p.id, p.x === undefined ? undefined : { x: p.x, y: 1.7, z: p.z ?? ear.z }); }
    if (c.rate) for (owed += c.rate * step; owed >= 1; owed--) sim.emit('served', { uid: counter[k++ % counter.length]!, people: 1, money: 1, golden: false });
    maxVoices = Math.max(maxVoices, e.kit.voices.length); const now = e.kit.voices.reduce((a, v) => Math.max(a, v.born), 0); if (now > seen) seen = now; starts.push(e.kit.voices.filter((v) => v.t >= t && v.t < t + step).length);
  };
  if (c.finale) { sim.state.chapter = 6; sim.state.finale = 'need27B'; sim.state.remaining = 0; }
  tick(0); for (let i = 1; i * step < c.seconds - 0.01; i++) void ctx.suspend(i * step).then(() => { try { tick(i * step); } finally { void ctx.resume(); } });
  const buf = await ctx.startRendering(), spec = spectrogram(buf, c.w ?? 600), report = analyse(buf, spec);
  return { name: c.name, report, png: picture(buf, spec, c.name, c.w ?? 300, c.h ?? 190).toDataURL(), maxVoices, left: e.kit.voices.length, ms: performance.now() - t0, starts };
}
/** The shipped API on a real context: unlock, storm, hiding and showing the tab. Returns findings. */
async function live(): Promise<{ made: number; states: string[]; frozen: number; back: number; msPerFrame: number; worst: number }> {
  const Real = window.AudioContext, made: AudioContext[] = []; window.AudioContext = class extends Real { constructor(o?: AudioContextOptions) { super(o); made.push(this); } };
  const sim = fakeSim(6), a = createAudio(sim), wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms)), states: string[] = [], uid = [...sim.state.machines.values()].find((m) => m.def === 'counter')!.uid;
  a.play('gong'); a.update(0.016, EAR); states.push(`before ${made.length}`); for (let i = 0; i < 5; i++) a.unlock(); await wait(150); a.unlock(); const c = made[0]!; states.push(c.state);
  const cost: number[] = []; const frames = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) { const t = performance.now(); for (let k = 0; k < 8; k++) sim.emit('served', { uid, people: 1, money: 1, golden: false }); if (i % 9 === 0) a.play('stampOk'); a.update(0.016, EAR); cost.push(performance.now() - t); await wait(16); } };
  await frames(120); const show = (v: string): void => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
  show('hidden'); await wait(400); states.push(c.state); const t0 = c.currentTime; a.unlock(); await frames(20); const frozen = c.currentTime - t0; show('visible'); await wait(400); states.push(c.state); const back = c.currentTime - t0; await frames(30); window.AudioContext = Real; await c.close();
  return { made: made.length, states, frozen, back, msPerFrame: cost.reduce((x, y) => x + y, 0) / cost.length, worst: Math.max(...cost) };
}
Object.assign(window, { audioCheck: { render, live, ids: Object.keys(SFX) } });

// ---------- The page ----------
let desk: { ctx: AudioContext; e: Engine; sim: FakeSim } | null = null, chapter = 1, rate = 0; const ear = { ...EAR }, set = { ...BASE };
function on(): NonNullable<typeof desk> { if (!desk) { const ctx = new AudioContext(), sim = fakeSim(chapter); desk = { ctx, sim, e: createEngine(ctx, sim, set, Date.now() % 1e6) }; } void desk.ctx.resume(); return desk; }
const app = document.querySelector<HTMLElement>('#app')!;
const head = (t: string): HTMLElement => { const h = document.createElement('h2'), d = document.createElement('div'); h.textContent = t; app.append(h, d); return d; };
const button = (p: HTMLElement, t: string, f: (b: HTMLButtonElement) => void): HTMLButtonElement => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => f(b); p.append(b); return b; };
const slider = (p: HTMLElement, t: string, min: number, max: number, v: number, f: (v: number) => void): void => { const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('span'); i.type = 'range'; i.min = String(min); i.max = String(max); i.step = '0.01'; i.value = String(v); o.textContent = String(v); i.oninput = () => { f(Number(i.value)); o.textContent = Number(i.value).toFixed(2); }; l.append(t, i, o); p.append(l); };
const vol = head('Volume'); for (const k of ['master', 'music', 'sfx'] as const) slider(vol, k, 0, 1, set[k], (v) => { set[k] = v; on().e.setSettings(set); });
button(vol, 'Music', (b) => { const m = on().e.music; m.enabled = !m.enabled; b.classList.toggle('on', m.enabled); }).classList.add('on'); button(vol, 'Ambience', (b) => { const a = on().e.ambience; a.enabled = !a.enabled; b.classList.toggle('on', a.enabled); }).classList.add('on');
const ch = head('Chapter (starts the music)'); const tabs = [1, 2, 3, 4, 5, 6].map((n) => button(ch, String(n), (b) => { chapter = n; const l = on(); l.sim.state = fakeSim(n).state; l.sim.emit('loaded', {}); tabs.forEach((x) => x.classList.toggle('on', x === b)); }));
for (const f of ['need27B', 'done'] as const) button(ch, `finale: ${f}`, () => { const l = on(); l.sim.state.finale = f; l.sim.emit('finale', { phase: f }); });
const sf = head('Sounds'); for (const id of Object.keys(SFX) as SoundId[]) button(sf, id, () => { on().e.play(id); });
const st = head('Forms served per second'); slider(st, 'exponent (0 = off, 3 = 1000/s)', 0, 3, 0, (v) => { rate = v ? 10 ** v : 0; on(); });
const ps = head('Position: click the map (you are the arrow, north is up); drag the slider to turn'), map = document.createElement('canvas'); map.id = 'map'; map.width = 480; map.height = 300; ps.append(map); slider(ps, 'yaw', -3.14, 3.14, 0, (v) => { ear.yaw = v; draw(); });
map.onclick = (ev) => { on().e.play('stampPerfect', { x: ear.x + (ev.offsetX - 240) / 8, y: 1.7, z: ear.z + (ev.offsetY - 150) / 8 }); };
function draw(): void { const g = map.getContext('2d')!; g.clearRect(0, 0, 480, 300); g.strokeStyle = '#c9b88f'; for (const r of [5, 10, 20]) { g.beginPath(); g.arc(240, 150, r * 8, 0, 7); g.stroke(); } g.save(); g.translate(240, 150); g.rotate(-ear.yaw); g.fillStyle = '#c8372d'; g.beginPath(); g.moveTo(0, -14); g.lineTo(8, 9); g.lineTo(-8, 9); g.fill(); g.restore(); } draw();
const info = head('State'); info.id = 'info'; let owed = 0, last = performance.now();
const loop = (t: number): void => {
  const dt = Math.min(0.1, (t - last) / 1000); last = t; requestAnimationFrame(loop); if (!desk) return; const { e, sim } = desk; const c = [...sim.state.machines.values()].find((m) => m.def === 'counter' || m.def === 'foldingTable')!;
  for (owed += rate * dt; owed >= 1; owed--) sim.emit('served', { uid: c.uid, people: 1, money: 1, golden: false });
  e.update(ear); info.textContent = `voices ${e.kit.voices.length}   served ${e.storm.rate.toFixed(0)}/s   crowd ${e.ambience.crowd.near.toFixed(2)}   key ${e.music.tuning().key}   root ${e.music.tuning().root}`;
};
requestAnimationFrame(loop); Object.assign(window, { ready: true });
