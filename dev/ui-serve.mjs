/** Dev server for the UI team on 5184 with its own dependency cache: node dev/ui-serve.mjs <cacheDir> */
import { createServer } from 'vite';
const s = await createServer({ cacheDir: process.argv[2], server: { port: 5184, strictPort: true, hmr: false } });
await s.listen(); s.printUrls();
