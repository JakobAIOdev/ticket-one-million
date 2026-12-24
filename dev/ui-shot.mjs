/** node dev/ui-shot.mjs <outDir> <720|1080|4k> <scenario[?ch=4&still][@waitMs]>...   Uses the running dev server (5184) and one shared browser. */
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
const [out, size, ...names] = process.argv.slice(2);
const ws = process.env.UI_WS_FILE;
const browser = ws && existsSync(ws) ? await chromium.connect(readFileSync(ws, 'utf8').trim()) : await chromium.launch();
const [width, height] = { 720: [1280, 720], 1080: [1920, 1080], '4k': [3840, 2160] }[size];
mkdirSync(out, { recursive: true });
let bad = 0;
await Promise.all(names.map(async (n) => {
  const [spec, wait = '900'] = n.split('@'); const [hash, query = ''] = spec.split('?');
  const ctx = await browser.newContext({ viewport: { width, height } }); const page = await ctx.newPage();
  const err = (m) => { bad++; console.log(`${n}: ${m}`); };
  page.on('pageerror', (e) => err(`pageerror ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') err(m.text()); });
  await page.goto(`http://localhost:5184/dev/ui.html?${query}#${hash}`); await page.waitForFunction('window.ready', null, { timeout: 15000 }).catch(() => err('not ready'));
  await page.waitForTimeout(Number(wait));
  const over = await page.evaluate(() => [...document.querySelectorAll('.wn *')].filter((e) => { const s = getComputedStyle(e); return e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && s.overflowX === 'hidden' && !e.closest('[data-clip]') && !e.classList.contains('sr') && !e.closest('svg'); }).slice(0, 5).map((e) => `${e.className}: ${e.textContent?.slice(0, 50)}`));
  if (over.length) console.log(`${n} clipped text:`, over);
  await page.screenshot({ path: `${out}/${hash}${query ? '-' + query.replace(/\W+/g, '_') : ''}-${size}.png` }); await ctx.close();
}));
await browser.close(); console.log(`${names.length} shots, ${bad} errors`); process.exit(bad ? 1 : 0);
