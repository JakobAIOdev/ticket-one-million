/** Dev server for the player team on 5183 with its own dependency cache: node dev/player-serve.mjs <cacheDir> */
import { createServer } from 'vite';
const s = await createServer({ cacheDir: process.argv[2], server: { port: 5183, strictPort: true, hmr: false } });
await s.listen(); s.printUrls();
