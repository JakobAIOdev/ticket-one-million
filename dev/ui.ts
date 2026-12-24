/** /dev/ui.html?ch=3#build  -  the hash names a scenario, see dev/ui-scenarios.ts. Query: ch, live, still. */
import type { AudioApi, MachineId } from '@/shared/types';
import { mountUi } from '@/ui';
import { MACHINES } from '@/content/machines';
import { createAudio } from '@/audio';
import { createSim } from '@/sim';
import { fakeHost, fakeSim, fallbackNames, type FakeSim } from './ui-fake';
import { SCENARIOS } from './ui-scenarios';

const q = new URLSearchParams(location.search);
fallbackNames();
// Real texts, once the content team has them.
for (const load of Object.values(import.meta.glob('../src/content/{index,i18n/*}.ts'))) await load();

/** Rough late-afternoon backdrop, to judge contrast against sky, tower and paving. */
function backdrop(cv: HTMLCanvasElement): void {
  const w = cv.width = innerWidth, h = cv.height = innerHeight, g = cv.getContext('2d')!;
  const s = g.createLinearGradient(0, 0, 0, h * 0.55); s.addColorStop(0, '#9fb9cf'); s.addColorStop(1, '#f3e2bd'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { const y = h * (0.5 - i * 0.055), r = w * (0.2 - i * 0.013); g.fillStyle = i % 2 ? '#d9c7a0' : '#e6d7b8'; g.fillRect(w / 2 - r, y - h * 0.055, r * 2, h * 0.055); g.fillStyle = '#c4b08a'; g.fillRect(w / 2 - r, y - h * 0.008, r * 2, h * 0.008); }
  g.fillStyle = '#dcc9a0'; g.fillRect(0, h * 0.5, w, h); g.fillStyle = '#d2bc90'; for (let i = 0; i < 12; i++) g.fillRect(0, h * (0.5 + (i * i) / 260), w, 1 + i);
  const cl = ['#c9714a', '#2f5488', '#8fa876', '#d9a63a', '#8a5a86', '#4a9a96'];
  for (let r = 0; r < 5; r++) for (let i = 0; i < 34; i++) { const k = 0.5 + r * 0.2, x = ((i + (r % 2) * 0.5) / 33) * w, y = h * (0.52 + r * 0.035); g.fillStyle = cl[(i * 7 + r * 3) % 6]!; g.beginPath(); g.roundRect(x, y, 15 * k, 34 * k, 8 * k); g.fill(); g.fillStyle = '#f2c9a0'; g.beginPath(); g.arc(x + 7.5 * k, y - 3 * k, 7 * k, 0, 7); g.fill(); }
}
const cv = document.querySelector<HTMLCanvasElement>('#game')!; backdrop(cv); addEventListener('resize', () => backdrop(cv));

/** Stand-in machine thumbnails, one little box per footprint. */
const icons = new Map<string, string>();
const icon = (d: MachineId): string => {
  let u = icons.get(d); if (u) return u;
  const m = MACHINES[d], c = { paper: '#8fa876', print: '#2f5488', stamp: '#c8372d', refine: '#d9a63a', transport: '#8d9298', counter: '#9a6236', flow: '#c9714a', power: '#f5c02c', staff: '#6fc0bd', fun: '#8a5a86' }[m.category];
  const w = 18 + m.w * 9, h = 24 + m.h * 7;
  u = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><ellipse cx="48" cy="80" rx="${w * 0.8}" ry="9" fill="#0002"/><path d="M${48 - w / 1.6} ${76 - h}h${w * 1.25}v${h}h-${w * 1.25}z" fill="${c}"/><path d="M${48 - w / 1.6} ${76 - h}l8-9h${w * 1.25}l-8 9z" fill="${c}" opacity=".6"/></svg>`)}`;
  icons.set(d, u); return u;
};
// ?real runs the true simulation and sound from a fresh start, without fake events.
const real = q.has('real');
const sim = real ? createSim(7) as unknown as FakeSim : fakeSim(Number(q.get('ch') ?? 3));
if (!real) sim.live = q.has('live');
const host = fakeHost(sim, icon);
if (q.has('still')) host.settings.reducedMotion = true;
const audio: AudioApi = real ? createAudio(sim) : { unlock: () => {}, setSettings: () => {}, update: () => {}, play: () => {} };
const ui = mountUi(document.querySelector<HTMLElement>('#ui')!, sim, host, audio);
const name = location.hash.slice(1) || 'title';
addEventListener('hashchange', () => location.reload());
const scene = SCENARIOS[name]; if (!scene) throw new Error(`unknown scenario ${name}`);
let last = performance.now();
const frame = (t: number) => { const dt = Math.min(0.1, (t - last) / 1000); last = t; host.net.advance(dt); audio.update(dt, { ...host.player.position, yaw: host.player.yaw }); ui.update(dt); requestAnimationFrame(frame); };
requestAnimationFrame(frame);
scene({ sim, host, ui });
Object.assign(window, { dev: { sim, host, ui }, ready: true });
