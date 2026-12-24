/** Dev server for the machines team on 5182 with its own dependency cache: node dev/machines-serve.mjs <cacheDir> */
import { createServer } from 'vite';
const s = await createServer({ cacheDir: process.argv[2], server: { port: 5182, strictPort: true, hmr: false } });
await s.listen(); s.printUrls();
