/**
 * The spiral itself: walls, cornices, parapets, ramp floor, and one architectural style per storey (as seen from the front).
 * Storey s spans the angles (2s-1) PI .. (2s+1) PI; styles change at the back, behind a buttress.
 */
import * as THREE from 'three';
import { rng } from '../kit';
import { C, type Layers, archFill, archFrame, frameAt, mix, polys, slab, sweep, wallShade, type Frame } from './build';
import { HALF, LANDING, OPENING, T_END, TAU, footDepth, rAt, yAt } from './maths';

export interface WindowSpot { m: THREE.Matrix4; tile: number }
export interface DrawerSpot { m: THREE.Matrix4; tone: number; moves: boolean }
export interface PlantSpot { m: THREE.Matrix4 }
export interface ClockSpot { m: THREE.Matrix4; phase: number }
export interface Spots { windows: WindowSpot[]; drawers: DrawerSpot[]; plants: PlantSpot[]; clocks: ClockSpot[]; banners: THREE.Matrix4[]; flags: THREE.Matrix4[]; chimneys: THREE.Vector3[] }

const S = THREE.MathUtils.smoothstep;
/** Signed angle from the front, -PI .. PI. */
const front = (t: number): number => { const p = ((t % TAU) + TAU) % TAU; return p > Math.PI ? p - TAU : p; };
const WALL = [C.wallLo, C.wall, mix(C.wall, C.sage, 0.62), C.wall, mix(C.wall, C.terra, 0.5), C.wallHi, mix(C.wall, C.terra, 0.68), mix(C.wall, C.blueHi, 0.35), C.wall];
const BAND = [C.terra, C.terra, C.sageLo, C.terra, C.blue, C.terra, C.sageLo, C.blue, C.blue];

export function buildFacade(L: Layers): Spots {
  const out: Spots = { windows: [], drawers: [], plants: [], clocks: [], banners: [], flags: [], chimneys: [] };
  const r = rng(4711), big = (y: number) => L.big(y);

  // ----- wall, cornice, parapet and floor in one sweep
  const top = T_END + 5.75; // from here on the drum of the crown is the wall
  sweep(big, OPENING, top, 2.6, (t) => {
    const yb = t < TAU ? 0 : yAt(t - TAU), yt = yAt(t), h = yt - yb, k = Math.min(1, h / 9), R = rAt(t) + HALF, s = Math.round(t / TAU), w = WALL[s]!, foot = t < TAU ? footDepth(t) : 1.5 * (1 - S(t, T_END + 4.6, top)), inner = R - 5.5 - 0.9 * S(t, T_END - 3, T_END - 1) * (1 - S(t, T_END, T_END + 0.1));
    const pl = Math.min(1.2, h * 0.3), cor = Math.min(2.7, h * 0.3), low = mix(w, C.dark, 0.6), a = mix(w, C.dark, 0.18), band = BAND[s]!, pk = S(t, OPENING, OPENING + 0.1), ph = 0.25 + 0.5 * pk;
    const wallLow = yb + pl + 0.2 * k, wallTop = yt - cor;
    return [
      [R + foot, yb, C.dark], [R + foot, yb + pl, C.wallLo], [R + foot - 0.25 * k, wallLow, C.wallHi], [R, wallLow, low],
      [R, wallLow + (wallTop - wallLow) * 0.33, w], [R, wallLow + (wallTop - wallLow) * 0.72, a], [R, wallTop, low],
      [R + 1.05 * k, wallTop + 0.7 * k, mix(C.wallLo, C.dark, 0.4)], [R + 1.05 * k, yt - cor * 0.42, C.wall], [R + 0.8 * k + 0.02, yt - cor * 0.42 + 0.02, C.wallHi],
      [R + 0.8 * k + 0.02, yt - 0.35 * k, band], [R + 0.95 * k + 0.05, yt - 0.33 * k, band], [R + 0.95 * k + 0.05, yt - 0.33 * k, C.wall], // same spot twice: a hard colour edge
      [R + 0.95 * k + 0.05, yt + ph - 0.1, C.wallHi], [R + 0.82 * k + 0.08, yt + ph, C.wallHi], [R + 0.16, yt + ph, C.wallHi], [R + 0.03, yt + ph - 0.12, C.wallHi], [R + 0.03, yt, C.wallLo],
      [R - 0.5, yt, mix(C.sage, C.wallLo, 0.35)], [R - 0.52, yt, C.floor], [R - 2.5, yt, C.floor], [R - 4.1, yt, C.floorLo], [inner, yt, mix(C.floorLo, C.dark, 0.6)],
    ];
  }, 24);
  // brass handrail on the parapet, broken by posts
  sweep(() => L.metal, OPENING + 0.05, T_END + LANDING, 3, (t) => { const R = rAt(t) + HALF + 0.34, y = yAt(t) + 0.98; return [[R - 0.07, y - 0.07, C.brass], [R + 0.07, y - 0.07, C.brass], [R + 0.07, y + 0.07, C.brass], [R - 0.07, y + 0.07, C.brassHi], [R - 0.07, y - 0.07, C.brass]]; });
  // floor between the opening and the first parapet
  sweep(big, -0.02, OPENING, 2, (t) => { const R = rAt(Math.max(0, t)) + HALF, y = yAt(Math.max(0, t)); return [[R + 0.8, -0.05, C.floor], [R, y + 0.02, C.floor], [R - 5.5, y + 0.02, C.floorLo]]; });

  // ----- storeys
  const window = (f: Frame, x: number, y: number, z: number, sx: number, sy: number, lit = 0.42): void => { out.windows.push({ m: f.put(x, y, z, 0, 0, 0, sx, sy, 1), tile: r() < lit ? 4 + Math.floor(r() * 4) : Math.floor(r() * 4) }); };
  const pilaster = (t: number, w: number, d: number, color: THREE.Color): void => {
    const f = frameAt(t), y0 = f.yb + 0.9, h = f.yt - 2.4 - y0; if (h < 2) return;
    big(f.yb).add(slab(w, h, d), wallShade(color, f.yb, f.yt), f.put(0, y0, 0));
    big(f.yb).add(slab(w + 0.5, 0.7, d + 0.22), C.wallHi, f.put(0, y0 + h - 0.7, 0));
  };
  const arch = (f: Frame, x: number, y: number, w: number, h: number, th: number, d: number, frame: THREE.Color, lit: number): void => {
    const lo = mix(C.blueDark, C.warm, lit * 0.75), hi = mix(C.blueDark, C.ink, 0.3), c = new THREE.Color();
    big(f.yb).add(archFrame(w, h, th, d), wallShade(frame, f.yb, f.yt), f.put(x, y, 0));
    L.detail.add(archFill(w, h, 0.05), (p) => c.copy(lo).lerp(hi, S(p.y, y, y + h * 0.75)), f.put(x, y, 0));
  };
  const balcony = (f: Frame, x: number, y: number, w: number, awn: THREE.Color): void => {
    const G = big(f.yb), sh = wallShade(C.wallHi, f.yb, f.yt);
    G.add(slab(w, 0.45, 1.9, 0.2), sh, f.put(x, y - 0.45, 0)); G.add(slab(w, 0.8, 0.2, 0.05), sh, f.put(x, y, 1.65));
    for (const sx of [-1, 1]) { G.add(slab(0.2, 0.8, 1.7, 0.05), sh, f.put(x + sx * (w / 2 - 0.1), y, 0)); L.detail.add(slab(0.35, 0.9, 1.1, 0.1), C.terraLo, f.put(x + sx * w * 0.32, y - 1.3, 0)); }
    const n = 6, aw = (w + 0.2) / n; // striped awning: sloped top and a hanging valance per stripe
    for (let i = 0; i < n; i++) {
      const x0 = -aw / 2, x1 = aw / 2;
      L.detail.add(polys([[[x0, 0.95, 0], [x0, 0, 2.1], [x1, 0, 2.1], [x1, 0.95, 0]], [[x0, 0, 2.1], [x0, -0.42, 2.1], [x1, -0.42, 2.1], [x1, 0, 2.1]], [[x0, 0.9, 0], [x1, 0.9, 0], [x1, -0.05, 2.08], [x0, -0.05, 2.08]]]), i % 2 ? C.paper : awn, f.put(x - w / 2 - 0.1 + aw * (i + 0.5), y + 3.3, 0));
    }
    window(f, x, y + 0.1, 0, 1.15, 0.95, 0.5);
    for (const px of [-0.36, -0.12, 0.14, 0.38]) if (r() < 0.8) out.plants.push({ m: f.put(x + px * w, y + 0.7, 1.45, r() * 6, 0, 0, 0.6 + r() * 0.45) });
  };
  const oriel = (f: Frame, y: number, h: number, w: number, roof: THREE.Color): void => {
    const G = big(f.yb), sh = wallShade(C.wallHi, f.yb, f.yt), d = 2.1;
    G.add(slab(w, h, d, 0.7), sh, f.put(0, y, 0)); G.add(slab(w + 0.5, 0.5, d + 0.25, 0.7), roof, f.put(0, y + h, 0)); G.add(slab(w - 0.5, 0.9, d - 0.6, 0.6), roof, f.put(0, y + h + 0.5, 0));
    G.add(slab(w - 0.6, 0.6, d - 0.5, 0.5), C.wall, f.put(0, y - 0.6, 0)); G.add(slab(w - 1.6, 0.8, d - 1.1, 0.4), C.terra, f.put(0, y - 1.4, 0));
    L.detail.add(slab(w + 0.12, 0.35, d + 0.08, 0.7), C.terra, f.put(0, y + h * 0.48, 0));
    for (let i = 0; i < 2; i++) out.windows.push({ m: (f.put(0, y + 0.5 + i * h * 0.5, d - 0.01, 0, 0, 0, 0.95, h * 0.125, 0.5)), tile: r() < 0.7 ? 4 + Math.floor(r() * 4) : 1 });
  };
  const clock = (f: Frame, x: number, y: number, z: number, d: number): void => { out.clocks.push({ m: f.put(x, y, z, 0, 0, 0, d, d, 1), phase: r() }); };
  const banner = (f: Frame, x: number, w: number, y1: number, y0: number): void => { out.banners.push(f.put(x, y1, 1.42, 0, 0, 0, w, y1 - y0, 1)); L.metal.add(new THREE.CylinderGeometry(0.12, 0.12, w + 0.7, 6), C.brass, f.put(x, y1, 1.42, 0, 0, Math.PI / 2)); };

  const PITCHES = [6.2, 10.6, 5.6, 8.9, 5.8, 3.5, 4.5, 3.9, 5];
  for (let s = 0; s <= 8; s++) {
    const a = Math.max(OPENING + 0.02, (2 * s - 1) * Math.PI), b = Math.min(top, (2 * s + 1) * Math.PI), len = (b - a) * (rAt((a + b) / 2) + HALF);
    let n = Math.max(3, Math.round(len / PITCHES[s]!)); if (n % 2 === 0) n++;
    const dt = (b - a) / n;
    if (s > 0 && s < 8) { const f = frameAt(b); big(f.yb).add(slab(5, f.yt - f.yb + 0.9, 1.5, 0.4), wallShade(C.wall, f.yb, f.yt + 30), f.put(0, f.yb, 0)); big(f.yb).add(slab(3.2, 1.2, 1.2, 0.3), BAND[s]!, f.put(0, f.yt + 0.9, 0.2)); }
    for (let i = 0; i < n; i++) {
      const f = frameAt(a + (i + 0.5) * dt), phi = front(f.t), xm = -phi * f.R, w = dt * f.R, h = f.yt - f.yb, edge = a + i * dt, mid = i - (n - 1) / 2, ax = Math.abs(xm);
      if (s === 0) { pilaster(edge, 1, 0.55, C.wall); if (h > 5) arch(f, 0, f.yb + 1.2, 3, h - 4, 0.5, 0.6, C.wallHi, 0.25); }
      else if (s === 1) {
        const ah = Math.min(11.2, h - 5.6); pilaster(edge, 1.9, 1.15, C.wall);
        if (ax < 8 || ah < 3) continue;
        const aw = Math.min(6.4, ah * 0.75); arch(f, 0, f.yb + 1.3, aw, ah, 0.85, 1.0, C.wallHi, 0.42);
        const y = f.yb + 1.3, G = L.detail;
        for (const x of [-0.17, 0.17]) G.add(slab(0.28, ah * 0.9, 0.4, 0.05), C.terraLo, f.put(x * aw, y, 0.05));
        for (const k of [0.34, 0.62]) G.add(slab(aw, 0.35, 0.5, 0.05), C.terraLo, f.put(0, y + ah * k, 0.05));
        L.low.add(slab(1.3, 1.7, 1.35, 0.15), C.terra, f.put(0, y + ah - 0.45, 0));
      } else if (s === 2) {
        pilaster(edge, 1.25, 0.85, C.wallHi);
        if (ax < 15) continue;
        if (Math.abs(mid) === 4) { banner(f, 0, 4.4, f.yt - 1.5, f.yb + 3.6); continue; }
        if (mid % 4 === 0) oriel(f, f.yb + 6, 8, 3.9, C.sage);
        else { for (const y of [2.4, 6.6, 10.6]) window(f, 0, f.yb + y, 0, 1.3, y === 10.6 ? 0.85 : 1); if (mid % 4 === 2) L.detail.add(slab(3.4, 0.5, 0.5), C.sage, f.put(0, f.yb + 9.9, 0)); }
      } else if (s === 3) {
        pilaster(edge, 1.1, 1.2, C.wallHi);
        if (mid === 0) { arch(f, 0, f.yb + 1.3, 5, 6, 0.6, 0.9, C.terraHi, 0.7); clock(f, 0, f.yb + 11.4, 0.5, 6.2); continue; }
        if (Math.abs(mid) % 4 === 3) { for (const x of [-2.4, 2.4]) for (const y of [2.4, 7, 11]) window(f, x, f.yb + y, 0, 0.85, 0.95); banner(f, 0, 3.4, f.yt - 1.6, f.yb + 4.2); continue; }
        const dw = (w - 1.7) / 7, G = big(f.yb);
        G.add(slab(w - 1.2, 0.5, 1.0), C.sageLo, f.put(0, f.yb + 7.75, 0));
        for (let k = 0; k < 2; k++) out.drawers.push({ m: f.put(0, f.yb + 1.55 + k * 6.75, 0, 0, 0, 0, dw, 1.26, 1), tone: Math.floor(r() * 4), moves: k === 1 && r() < 0.6 && Math.abs(phi) < 2 });
      } else if (s === 4) {
        pilaster(edge, 1, 0.7, C.wallHi);
        if (mid === 0) { oriel(f, f.yb + 5, 8.6, 4.4, C.terra); continue; }
        const odd = Math.abs(mid) % 2 === 1;
        if (odd) { balcony(f, 0, f.yb + 4.6, 4.2, Math.abs(mid) % 4 === 1 ? C.terra : C.sage); window(f, 0, f.yb + 10.6, 0, 1.25, 0.9); }
        else { window(f, 0, f.yb + 2.2, 0, 1.25, 0.9); balcony(f, 0, f.yb + 9, 4.2, C.blueHi); }
      } else if (s === 5) {
        const flag = Math.abs(mid) % 6 === 3;
        pilaster(edge, 0.75, 1.35, C.wallHi);
        if (mid === 0) clock(f, 0, f.yb + 12, 1.4, 3.6);
        if (flag) banner(f, 0, 3.1, f.yt - 1.6, f.yb + 4.4);
        else { window(f, 0, f.yb + 2.2, 0, 0.85, 1.7); window(f, 0, f.yb + 8.9, 0, 0.85, mid === 0 ? 0.3 : 1.5); L.detail.add(slab(w - 0.8, 1, 0.3), C.terra, f.put(0, f.yb + 7.6, 0)); }
      } else if (s === 6) {
        pilaster(edge, 0.9, 1.05, C.wallHi);
        arch(f, 0, f.yb + 1.35, 2.5, 7.4, 0.4, 0.75, C.terraHi, 0.75);
        L.detail.add(slab(w - 0.9, 0.5, 0.7), C.sage, f.put(0, f.yb + 10, 0));
        window(f, 0, f.yb + 11, 0, 0.95, 0.75, 0.6);
      } else if (s === 7) {
        pilaster(edge, 0.8, 0.95, C.wallHi);
        if (Math.abs(mid) === 1 || Math.abs(mid) === 5) banner(f, 0, 2.5, f.yt - 1.4, f.yb + 3.4);
        else if (h > 13) arch(f, 0, f.yb + 2, 2.2, 11, 0.35, 0.7, C.wallHi, 0.8);
        else if (h > 6) window(f, 0, f.yb + 2, 0, 0.8, 0.9);
      }
    }
  }

  // ----- corbelled corner turrets with pointed roofs: they break the outline of the terraces
  const turrets: [number, number][] = [[1, -1.35], [2, 0.85], [2, -1.25], [2, 2.6], [3, 1.35], [3, -0.8], [4, 0.62], [4, -1.5], [5, 1.5], [5, -0.75], [5, 3.0], [6, 0.9], [6, -1.4], [6, -2.6]];
  turrets.forEach(([s, p], i) => {
    const f = frameAt(s * TAU + p), G = big(f.yt), y = f.yt, roof = i % 3 === 0 ? C.sage : i % 3 === 1 ? C.terra : C.blue, sh = wallShade(C.wallHi, y - 6, y + 40), z = 1.95, q = 1.75;
    const cyl = (a: number, b: number, h: number, y0: number, c: THREE.Color | ReturnType<typeof wallShade>) => G.add(new THREE.CylinderGeometry(a, b, h, 12), c, f.put(0, y0 + h / 2, z));
    cyl(q, 0.5, 2.6, y - 4.4, C.wallLo); cyl(q, q, 5.6, y - 1.8, sh); cyl(q + 0.3, q + 0.3, 0.45, y + 3.6, C.wallHi); cyl(q + 0.08, q + 0.08, 0.5, y - 1.7, BAND[s]!);
    G.add(new THREE.ConeGeometry(q + 0.55, 3.6, 12), roof, f.put(0, y + 5.8, z)); L.metal.add(new THREE.SphereGeometry(0.28, 8, 6), C.brassHi, f.put(0, y + 7.8, z));
    for (const a of [-0.9, 0, 0.9]) out.windows.push({ m: f.put(Math.sin(a) * (q - 0.02), y + 0.9, z + Math.cos(a) * (q - 0.02), a, 0, 0, 0.42, 0.6, 0.35), tile: 4 + (i % 4) });
    if (i % 2 === 0) { L.metal.add(new THREE.CylinderGeometry(0.06, 0.06, 3, 5), C.brass, f.put(0, y + 9, z)); out.flags.push(f.put(0, y + 9.4, z, 0, 0, 0, 2.4, 1.3, 1)); }
  });

  // ----- chimneys: terracotta pipes that climb the wall and end above the parapet
  const pipes: [number, number][] = [[2, 0.55], [3, -1.15], [3, 0.95], [4, 1.1], [5, -1.2], [5, 0.55], [6, -0.75], [6, 1.5]];
  for (const [s, p] of pipes) for (const [dx, up] of [[0, 5.2], [1.5, 3.6]] as const) {
    const f = frameAt(s * TAU + p), G = big(f.yb), y0 = f.yb + 6, y1 = f.yt + up, z = 1.75, x = dx - 0.75;
    G.add(new THREE.CylinderGeometry(0.55, 0.55, y1 - y0, 9), wallShade(C.terra, f.yb + 4, f.yt + 40), f.put(x, (y0 + y1) / 2, z)); G.add(new THREE.CylinderGeometry(0.75, 0.75, 0.6, 9), C.wallHi, f.put(x, y1, z)); G.add(new THREE.CylinderGeometry(0.55, 0.15, 1.1, 9), C.terraLo, f.put(x, y0 - 0.5, z - 0.2));
    for (let y = y0 + 1.5; y < y1 - 1; y += 3.4) G.add(new THREE.CylinderGeometry(0.68, 0.68, 0.35, 9), C.terraLo, f.put(x, y, z));
    if (dx === 0) out.chimneys.push(new THREE.Vector3().setFromMatrixPosition(f.put(x, y1 + 0.4, z)));
  }

  // ----- lanterns along the parapet
  for (let t = 0.25; t < T_END; t += 9 / rAt(t)) {
    const f = frameAt(t); L.detail.add(slab(0.5, 0.5, 0.5, 0.1), C.wallHi, f.put(0, f.yt + 0.74, 0.25));
    L.metal.add(new THREE.CylinderGeometry(0.06, 0.09, 1.5, 5), C.brass, f.put(0, f.yt + 1.9, 0.5)); L.glow.add(new THREE.OctahedronGeometry(0.32, 1), C.warm, f.put(0, f.yt + 2.8, 0.5));
  }
  return out;
}
