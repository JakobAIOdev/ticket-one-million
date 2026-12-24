/** Two real browser pages over the real relay. Usage: CHROME=... node dev/net-check.mjs <outDir> [app] (relay on 8791, dev server on 5183) */
import { chromium } from 'playwright';
const out = process.argv[2] ?? '.', app = process.argv[3] === 'app', relay = 'ws://localhost:8791', base = 'http://localhost:5183/dev/player.html';
const b = await chromium.launch({ executablePath: process.env.CHROME, ignoreDefaultArgs: ['--headless'], args: ['--headless=new', '--use-angle=metal', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
let fails = 0; const errors = [], ok = (n, v, i = '') => { if (!v) fails++; console.log(v ? 'ok  ' : 'FAIL', n, i); };
process.on('unhandledRejection', async (e) => { console.log('aborted', e, errors.slice(0, 4)); await b.close(); process.exit(1); });
const open = async (query) => { const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e))); 
  if (!app) { await p.goto(`${base}?${query}`); await p.waitForFunction(() => window.__dev, null, { timeout: 30000 }); return p; }
  await p.goto('http://localhost:5183/'); await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.evaluate(async (query) => {
    const g = __game, q = new URLSearchParams(query), colors = [0x3f7fd0, 0xd0503f, 0x55a84a]; window.__dev = { sim: g.sim, net: g.net, player: g.player, camera: g.ctx.camera };
    const color = colors[Number(q.get('color'))]; window.__own = g.net.ownSave().length;
    if (q.get('host')) await g.net.host(q.get('host'), q.get('name'), color); else await g.net.join(q.get('url'), q.get('join'), q.get('name'), color);
    g.ui.open('none');
  }, query);
  return p; };
const h = await open(`host=${relay}&name=Ada&color=1`), room = await h.evaluate(() => __dev.net.room);
const g = await open(`join=${room}&url=${relay}&name=Bob&color=2`); ok('joined', (await g.evaluate(() => __dev.net.status)) === 'joined', room);
const id = await g.evaluate(() => __dev.sim.me); await h.waitForTimeout(500);
await h.evaluate(() => __dev.player.teleport(0, 30.6)); await g.evaluate(() => __dev.player.teleport(0, 28));
const face = async (p, x, z, y) => { let mx = 640, my = 360; if (!(await p.evaluate(() => __dev.player.locked))) { await p.mouse.click(640, 360); await p.waitForTimeout(200); } p.at ??= [640, 360]; for (let k = 0; k < 3; k++) { const d = await p.evaluate(([x, y, z]) => { const c = __dev.camera, dx = x - c.position.x, dy = y - c.position.y, dz = z - c.position.z; let w = Math.atan2(-dx, -dz) - __dev.player.yaw; w = Math.atan2(Math.sin(w), Math.cos(w)); return [-w / 0.0022, -(Math.atan2(dy, Math.hypot(dx, dz)) - c.rotation.x) / 0.0022]; }, [x, y, z]); for (let i = 0; i < 12; i++) { p.at[0] += d[0] / 12; p.at[1] += d[1] / 12; await p.mouse.move(p.at[0], p.at[1]); await p.waitForTimeout(16); } } };
await face(g, 0, 30.6, 1.2); await face(h, 0, 28, 1.1); await h.waitForTimeout(500);
ok('host targets the colleague', (await h.evaluate(() => __dev.player.target?.id)) === id, JSON.stringify(await h.evaluate(() => __dev.player.target)));
// Host makes paper with real input, then hands it over
await h.evaluate(() => __dev.sim.dispatch({ type: 'build', def: 'wasteBin', x: 4, y: 14, dir: 0 })); await h.waitForTimeout(500);
const bin = await h.evaluate(() => { const m = [...__dev.sim.state.machines.values()].find((m) => m.def === 'wasteBin'); return [m.x * 2 + 1, m.y * 2 + 1]; });
await h.evaluate(([x, z]) => __dev.player.teleport(x, z + 2.4), bin); await face(h, bin[0], bin[1], 0.6); await h.keyboard.down('KeyE'); await h.waitForTimeout(4800); await h.keyboard.up('KeyE');
const carry = (p, who) => p.evaluate((w) => __dev.sim.state.players.get(w).carry.length, who), n = await carry(g, 'local'); ok('guest sees what the host carries', n >= 2, String(n));
await h.evaluate(() => __dev.player.teleport(0, 30.6)); await face(h, 0, 28, 1.1); await g.waitForTimeout(600); await g.screenshot({ path: `${out}/net-guest.png` });
await h.keyboard.down('KeyE'); await h.waitForTimeout(150); await h.keyboard.up('KeyE'); await h.waitForTimeout(500); ok('E hands an item to the colleague', (await carry(h, id)) === 1, String(await carry(h, id)));
await h.mouse.down(); await h.waitForTimeout(40); await h.mouse.up(); await h.waitForTimeout(1500); ok('throwing an item to the colleague', (await carry(h, id)) === 2, String(await carry(h, id)));
await g.keyboard.press('Digit2'); await h.waitForTimeout(700); await h.screenshot({ path: `${out}/net-host.png` });
await g.keyboard.down('KeyD'); await h.waitForTimeout(600); await h.screenshot({ path: `${out}/net-walk.png` }); await g.keyboard.up('KeyD'); await h.waitForTimeout(600);
const same = await Promise.all([h, g].map((p) => p.evaluate(() => { const s = __dev.sim.state; return `${s.money} ${s.remaining} ${s.machines.size} ${s.nextId}`; }))); ok('same world', same[0] === same[1], same.join(' | '));
await h.close(); await g.waitForFunction(() => __dev.net.error === 'hostLeft', null, { timeout: 45000 }); const t0 = await g.evaluate(() => __dev.sim.state.time); await g.waitForTimeout(500);
ok('guest plays on after the host left', (await g.evaluate(() => __dev.sim.state.time)) > t0 && (await g.evaluate(() => __dev.net.world)) === 'guest');
ok('no page errors', !errors.length, errors.slice(0, 4).join(' | ')); console.log(fails ? `${fails} failed` : 'all passed'); await b.close(); process.exit(fails ? 1 : 0);
