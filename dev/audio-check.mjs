/** node dev/audio-check.mjs [outDir] [filter]   Renders every sound and the music offline, checks the numbers, writes pictures. Dev server on 5184, UI_WS_FILE for the shared browser. */
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const [out = 'audio-out', filter = ''] = process.argv.slice(2), ws = process.env.UI_WS_FILE, began = Date.now(); mkdirSync(out, { recursive: true });
const browser = ws && existsSync(ws) ? await chromium.connect(readFileSync(ws, 'utf8').trim()) : await chromium.launch({ executablePath: process.env.CHROME });
const ctx = await browser.newContext(); let fails = 0; const fail = (m) => { fails++; console.log(`  FAIL ${m}`); };
const open = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => fail(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) fail(m.text()); }); await p.goto('http://localhost:5184/dev/audio.html'); await p.waitForFunction('window.ready'); return p; };
const pages = await Promise.all(Array.from({ length: 6 }, open)), ids = await pages[0].evaluate(() => window.audioCheck.ids);
const LONG = { gong: 8, chapter: 6, finale: 5, applause: 6, golden: 4, achievement: 4, permit: 4, eventStart: 4, eventWin: 4 }, loud = { master: 1, music: 1, sfx: 1 };
const cases = [
  ...ids.map((id) => ({ name: id, seconds: LONG[id] ?? 2.4, play: [{ id, t: 0.1 }], kind: 'sfx' })),
  ...['stampOk', 'cannon', 'served'].flatMap((id) => [[-6, 22, 0, 'left'], [10, 22, 0, 'right'], [2, 12, Math.PI / 2, 'right'], [2, 12, -Math.PI / 2, 'left'], [2, 12, 0, 'mid']].map(([x, z, yaw, side], i) => ({ name: `pos-${id}-${i}`, seconds: 1.4, play: [{ id, t: 0.1, x, z }], yaw, side, kind: 'pos' }))),
  ...[5, 15, 40, 80].map((d) => ({ name: `far-${d}`, seconds: 1.4, play: [{ id: 'cannon', t: 0.1, x: 2, z: 22 - d }], kind: 'far' })),
  ...[1, 2, 3, 4, 5, 6].map((chapter) => ({ name: `music-${chapter}`, seconds: 64, chapter, music: true, seed: 20 + chapter, kind: 'music', w: 1500, h: 330 })),
  { name: 'music-detail', seconds: 12, chapter: 6, music: true, seed: 26, kind: 'music', w: 1500, h: 420 },
  { name: 'music-finale', seconds: 60, music: true, finale: 25, seed: 4, kind: 'music', w: 1500, h: 330 },
  { name: 'music-stall', seconds: 40, chapter: 6, music: true, stall: [15, 23], seed: 3, kind: 'stall', w: 1500, h: 330 },
  ...[1, 3, 6].map((chapter) => ({ name: `ambience-${chapter}`, seconds: 24, chapter, ambience: true, kind: 'bed', w: 1000, h: 300 })),
  ...[1, 20, 500].map((rate) => ({ name: `served-${rate}`, seconds: 16, chapter: 5, rate, kind: 'storm', w: 1000, h: 300 })),
  ...[1, 20, 500].map((rate) => ({ name: `all-${rate}`, seconds: 24, chapter: 6, rate, music: true, ambience: true, kind: 'all', w: 1000, h: 300 })),
  { name: 'all-500-max', seconds: 24, chapter: 6, rate: 500, music: true, ambience: true, settings: loud, kind: 'max', w: 1000, h: 300, play: [{ id: 'chapter', t: 4 }, { id: 'gong', t: 5 }, ...Array.from({ length: 40 }, (_, i) => ({ id: ['cannon', 'build', 'stampPerfect', 'golden'][i % 4], t: 6 + i * 0.05 }))] },
].filter((c) => c.name.includes(filter)).sort((a, b) => b.seconds - a.seconds);
const done = new Map(), queue = [...cases];
await Promise.all(pages.map(async (p) => { for (let c; (c = queue.shift());) { try { done.set(c.name, await p.evaluate((x) => window.audioCheck.render(x), c)); } catch (e) { fail(`${c.name}: ${e.message}`); } } }));
const f = (v, d = 1) => v.toFixed(d).padStart(6);
console.log('name                 peak   loud   mom.  centr  2-5k%   L-R  onset voices  ms');
for (const c of [...cases].sort((a, b) => a.kind.localeCompare(b.kind))) {
  const r = done.get(c.name); if (!r) continue; const q = r.report;
  console.log(`${c.name.padEnd(18)} ${f(q.peak, 2)} ${f(q.loud)} ${f(q.momentary)} ${f(q.centroid, 0)} ${f(q.harsh * 100, 0)} ${f(q.left - q.right)} ${f(q.onsets, 0)} ${f(r.maxVoices, 0)} ${f(r.ms, 0)}`);
  if (q.bad) fail(`${c.name}: ${q.bad} non-finite samples`); if (q.peak >= 0.99) fail(`${c.name}: peak ${q.peak}`); if (Math.abs(q.dc) > 0.002) fail(`${c.name}: DC ${q.dc}`);
  if (q.peak < 0.004 && c.kind !== 'far') fail(`${c.name}: silent`); if (q.first > 0.001) fail(`${c.name}: starts at ${q.first}`); if (['sfx', 'pos'].includes(c.kind) && q.last > 0.002) fail(`${c.name}: ends at ${q.last}`);
  if (q.harsh > 0.3) fail(`${c.name}: ${(q.harsh * 100).toFixed(0)} % between 2 and 5 kHz`); if (c.kind === 'sfx' && r.left) fail(`${c.name}: ${r.left} voices never freed`);
  if (c.side) { const d = q.left - q.right; if (c.side === 'left' ? d < 4 : c.side === 'right' ? d > -4 : Math.abs(d) > 1) fail(`${c.name}: expected ${c.side}, L-R ${d.toFixed(1)} dB`); }
  if (c.kind === 'stall') { const n = Math.max(...r.starts), back = Math.max(...r.starts.slice(-Math.floor(17 / 0.05))); if (back > n || back > 40) fail(`burst after stall: ${back}`); console.log(`  after an 8 s stall at most ${back} notes per 50 ms`); }
}
const level = (n) => done.get(n)?.report.momentary ?? NaN;
for (const group of [['uiClick', 'uiOpen', 'uiClose'], ['grab', 'put', 'throw'], ['stampOk', 'stampPerfect', 'stampMiss'], ['build', 'demolish', 'levelUp'], ['cannon', 'tube'], ['achievement', 'permit', 'eventWin', 'eventStart', 'chapter'], ['served-1', 'served-20', 'served-500']]) { const l = group.map(level).filter(Number.isFinite); if (l.length > 1 && Math.max(...l) - Math.min(...l) > 7) fail(`uneven: ${group.map((g) => `${g} ${level(g).toFixed(1)}`).join(', ')}`); }
for (const [n, r] of done) writeFileSync(`${out}/${n}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
// One contact sheet of all short sounds.
const small = cases.filter((c) => c.kind === 'sfx').map((c) => done.get(c.name)?.png).filter(Boolean);
if (small.length > 1) { const url = await pages[0].evaluate(async (l) => { const cv = document.createElement('canvas'), n = 7; cv.width = n * 304; cv.height = Math.ceil(l.length / n) * 194; const g = cv.getContext('2d'); for (let i = 0; i < l.length; i++) { const m = new Image(); m.src = l[i]; await m.decode(); g.drawImage(m, (i % n) * 304, Math.floor(i / n) * 194); } return cv.toDataURL(); }, small); writeFileSync(`${out}/sheet.png`, Buffer.from(url.split(',')[1], 'base64')); }
if (!filter || filter === 'live') {
  const p = await open(); await p.mouse.click(5, 5); const r = await p.evaluate(() => window.audioCheck.live()); console.log(`live: ${r.states.join(' > ')}, context ran ${r.frozen.toFixed(2)} s while hidden, ${r.msPerFrame.toFixed(2)} ms per frame on average, worst ${r.worst.toFixed(1)}`);
  if (r.made !== 1 || r.states.join() !== 'before 0,running,suspended,running' || r.frozen > 0.05 || r.back <= 0) fail(`live: ${JSON.stringify(r)}`);
}
await ctx.close(); await browser.close(); console.log(`${done.size} renders in ${((Date.now() - began) / 1000).toFixed(0)} s, ${fails} failures`); process.exit(fails ? 1 : 0);
