/** Hand-drawn (canvas) picture atlas: decals on machines, tops of the goods, status icons, particles. */
import * as THREE from 'three';

const N = 8, PX = 128; // 8 x 8 cells
const IDS = [
  'form', 'stamped', 'lines', 'arrowIn', 'arrowOut', 'a38', '27b', 'number',
  'coffee', 'note', 'bolt', 'clock', 'warn', 'heart', 'star', 'paw',
  'queue', 'target', 'stampMark', 'seal', 'eagle', 'open', 'dial', 'grille',
  'one', 'two', 'three', 'plus', 'gear', 'leaf', 'gauge', 'keys',
  // status icons (coloured badges)
  'sNoInput', 'sBlocked', 'sNoPower', 'sNoPeople', 'sJammed', 'barrier', 'stripes', 'face',
  // particles
  'pPuff', 'pSpark', 'pBit', 'pNote', 'pHeart', 'pCoin', 'pLeaf', 'pStar',
  'pDrop', 'pRing', 'pFeather', 'smile', 'next', 'closed', 'intern', 'exit', 'pZ',
  'zero', 'four', 'five', 'six', 'seven', 'eight', 'nine',
] as const;
export type DecalId = (typeof IDS)[number];
/** uv rect: [u0, v0, u1, v1] */
export const DECALS = Object.fromEntries(IDS.map((id, i) => {
  const c = i % N, r = Math.floor(i / N), e = 4 / (N * PX);
  return [id, [c / N + e, 1 - (r + 1) / N + e, (c + 1) / N - e, 1 - r / N - e]];
})) as unknown as Record<DecalId, readonly [number, number, number, number]>;

const INK = '#2b2a33', RED = '#c8372d', BLUE = '#2f5488', CREAM = '#fbf5e4', BRASS = '#d9a63a', LEAF = '#6f9a3a', GREY = '#6a6870';
type G = CanvasRenderingContext2D;
/** All drawings use a 100 x 100 box. */
const DRAW: Record<DecalId, (g: G) => void> = {
  form: (g) => formLines(g),
  stamped: (g) => { formLines(g); stamp(g, 66, 70, 22); },
  lines: (g) => bars(g, INK, [[12, 16, 70], [12, 32, 76], [12, 48, 58], [12, 64, 72], [12, 80, 40]], 5),
  arrowIn: (g) => arrow(g, CREAM, false), arrowOut: (g) => arrow(g, CREAM, true),
  a38: (g) => text(g, 'A38', 44, INK), '27b': (g) => text(g, '27B', 44, INK), number: (g) => text(g, 'No.', 46, INK),
  next: (g) => { text(g, 'NEXT', 32, INK, 36); text(g, 'PLEASE', 22, INK, 68); }, closed: (g) => { text(g, 'BACK IN', 20, INK, 36); text(g, '5 MIN', 28, RED, 66); },
  intern: (g) => { text(g, 'UNPAID', 23, INK, 36); text(g, 'TALENT', 23, INK, 66); }, exit: (g) => text(g, 'EXIT', 38, INK),
  coffee: (g) => { g.fillStyle = INK; rr(g, 22, 40, 44, 40, 10); g.fill(); g.strokeStyle = INK; g.lineWidth = 8; circle(g, 68, 56, 12); g.stroke(); g.lineWidth = 5; for (const x of [34, 46, 58]) { g.beginPath(); g.moveTo(x, 32); g.quadraticCurveTo(x - 7, 24, x, 16); g.stroke(); } },
  note: (g) => note(g, INK), bolt: (g) => bolt(g, INK),
  clock: (g) => { g.fillStyle = CREAM; circle(g, 50, 50, 45); g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.lineWidth = 5; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; line(g, 50 + Math.cos(a) * 33, 50 + Math.sin(a) * 33, 50 + Math.cos(a) * 38, 50 + Math.sin(a) * 38); } g.lineWidth = 7; line(g, 50, 50, 50, 24); line(g, 50, 50, 68, 58); },
  warn: (g) => { g.fillStyle = BRASS; poly(g, [[50, 10], [94, 88], [6, 88]]); g.fill(); g.fillStyle = INK; rr(g, 45, 36, 10, 28, 4); g.fill(); circle(g, 50, 75, 6); g.fill(); },
  heart: (g) => heart(g, RED), star: (g) => star(g, BRASS),
  paw: (g) => { g.fillStyle = INK; g.beginPath(); g.ellipse(50, 64, 22, 18, 0, 0, 7); g.fill(); for (const [x, y] of [[22, 42], [40, 26], [60, 26], [78, 42]] as const) { g.beginPath(); g.ellipse(x, y, 9, 12, 0, 0, 7); g.fill(); } },
  queue: (g) => { g.fillStyle = INK; for (const x of [20, 50, 80]) { circle(g, x, 34, 11); g.fill(); rr(g, x - 13, 48, 26, 36, 12); g.fill(); } },
  target: (g) => { for (const [r, c] of [[44, RED], [32, CREAM], [20, RED], [8, CREAM]] as const) { g.fillStyle = c; circle(g, 50, 50, r); g.fill(); } },
  stampMark: (g) => stamp(g, 50, 50, 38),
  seal: (g) => { g.fillStyle = BRASS; g.beginPath(); for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r = i % 2 ? 40 : 46; g.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); } g.fill(); g.strokeStyle = '#8a5c14'; g.lineWidth = 4; circle(g, 50, 50, 30); g.stroke(); g.save(); g.translate(50, 50); g.scale(0.45, 0.45); g.translate(-50, -50); star(g, '#8a5c14'); g.restore(); },
  eagle: (g) => { g.fillStyle = INK; poly(g, [[50, 20], [58, 34], [94, 26], [84, 46], [90, 56], [70, 62], [60, 84], [50, 92], [40, 84], [30, 62], [10, 56], [16, 46], [6, 26], [42, 34]]); g.fill(); circle(g, 50, 20, 9); g.fill(); },
  open: (g) => { g.fillStyle = LEAF; circle(g, 50, 50, 42); g.fill(); g.strokeStyle = CREAM; g.lineWidth = 12; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(28, 52); g.lineTo(44, 68); g.lineTo(74, 34); g.stroke(); },
  dial: (g) => { g.lineWidth = 5; g.strokeStyle = INK; g.beginPath(); g.arc(50, 60, 40, Math.PI, 0); g.stroke(); for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * Math.PI; g.strokeStyle = i > 4 ? RED : INK; line(g, 50 + Math.cos(a) * 30, 60 + Math.sin(a) * 30, 50 + Math.cos(a) * 40, 60 + Math.sin(a) * 40); } },
  grille: (g) => { g.fillStyle = INK; for (let y = 0; y < 6; y++) { rr(g, 8, 8 + y * 15, 84, 8, 4); g.fill(); } },
  zero: (g) => text(g, '0', 84, INK), four: (g) => text(g, '4', 84, INK), five: (g) => text(g, '5', 84, INK), six: (g) => text(g, '6', 84, INK), seven: (g) => text(g, '7', 84, INK), eight: (g) => text(g, '8', 84, INK), nine: (g) => text(g, '9', 84, INK),
  one: (g) => text(g, '1', 84, INK), two: (g) => text(g, '2', 84, INK), three: (g) => text(g, '3', 84, INK), plus: (g) => text(g, '+', 90, INK),
  gear: (g) => { g.fillStyle = INK; g.save(); g.translate(50, 50); for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-9, -44, 18, 20); } circle(g, 0, 0, 30); g.fill(); g.globalCompositeOperation = 'destination-out'; circle(g, 0, 0, 12); g.fill(); g.restore(); },
  leaf: (g) => leaf(g, LEAF),
  gauge: (g) => { g.fillStyle = CREAM; circle(g, 50, 50, 44); g.fill(); g.strokeStyle = '#8a5c14'; g.lineWidth = 8; g.stroke(); g.strokeStyle = LEAF; g.lineWidth = 9; g.beginPath(); g.arc(50, 50, 28, 2.4, 4.8); g.stroke(); g.strokeStyle = RED; g.beginPath(); g.arc(50, 50, 28, 5.6, 7); g.stroke(); },
  keys: (g) => { for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { g.fillStyle = x === 3 && y === 2 ? RED : CREAM; rr(g, 8 + x * 22, 16 + y * 24, 17, 17, 4); g.fill(); } },
  sNoInput: (g) => { badge(g, BLUE); g.strokeStyle = CREAM; g.lineWidth = 5; g.setLineDash([8, 6]); rr(g, 34, 22, 32, 44, 4); g.stroke(); g.setLineDash([]); text(g, '?', 32, CREAM, 45); },
  sBlocked: (g) => { badge(g, '#c9714a'); g.fillStyle = CREAM; for (const y of [58, 47, 36]) { rr(g, 30, y, 40, 8, 3); g.fill(); } g.strokeStyle = CREAM; g.lineWidth = 7; g.lineCap = 'round'; line(g, 30, 25, 70, 25); },
  sNoPower: (g) => { badge(g, INK); g.save(); g.translate(20, 15); g.scale(0.6, 0.6); bolt(g, '#f5c02c'); g.restore(); },
  sNoPeople: (g) => { badge(g, '#7a9160'); g.fillStyle = CREAM; circle(g, 50, 33, 11); g.fill(); rr(g, 36, 47, 28, 21, 10); g.fill(); g.lineCap = 'round'; g.strokeStyle = '#7a9160'; g.lineWidth = 14; line(g, 30, 24, 70, 66); g.strokeStyle = CREAM; g.lineWidth = 6; line(g, 30, 24, 70, 66); },
  sJammed: (g) => { badge(g, RED); g.fillStyle = CREAM; g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, r = i % 2 ? 15 : 27; g.lineTo(50 + Math.cos(a) * r, 45 + Math.sin(a) * r); } g.fill(); g.fillStyle = RED; rr(g, 46, 31, 8, 16, 3); g.fill(); circle(g, 50, 54, 4.5); g.fill(); },
  barrier: (g) => { for (let i = -3; i < 6; i++) { g.fillStyle = i % 2 ? RED : CREAM; poly(g, [[i * 20, 0], [i * 20 + 20, 0], [i * 20 + 60, 100], [i * 20 + 40, 100]]); g.fill(); } },
  stripes: (g) => { for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? RED : CREAM; g.fillRect(i * 16.7, 0, 16.8, 100); } },
  face: (g) => { g.fillStyle = INK; circle(g, 34, 40, 8); g.fill(); circle(g, 66, 40, 8); g.fill(); g.strokeStyle = INK; g.lineWidth = 6; line(g, 34, 68, 66, 68); },
  smile: (g) => { g.fillStyle = INK; circle(g, 34, 40, 8); g.fill(); circle(g, 66, 40, 8); g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(50, 52, 22, 0.35, 2.8); g.stroke(); },
  pPuff: (g) => radial(g, [[0, 1], [0.55, 0.8], [1, 0]]),
  pSpark: (g) => radial(g, [[0, 1], [0.25, 0.75], [1, 0]]),
  pBit: (g) => { g.fillStyle = '#fff'; rr(g, 14, 22, 72, 56, 6); g.fill(); },
  pNote: (g) => note(g, '#fff'), pHeart: (g) => heart(g, '#fff'),
  pCoin: (g) => { g.fillStyle = '#fff'; circle(g, 50, 50, 42); g.fill(); g.strokeStyle = 'rgba(120,80,20,.6)'; g.lineWidth = 7; circle(g, 50, 50, 28); g.stroke(); },
  pLeaf: (g) => leaf(g, '#fff'), pStar: (g) => star(g, '#fff'),
  pDrop: (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(50, 8); g.quadraticCurveTo(86, 56, 50, 92); g.quadraticCurveTo(14, 56, 50, 8); g.fill(); },
  pRing: (g) => { g.strokeStyle = '#fff'; g.lineWidth = 9; circle(g, 50, 50, 40); g.stroke(); },
  pZ: (g) => text(g, 'Z', 92, '#fff'),
  pFeather: (g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(50, 50, 14, 42, 0.5, 0, 7); g.fill(); },
};
function radial(g: G, stops: readonly (readonly [number, number])[]): void { const r = g.createRadialGradient(50, 50, 1, 50, 50, 48); for (const [o, a] of stops) r.addColorStop(o, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, 100, 100); }
function circle(g: G, x: number, y: number, r: number): void { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }
function rr(g: G, x: number, y: number, w: number, h: number, r: number): void { g.beginPath(); g.roundRect(x, y, w, h, r); }
function line(g: G, a: number, b: number, c: number, d: number): void { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
function poly(g: G, p: readonly (readonly [number, number])[]): void { g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); }
function bars(g: G, c: string, b: readonly (readonly [number, number, number])[], h: number): void { g.fillStyle = c; for (const [x, y, w] of b) { rr(g, x, y, w, h, h / 2); g.fill(); } }
function text(g: G, s: string, size: number, c: string, y = 53): void { g.fillStyle = c; g.font = `900 ${size}px "Arial Black", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 50, y, 96); }
function arrow(g: G, c: string, up: boolean): void { g.strokeStyle = c; g.lineWidth = 14; g.lineCap = g.lineJoin = 'round'; const f = up ? -1 : 1; for (const o of [-14, 16]) { g.beginPath(); g.moveTo(22, 50 + o - f * 11); g.lineTo(50, 50 + o + f * 11); g.lineTo(78, 50 + o - f * 11); g.stroke(); } }
function formLines(g: G): void { g.fillStyle = BLUE; rr(g, 8, 7, 84, 15, 3); g.fill(); g.fillStyle = CREAM; rr(g, 13, 12, 36, 5, 2); g.fill(); bars(g, GREY, [[10, 31, 50], [10, 42, 76], [10, 53, 64], [10, 64, 34], [10, 75, 40]], 4.5); g.strokeStyle = GREY; g.lineWidth = 3; g.strokeRect(74, 29, 11, 9); g.strokeRect(56, 82, 34, 11); }
function stamp(g: G, x: number, y: number, r: number): void { g.save(); g.translate(x, y); g.rotate(-0.25); g.strokeStyle = RED; g.lineWidth = r * 0.2; circle(g, 0, 0, r); g.stroke(); g.lineWidth = r * 0.24; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-r * 0.45, 0); g.lineTo(-r * 0.1, r * 0.38); g.lineTo(r * 0.5, -r * 0.38); g.stroke(); g.restore(); }
function note(g: G, c: string): void { g.fillStyle = c; g.beginPath(); g.ellipse(32, 76, 15, 11, -0.3, 0, 7); g.fill(); g.beginPath(); g.ellipse(72, 68, 15, 11, -0.3, 0, 7); g.fill(); g.fillRect(40, 20, 7, 56); g.fillRect(80, 12, 7, 56); poly(g, [[40, 20], [87, 10], [87, 26], [40, 36]]); g.fill(); }
function bolt(g: G, c: string): void { g.fillStyle = c; g.strokeStyle = c; g.lineJoin = 'round'; g.lineWidth = 5; poly(g, [[58, 6], [20, 56], [46, 56], [38, 94], [80, 40], [53, 40]]); g.fill(); g.stroke(); }
function heart(g: G, c: string): void { g.fillStyle = c; g.beginPath(); g.moveTo(50, 88); g.bezierCurveTo(-6, 48, 14, 8, 50, 30); g.bezierCurveTo(86, 8, 106, 48, 50, 88); g.fill(); }
function star(g: G, c: string): void { g.fillStyle = c; g.strokeStyle = c; g.lineJoin = 'round'; g.lineWidth = 6; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 19 : 42; g.lineTo(50 + Math.cos(a) * r, 52 + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); }
function leaf(g: G, c: string): void { g.fillStyle = c; g.beginPath(); g.moveTo(14, 86); g.quadraticCurveTo(10, 16, 88, 12); g.quadraticCurveTo(86, 84, 14, 86); g.fill(); }
function badge(g: G, c: string): void { g.fillStyle = CREAM; g.beginPath(); g.moveTo(38, 80); g.lineTo(50, 99); g.lineTo(62, 80); g.fill(); circle(g, 50, 45, 43); g.fill(); g.fillStyle = c; circle(g, 50, 45, 37); g.fill(); }

let tex: THREE.CanvasTexture | null = null;
export function atlasTexture(): THREE.CanvasTexture {
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = c.height = N * PX;
  const g = c.getContext('2d')!;
  IDS.forEach((id, i) => {
    // Drawn on its own canvas so that 'destination-out' and clipping stay inside the cell.
    const o = document.createElement('canvas'); o.width = o.height = PX; const h = o.getContext('2d')!;
    h.translate(4, 4); h.scale((PX - 8) / 100, (PX - 8) / 100); DRAW[id](h);
    g.drawImage(o, (i % N) * PX, Math.floor(i / N) * PX);
  });
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.premultiplyAlpha = true;
  return tex;
}

let noise: THREE.DataTexture | null = null;
/** Tileable surface detail: R speckle, G wood grain (along u), B brushed, A soft blotches. */
export function detailTexture(): THREE.DataTexture {
  if (noise) return noise;
  const S = 256, d = new Uint8Array(S * S * 4), lat = new Float32Array(65536); let seed = 1234567;
  for (let i = 0; i < 65536; i++) { seed = (seed * 48271) % 2147483647; lat[i] = seed / 2147483647; }
  const vn = (x: number, y: number, px: number, py: number, o: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const L = (a: number, b: number) => lat[(((b % py) * 251 + (a % px)) * 7 + o * 9973) & 65535]!;
    const a = L(x0, y0), b = L(x0 + 1, y0), c = L(x0, y0 + 1), e = L(x0 + 1, y0 + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = (y * S + x) * 4;
    const blot = vn(u * 5, v * 5, 5, 5, 1) * 0.6 + vn(u * 11, v * 11, 11, 11, 2) * 0.4;
    let sp = vn(u * 48, v * 48, 48, 48, 3) * 0.5 + vn(u * 110, v * 110, 110, 110, 4) * 0.5; if (vn(u * 34, v * 34, 34, 34, 5) > 0.88) sp *= 0.4;
    const warp = vn(u * 3, v * 9, 3, 9, 6) * 2.2, gr = Math.abs(((v * 11 + warp) % 1) - 0.5) * 2, grain = gr * 0.55 + vn(u * 6, v * 90, 6, 90, 7) * 0.45;
    d[i] = sp * 255; d[i + 1] = grain * 255; d[i + 2] = vn(u * 4, v * 120, 4, 120, 8) * 255; d[i + 3] = blot * 255;
  }
  noise = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true; noise.anisotropy = 4; noise.needsUpdate = true;
  return noise;
}
