// Boots the real game in a headless browser, takes screenshots and fails on console errors. usage: node tools/smoke.mjs <url> <outDir>
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errors = [];
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
await p.goto(url); await p.waitForFunction(() => window.__game, null, { timeout: 30000 }).catch(() => errors.push('no __game'));
await p.waitForTimeout(3500); await p.screenshot({ path: `${out}/title.png` });
const info = await p.evaluate(async () => {
  const g = window.__game; if (!g) return null; g.ui.open?.('none');
  await new Promise((r) => setTimeout(r, 2500)); let n = 0; const t = performance.now();
  await new Promise((r) => { const f = () => { if (performance.now() - t > 4000) r(); else { n++; requestAnimationFrame(f); } }; f(); });
  return { fps: n / 4, chapter: g.sim.state.chapter, remaining: g.sim.state.remaining, objective: g.sim.state.objective };
});
await p.screenshot({ path: `${out}/play.png` });
console.log(JSON.stringify({ info, errors: errors.slice(0, 8) }, null, 1)); await b.close(); process.exit(errors.length ? 1 : 0);
