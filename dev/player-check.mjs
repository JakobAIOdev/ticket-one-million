/** Drives dev/player.html with real keys and mouse. Usage: node dev/player-check.mjs <outDir> [query | app]; CHROME must be a full Chrome or Chromium: the headless shell has no pointer lock. */
import { chromium } from 'playwright';
const out = process.argv[2] ?? '.', query = process.argv[3] ?? '';
const b = await chromium.launch({ executablePath: process.env.CHROME, ignoreDefaultArgs: ['--headless'], args: ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()); });
let fails = 0; const ok = (name, v, info = '') => { if (!v) fails++; console.log(v ? 'ok  ' : 'FAIL', name, info); };
const ev = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
process.on('unhandledRejection', async (e) => { console.log('aborted', e, errors.slice(0, 5)); await b.close(); process.exit(1); });
p.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) errors.push(`${r.status()} ${r.url()}`); });
if (query === 'app') { // the assembled game instead of the test yard
  await p.goto('http://localhost:5183/'); await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.evaluate(() => { const g = __game; window.__dev = { sim: g.sim, net: g.net, player: g.player, camera: g.ctx.camera }; g.ui.open('none'); });
} else { await p.goto(`http://localhost:5183/dev/player.html${query}`); await p.waitForFunction(() => window.__dev, null, { timeout: 30000 }); }
await wait(800);
await p.mouse.click(640, 360); await wait(300);
ok('pointer lock', await ev(() => __dev.player.locked));
const pos = () => ev(() => ({ ...__dev.player.position })), hold = async (k, ms) => { await p.keyboard.down(k); await wait(ms); await p.keyboard.up(k); };
let mx = 640, my = 360; const turn = async (dx, dy) => { const n = 12; for (let i = 0; i < n; i++) { mx += dx / n; my += dy / n; await p.mouse.move(mx, my); await wait(16); } };
/** Turns to a world point with real mouse moves. */
const face = async (x, z, y = 0.6) => { for (let k = 0; k < 3; k++) {
  const d = await ev(([x, y, z]) => { const c = __dev.camera, dx = x - c.position.x, dy = y - c.position.y, dz = z - c.position.z; let yaw = Math.atan2(-dx, -dz) - __dev.player.yaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); return [-yaw / 0.0022, -(Math.atan2(dy, Math.hypot(dx, dz)) - c.rotation.x) / 0.0022]; }, [x, y, z]);
  await turn(d[0], d[1]); } };
const go = async (x, z) => { await ev(([x, z]) => __dev.player.teleport(x, z), [x, z]); await wait(80); };
const carry = () => ev(() => __dev.sim.state.players.get('local').carry.map((i) => i.kind));
await shot('01-start');
const a = await pos(); await hold('KeyW', 700); const c = await pos(); ok('walk north', a.z - c.z > 2, (a.z - c.z).toFixed(2));
await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW'); await wait(500); await shot('02-sprint'); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
await p.keyboard.down('Space'); await wait(180); const j = await pos(); ok('jump', j.y > 0.4, j.y.toFixed(2)); await shot('03-jump'); await p.keyboard.up('Space'); await wait(600);
// Starter tools
const putDown = (list) => ev((list) => { for (const [def, x, y] of list) { const r = __dev.sim.dispatch({ type: 'build', def, x, y, dir: 0 }); if (!r.ok) console.error(`build ${def} ${r.reason}`); } }, list);
await ev(() => { __dev.sim.state.money = 1e7; }); await putDown([['wasteBin', 0, 10], ['handPress', 2, 10], ['stampDesk', 4, 10], ['foldingTable', 6, 10]]);
const uid = (d) => ev((d) => [...__dev.sim.state.machines.values()].find((m) => m.def === d && m.y === 10)?.uid, d);
const stand = async (x, y) => { await go(x * 2 + 1, y * 2 + 3.4); await face(x * 2 + 1, y * 2 + 1, 0.6); };
await stand(0, 10); ok('target bin', (await ev(() => __dev.player.target?.uid)) === (await uid('wasteBin')));
await p.keyboard.down('KeyE'); await wait(1200); await shot('04-bin-ring'); await wait(8800); await p.keyboard.up('KeyE');
ok('holding E on the bin fills the hands', (await carry()).length === 4, (await carry()).join()); await shot('05-stack');
await stand(2, 10); await p.keyboard.down('KeyE'); await wait(7500); await p.keyboard.up('KeyE'); ok('press: paper to forms on one hold', (await carry()).every((k) => k === 'form') && (await carry()).length >= 4, (await carry()).join());
await stand(4, 10); await p.keyboard.down('KeyE');
for (let i = 0; i < 4; i++) { try { await p.waitForFunction(() => __dev.player.stampRing && __dev.player.stampRing.t > 1 - __dev.player.stampRing.window, null, { polling: 'raf', timeout: 4000 }); } catch { break; } await p.mouse.down(); await wait(30); await p.mouse.up(); if (i === 0) { await wait(60); await shot('07-stamp-slam'); } await wait(200); if (i === 1) await shot('06-stamp-ring'); }
await wait(900); await p.keyboard.up('KeyE');
const st = await ev(() => ({ ...__dev.sim.state.stats })); ok('perfect stamps by clicking', st.perfect >= 3, `${st.perfect}/${st.stamped}`);
ok('stamped in hand', (await carry()).filter((k) => k === 'stamped').length >= 3, (await carry()).join());
await go(3, 34.5); await face(3, 39, 1.1); await p.mouse.down(); await wait(600); await shot('08-aim'); await p.mouse.up(); await wait(120); await shot('09-throw'); await wait(1500);
const th = await ev(() => __dev.sim.state.stats.thrown); ok('throw hits the queue', th >= 1, String(th));
const before = (await carry()).length; await face(-20, 20, 6); await p.mouse.down(); await wait(40); await p.mouse.up(); await wait(3500); ok('a miss flutters back', (await carry()).length === before, `${before}`);
await go(2.5, 36.6); await face(2.5, 39, 1.1); await p.keyboard.press('KeyF'); await wait(120); await shot('10-shove'); await wait(300); ok('shove', (await ev(() => __dev.sim.state.stats.shoved)) >= 1);
await go(14, 24); await face(14, 21, 0.5); await hold('KeyE', 700); ok('counter takes forms', !(await carry()).includes('stamped'), (await carry()).join());
// Later chapters
await ev(() => { __dev.sim.state.chapter = 5; __dev.sim.state.remaining = 5e5; __dev.sim.state.money = 1e9; });
await go(-8, 24); await face(-8, 19, 0); await ev(() => __dev.player.startBuild('belt')); await wait(100); await shot('11-ghost');
const belts = () => ev(() => [...__dev.sim.state.machines.values()].filter((m) => m.def === 'belt').map((m) => [m.x, m.y, m.dir]));
await p.mouse.down(); await turn(-330, 0); await wait(60); await turn(0, -70); await p.mouse.up(); await wait(200); const bl = await belts(); await shot('12-belts');
const step = [[0, -1], [1, 0], [0, 1], [-1, 0]]; const next = bl.filter((m) => bl.some((n) => n[0] === m[0] + step[m[2]][0] && n[1] === m[1] + step[m[2]][1])).length;
ok('dragged belts form a chain', bl.length >= 3 && next === bl.length - 1, JSON.stringify(bl));
ok('build info', await ev(() => __dev.player.build?.def === 'belt' && !__dev.player.build.moving && __dev.player.linkFrom === null));
await p.keyboard.press('KeyQ'); await wait(50); ok('Q leaves build mode', (await ev(() => __dev.player.mode)) === 'walk');
if (bl[0]) { await face(bl[0][0] * 2 + 1, bl[0][1] * 2 + 1, 0.3); await p.keyboard.press('KeyG'); await wait(60); await shot('13-demolish'); await p.mouse.down(); await wait(60); await p.mouse.up(); await wait(100); ok('demolish', (await belts()).length === bl.length - 1); await p.keyboard.press('KeyG'); }
// Built on top of the player, then fun
await putDown([['trampoline', -12, 6], ['peopleCannon', -10, 12], ['slide', -14, 12], ['bouncyCastle', -6, -2]]);
await go(-31, 15); const block = []; for (let x = -17; x < -14; x++) for (let y = 6; y < 9; y++) block.push(['stampDesk', x, y]); await putDown(block); await wait(900);
const e = await pos(); ok('pushed out when built inside', !(e.x > -34 && e.x < -28 && e.z > 12 && e.z < 18), JSON.stringify(e)); await shot('14-ejected');
await go(-22, 14); let top = 0; await p.keyboard.down('Space'); for (let i = 0; i < 70; i++) { top = Math.max(top, (await pos()).y); await wait(40); } await shot('15-trampoline'); await p.keyboard.up('Space'); ok('trampoline', top > 2.5, top.toFixed(1));
for (const d of ['peopleCannon', 'slide']) {
  const m = await ev((d) => { const m = [...__dev.sim.state.machines.values()].find((m) => m.def === d); return [m.x, m.y]; }, d), w = d === 'slide' ? 2 : 3, h = d === 'slide' ? 4 : 3;
  await go(m[0] * 2 + w, (m[1] + h) * 2 + 0.7); await face(m[0] * 2 + w, (m[1] + h) * 2 - 1, 1); await shot(`16-${d}-look`); const s0 = await pos(); await p.keyboard.press('KeyE', { delay: 60 }); let hi = 0; for (let i = 0; i < 60; i++) { hi = Math.max(hi, (await pos()).y); if (i === 34) await shot(`17-${d}-air`); await wait(60); }
  const s1 = await pos(); ok(d, hi > 1.5 && s0.z - s1.z > 8 && Math.abs(s1.y) < 3.5, `peak ${hi.toFixed(1)} distance ${(s0.z - s1.z).toFixed(1)} end ${s1.y.toFixed(2)}`);
}
await p.keyboard.press('Digit1'); await wait(450); await shot('18-wave'); ok('emote in presence', (await ev(() => __dev.player.presence().emote)) === 'wave');
await ev(() => __dev.player.setEnabled(false)); await wait(100); ok('disabled releases the mouse', !(await ev(() => __dev.player.locked)));
const s0 = await pos(); await hold('KeyW', 300); const s1 = await pos(); ok('no walking while disabled', Math.hypot(s1.x - s0.x, s1.z - s0.z) < 0.2);
ok('no page errors', errors.length === 0, errors.slice(0, 5).join(' | '));
console.log(fails ? `${fails} failed` : 'all passed'); await b.close(); process.exit(fails ? 1 : 0);
