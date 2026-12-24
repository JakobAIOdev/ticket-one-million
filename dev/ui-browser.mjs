/** One shared headless browser for the team: node dev/ui-browser.mjs <wsFile>. CHROME points to an installed headless shell if Playwright's own is missing. */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const s = await chromium.launchServer({ executablePath: process.env.CHROME }); writeFileSync(process.argv[2], s.wsEndpoint());
process.on('SIGTERM', () => s.close().then(() => process.exit())); setInterval(() => {}, 1e6);
