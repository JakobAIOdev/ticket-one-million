/** The site plan: what stands where. Pure data, so the ground can paint contact shadows and signs can avoid trees. */
import { rng } from './kit';
import { BANDSTAND, FOUNTAIN, STATUE, WALK, clear } from './landLayout';

export type Kind = 'pollard' | 'poplar' | 'cone' | 'stampTree' | 'hedge' | 'bench' | 'lamp' | 'bin' | 'planter' | 'bollard' | 'bikes' | 'kiosk' | 'flag' | 'formBed' | 'stack' | 'bigStamp' | 'fountain' | 'bandstand' | 'statue' | 'sign';
export interface Item { k: Kind; x: number; z: number; ry: number; s: number; /** footprint radius */ r: number; /** sign id or variant */ id: string }

/** Which way a thing must turn so that its front (+Z) looks at (tx, tz). */
export const face = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);

/** Distance to the nearest gravel path (mirrors the ground shader, close enough for planting). */
function pathDist(x: number, z: number): number {
  const ax = Math.abs(x); let d = 1e9;
  if (z > -121 && z < 89) d = Math.min(d, Math.abs(ax - 113 - 2.6 * Math.sin(z * 0.052)) - 1.7);
  if (ax < 114) d = Math.min(d, Math.abs(z - 88 - 1.8 * Math.sin(x * 0.071)) - 1.7);
  if (z > -64 && z < 54) d = Math.min(d, Math.abs(ax - 83.5) - 3.6);
  if (ax > 82 && ax < 114) d = Math.min(d, Math.abs(z - 2) - 2.2);
  if (z < -57 && z > -68 && ax < 85) d = Math.min(d, 0);
  return Math.min(d, Math.hypot(x - BANDSTAND.x, z - BANDSTAND.z) - 12, Math.hypot(x - STATUE.x, z - STATUE.z) - 12, Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) - 14.5, z < 70 ? Math.max(ax - 5, 50 - z) : 1e9, Math.hypot(x, z + 150) - 79);
}

let cache: Item[] | null = null;
export function sitePlan(): readonly Item[] {
  if (cache) return cache;
  const out: Item[] = [], r = rng(4711);
  const free = (x: number, z: number, rad: number) => out.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + rad);
  const put = (k: Kind, x: number, z: number, ry = 0, s = 1, rad = 0.5, id = '', force = false): boolean => {
    if (!force && (!clear(x, z, rad) || !free(x, z, rad))) return false; out.push({ k, x, z, ry, s, r: rad, id }); return true; };

  // landmarks
  put('fountain', FOUNTAIN.x, FOUNTAIN.z, 0, 1, FOUNTAIN.r); put('bandstand', BANDSTAND.x, BANDSTAND.z, Math.PI / 2, 1, BANDSTAND.r); put('statue', STATUE.x, STATUE.z, -Math.PI / 2, 1, 2.6);
  put('formBed', 34, -72, 0, 1, 11, '0'); put('formBed', 60, -84, 0, 1, 11, '1'); put('formBed', -34, -76.2, 0, 0.78, 8.4, '2'); put('formBed', -60, -86, 0, 1, 11, '3');
  put('stack', 86, -74, -0.5, 1, 6); put('bigStamp', -86, -76, 0.55, 1, 6);
  // kiosks
  put('kiosk', 27, 58.5, Math.PI, 1, 3.2, 'forms'); put('kiosk', -27, 58.5, Math.PI, 1, 3.2, 'ink'); put('kiosk', 92.5, 22, -Math.PI / 2, 1, 3.2, 'tickets'); put('kiosk', -92.5, -22, Math.PI / 2, 1, 3.2, 'lost');
  // signs: x, z, then the point they look at
  const sg = (id: string, x: number, z: number, tx: number, tz: number, rad = 1.2) => { if (!put('sign', x, z, face(x, z, tx, tz), 1, rad, id)) console.warn(`sign ${id} has no room`); };
  sg('start', 19.6, 41.2, 2, 26); sg('patience', -19.6, 41.2, -2, 26); sg('here', 31, 43, 6, 20); sg('cutting', -31, 43, -6, 20);
  sg('time', 10, 56.8, 0, 32); sg('loiter', -10, 56.8, 0, 32); sg('feed', 44, 43.5, 30, 24); sg('approved', -44, 43.5, -30, 24);
  sg('grass', -57, 42.5, -50, 20); sg('progress', 58, 42.5, 40, 16); sg('counter1', 13, -60, 6, -20); sg('muster', -11.6, -69.8, -4, -40);
  sg('fountain', -12.6, 65.5, -2, 56); sg('garden', 21, -61.5 - 7, 14, -48); sg('bikes', 88.6, -13, 78, -11); sg('bench', -89, 17.5, -76, 16); sg('concert', -92.5, 9.5, -78, 6);
  sg('quiet', -89.4, -44, -76, -42); sg('pigeons', 13.4, 67, 4, 60); sg('photo', 91.2, -4.8, 80, -3); sg('suggest', 89, 36, 76, 34); sg('lost', -89, 33, -76, 30);
  // street furniture
  for (const sx of [-1, 1]) {
    for (let x = 25; x <= 75; x += 16.6) { put('lamp', sx * x, 45.4, 0, 1, 0.5); put('lamp', sx * (x - 6), 55.2, Math.PI, 1, 0.5); }
    for (let z = -50; z <= 34; z += 16.8) put('lamp', sx * 87.6, z, (-sx * Math.PI) / 2, 1, 0.5);
    for (const z of [-58.8, -71.5]) put('lamp', sx * 9.4, z, (-sx * Math.PI) / 2, 1.25, 0.6);
    for (let x = 22; x <= 78; x += 14) put('flag', sx * x, -59.2, 0, 1, 0.6, String(Math.round(x / 14) % 3));
    for (let x = 36; x <= 76; x += 13.3) { put('bench', sx * x, 56.6, Math.PI, 1, 1.2); put('bin', sx * (x + 2.4), 56.7, 0, 1, 0.4); }
    for (let z = -42; z <= 30; z += 16.8) { put('bench', sx * 88.6, z, (-sx * Math.PI) / 2, 1, 1.2); put('bin', sx * 88.6, z + 2.4, 0, 1, 0.4); }
    for (const x of [22.8, 37.5, 51, 66]) put('planter', sx * x, 42.6 + (x > 30 ? 2.4 : 0), 0, 1, 1);
    for (let i = 0; i < 5; i++) put('bollard', sx * (6.6 + i * 2.6), 54.6, 0, 1, 0.35);
    for (let z = -56; z > -78; z -= 4) put('bollard', sx * 8.7, z - 1.4, 0, 1, 0.35);
  }
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; put('bench', FOUNTAIN.x + Math.sin(a) * 12.4, FOUNTAIN.z + Math.cos(a) * 12.4, a + Math.PI, 1, 1.2); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; if (i % 4) { put('stampTree', FOUNTAIN.x + Math.sin(a) * 13.4, FOUNTAIN.z + Math.cos(a) * 13.4, 0, 1, 1); }
    for (const c of [BANDSTAND, STATUE]) if (i !== 2 && i !== 6) put(i % 2 ? 'bench' : 'cone', c.x + Math.sin(a) * 10, c.z + Math.cos(a) * 10, a + Math.PI, 1, 1.2); }
  put('bikes', 91, -18.5, -Math.PI / 2, 1, 2.2); put('bikes', 91, -24.5, -Math.PI / 2, 1, 2.2); put('bikes', -15.5, 58, Math.PI, 1, 2.2);

  // trees: allees in groups on both sides, a ring around the Office, groves and loose ones
  const tree = (k: Kind, x: number, z: number, s: number, rad: number, path = 0.8) => pathDist(x, z) > path && put(k, x, z, r() * 6.28, s * (0.9 + r() * 0.2), rad);
  for (const sx of [-1, 1]) for (let z = -104, i = 0; z <= 92; z += 7.5, i++) if (i % 5 !== 4) tree('poplar', sx * (91.6 + (i % 2) * 1.4), z, 1.05 + 0.12 * Math.sin(i), 1.5, 0.6);
  for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2, x = Math.sin(a) * 84.5, z = -150 + Math.cos(a) * 84.5; tree(i % 2 ? 'pollard' : 'cone', x, z, i % 2 ? 1.15 : 1.3, 1.6); }
  for (let i = 0; i < 30; i++) { const a = ((i + 0.5) / 30) * Math.PI * 2, x = Math.sin(a) * 101, z = -150 + Math.cos(a) * 101; tree('poplar', x, z, 1.25, 1.8); }
  for (const sx of [-1, 1]) for (let x = 19; x <= 84; x += 9.2) { tree('pollard', sx * x, 64.5 + (Math.round(x) % 3) * 1.4, 1.1, 2); }
  let n = 0; for (let i = 0; i < 1500 && n < 78; i++) {
    const south = r() < 0.36, x = south ? (r() * 2 - 1) * 122 : (r() < 0.5 ? -1 : 1) * (91 + r() * 31), z = south ? 60 + r() * 32 : -228 + r() * 285;
    if (Math.abs(x) < 17) continue;
    const pop = Math.sin(x * 0.09) + Math.cos(z * 0.07) > 0.5; if (tree(pop ? 'poplar' : 'pollard', x, z, pop ? 1.15 : 1.2 + r() * 0.35, 2.6, 1.6)) n++;
  }
  // the tall hedge on the edge of the walkable world
  const wall = (x: number, z: number, ry: number) => put('hedge', x, z, ry, 1, 0, '', true);
  for (let x = WALK.x0; x <= WALK.x1 + 0.1; x += 250 / 42) { wall(x, WALK.z1 + 1, 0); wall(x, WALK.z0 - 1, 0); }
  for (let z = WALK.z0 + 2; z < WALK.z1; z += 5.95) { wall(WALK.x0 - 1, z, Math.PI / 2); wall(WALK.x1 + 1, z, Math.PI / 2); }
  return (cache = out);
}
/** Soft blobs under everything that stands on the ground: x, z, rx, rz, strength. */
export function contactShadows(): [number, number, number, number, number][] {
  const R: Partial<Record<Kind, [number, number]>> = { pollard: [2.3, 0.5], poplar: [1.8, 0.55], cone: [1.5, 0.55], stampTree: [1.5, 0.55], bench: [1.4, 0.5], lamp: [0.9, 0.5], bin: [0.6, 0.5], planter: [1.5, 0.5], bollard: [0.5, 0.5], bikes: [2.4, 0.3], kiosk: [3.4, 0.55], flag: [1.0, 0.5], statue: [3.4, 0.5], sign: [1.3, 0.35], stack: [6, 0.5], bigStamp: [6.4, 0.5] };
  return sitePlan().flatMap((i) => { const c = R[i.k]; return c ? [[i.x, i.z, c[0] * i.s, c[0] * i.s, c[1]] as [number, number, number, number, number]] : []; });
}
