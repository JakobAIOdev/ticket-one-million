/**
 * Geometry of the finale: the flying booth "Counter 1", its balloons, props and signs. Built once, merged by material.
 * Kiosk space: origin on the ground below the booth, +Z towards the player, floor at FLOOR.
 */
import * as THREE from 'three';
import { register, t } from '@/shared/i18n';
import { PAL, tint } from '@/shared/render';
import { GeoBuilder, bevelBox, canvasTexture, groundShade, rng, surface, xf } from '@/world/kit';
import { createPersonGeometry, randomLook, type PersonLook } from './person';

register('en', {
  'finale.sign.counter': 'COUNTER 1',
  'finale.sign.back': 'BACK IN|5 MINUTES',
  'finale.sign.open': 'YES,|REALLY OPEN',
  'finale.sign.next': 'NEXT,|PLEASE.',
  'finale.sign.serving': 'NOW SERVING',
  'finale.sign.ticket': 'YOUR NUMBER',
  'finale.sign.form': 'FORM',
  'finale.sign.missing': 'MISSING',
  'finale.sign.stamp': 'DONE',
  'finale.sign.ok': 'OK',
});

export const FLOOR = 3.9;
export const BASKET = { x: 1.72, z: 2.45 } as const;
export const RAIL = { x: -3.15, y: 4.62, z: 0.8 } as const;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mul = (...m: THREE.Matrix4[]) => m.reduce((a, b) => new THREE.Matrix4().multiplyMatrices(a, b));
const ball = (r: number, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
/** Thin rod between two points. */
function rod(b: GeoBuilder, from: THREE.Vector3, to: THREE.Vector3, r: number, color: number | THREE.Color, seg = 6): void {
  const d = to.clone().sub(from), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
  b.add(g, color, new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)));
}

// ---------- signs ----------
type Cell = readonly [number, number, number, number];
const CELLS = { counter: [0, 0, 1024, 210], flipA: [0, 220, 500, 230], flipB: [512, 220, 500, 230], serving: [0, 460, 640, 150], ticket: [660, 460, 240, 330], outline: [0, 620, 300, 400], form: [320, 620, 300, 400] } as const satisfies Record<string, Cell>;
const FONT = 'ui-rounded, "Trebuchet MS", system-ui, sans-serif';
export interface SignState { a: string; b: string; serving: string; stamps: number }
export interface Signs { material: THREE.MeshStandardMaterial; gold: THREE.MeshStandardMaterial; state: SignState; redraw(): void; dispose(): void }
export function createSigns(): Signs {
  const state: SignState = { a: 'finale.sign.back', b: 'finale.sign.open', serving: '1,000,000', stamps: 0 };
  const draw = (g: CanvasRenderingContext2D) => {
    g.clearRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const at = (c: Cell, f: (w: number, h: number) => void) => { g.save(); g.translate(c[0], c[1]); g.beginPath(); g.rect(0, 0, c[2], c[3]); g.clip(); f(c[2], c[3]); g.restore(); };
    const plate = (w: number, h: number, r: number, inset: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.roundRect(inset, inset, w - inset * 2, h - inset * 2, r); g.fill(); };
    const text = (s: string, x: number, y: number, size: number, max: number, color: string) => { g.font = `900 ${size}px ${FONT}`; const m = g.measureText(s).width; if (m > max) g.font = `900 ${Math.floor((size * max) / m)}px ${FONT}`; g.fillStyle = color; g.fillText(s, x, y); };
    at(CELLS.counter, (w, h) => { plate(w, h, 40, 2, '#d9a63a'); plate(w, h, 30, 16, '#1f3758'); plate(w, h, 26, 22, '#2f5488'); text(t('finale.sign.counter'), w / 2, h / 2 + 8, 146, w - 130, '#fbf0d2'); });
    for (const [cell, key] of [[CELLS.flipA, state.a], [CELLS.flipB, state.b]] as const) at(cell, (w, h) => {
      const next = key === 'finale.sign.next'; plate(w, h, 28, 2, '#9a6236'); plate(w, h, 20, 14, next ? '#c9714a' : '#fbf3df');
      t(key).split('|').forEach((s, i, all) => text(s, w / 2, h / 2 + 5 + (i - (all.length - 1) / 2) * 82, 80, w - 70, next ? '#fdf3dc' : '#8c3f25'));
    });
    at(CELLS.serving, (w, h) => { plate(w, h, 24, 2, '#d9a63a'); plate(w, h, 16, 12, '#2b2a33'); text(t('finale.sign.serving'), w / 2, 38, 34, w - 60, '#d9a63a'); text(state.serving, w / 2, 97, 82, w - 60, '#ffe7b0'); });
    at(CELLS.ticket, (w, h) => {
      plate(w, h, 18, 2, '#fbf3df'); g.fillStyle = '#c9714a'; g.fillRect(2, 24, w - 4, 62); text(t('finale.sign.ticket'), w / 2, 56, 30, w - 24, '#fbf3df');
      text('1,000,', w / 2, 146, 74, w - 24, '#2b2a33'); text('001', w / 2, 226, 96, w - 24, '#2b2a33'); g.strokeStyle = '#c4b08a'; g.lineWidth = 5; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(8, 288); g.lineTo(w - 8, 288); g.stroke(); g.setLineDash([]);
    });
    at(CELLS.outline, (w, h) => { // a frame of paper with nothing in it
      plate(w, h, 24, 2, '#fbf3df'); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.roundRect(44, 108, w - 88, h - 206, 14); g.fill(); g.globalCompositeOperation = 'source-over';
      g.strokeStyle = '#c8372d'; g.lineWidth = 8; g.setLineDash([22, 16]); g.beginPath(); g.roundRect(32, 96, w - 64, h - 182, 20); g.stroke(); g.setLineDash([]);
      text(`${t('finale.sign.form')} 27B`, w / 2, 54, 56, w - 40, '#2b2a33'); text(t('finale.sign.missing'), w / 2, h - 42, 46, w - 50, '#c8372d');
    });
    at(CELLS.form, (w, h) => {
      const k = g.createLinearGradient(0, 0, w, h); k.addColorStop(0, '#ffdc6a'); k.addColorStop(0.45, '#f5bd2c'); k.addColorStop(0.55, '#ffe89a'); k.addColorStop(1, '#dd9a1c'); g.fillStyle = k; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 18); g.fill();
      g.strokeStyle = '#8a5a12'; g.lineWidth = 6; g.beginPath(); g.roundRect(16, 16, w - 32, h - 32, 10); g.stroke();
      text(t('finale.sign.form'), w / 2, 58, 40, 200, '#6b3f0c'); text('27B', w / 2, 128, 104, 230, '#5a3208'); g.fillStyle = '#a8701a'; for (let i = 0; i < 4; i++) g.fillRect(44, 200 + i * 26, i === 3 ? 110 : w - 88, 9);
      const stamp = (x: number, y: number, r: number, rot: number, s: string, c: string) => { g.save(); g.translate(x, y); g.rotate(rot); g.strokeStyle = c; g.lineWidth = r * 0.13; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.lineWidth = r * 0.05; g.beginPath(); g.arc(0, 0, r * 0.8, 0, 7); g.stroke(); text(s, 0, r * 0.05, r * 0.72, r * 1.4, c); g.restore(); };
      if (state.stamps > 0) stamp(78, 338, 40, -0.2, t('finale.sign.ok'), '#1f3758');
      if (state.stamps > 1) stamp(196, 282, 86, -0.32, t('finale.sign.stamp'), '#b52a20');
    });
  };
  const tex = canvasTexture(1024, 1024, draw), g2 = (tex.image as HTMLCanvasElement).getContext('2d')!;
  const material = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16, side: THREE.DoubleSide });
  const gold = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.32, metalness: 0.35, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.32, side: THREE.DoubleSide });
  return { material, gold, state, redraw() { draw(g2); tex.needsUpdate = true; }, dispose() { material.dispose(); gold.dispose(); tex.dispose(); } };
}
/** Textured quads from the sign atlas, merged into one geometry. */
export function quads(list: [keyof typeof CELLS, number, number, THREE.Matrix4][]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], v = V(0, 0, 0), n = new THREE.Matrix3();
  for (const [name, w, h, m] of list) {
    const c = CELLS[name], b = pos.length / 3; n.getNormalMatrix(m);
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      v.set((x - 0.5) * w, (y - 0.5) * h, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.set(0, 0, 1).applyMatrix3(n).normalize(); nor.push(v.x, v.y, v.z);
      uv.push((c[0] + x * c[2]) / 1024, 1 - (c[1] + (1 - y) * c[3]) / 1024);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

// ---------- the booth ----------
export function kioskConcrete(): THREE.BufferGeometry {
  const b = new GeoBuilder(), C = PAL.concrete, under = groundShade(C, 3.3, 4.1, 0.28), tx = tint(PAL.terracotta, 0.08);
  b.box(2.1, 0.2, 1.5, under, 0, 3.42, 0, 0, 0.05).box(2.8, 0.2, 2.1, under, 0, 3.58, 0, 0, 0.05).box(3.5, 0.26, 2.8, under, 0, FLOOR - 0.13, 0, 0, 0.07);
  b.box(3.44, 0.5, 0.16, C, 0, FLOOR + 0.22, 1.32); for (let i = 0; i < 15; i++) b.box(0.13, 0.42, 0.08, under, -1.54 + i * 0.22, FLOOR + 0.2, 1.42, 0, 0.03);
  b.box(0.16, 0.5, 2.7, C, 1.66, FLOOR + 0.22, 0).box(0.16, 0.5, 0.8, C, -1.66, FLOOR + 0.22, 0.95).box(0.16, 2.5, 0.7, C, -1.66, 5.15, -1.0).box(0.16, 2.5, 0.7, C, 1.66, 5.15, -1.0);
  b.box(3.44, 2.5, 0.18, C, 0, 5.15, -1.3);
  for (const s of [1, -1]) { b.box(0.44, 2.5, 0.34, C, s * 1.52, 5.15, 1.24, 0, 0.07); b.box(0.52, 0.16, 0.42, tx, s * 1.52, 6.28, 1.24, 0, 0.05); }
  b.box(4.1, 0.3, 3.4, C, 0, 6.5, 0.05, 0, 0.09).box(3.4, 0.28, 2.7, tx, 0, 6.78, 0, 0, 0.08).box(2.4, 0.26, 1.9, C, 0, 7.04, 0, 0, 0.08).box(1.3, 0.24, 1.1, C, 0, 7.28, 0, 0, 0.08);
  // balcony on the west side
  b.box(1.6, 0.18, 1.6, under, -2.45, FLOOR - 0.04, 0.2, 0, 0.05).box(1.1, 0.2, 1.1, under, -2.2, FLOOR - 0.2, 0.2, 0, 0.06);
  return b.build();
}
export function kioskBrass(): THREE.BufferGeometry {
  const b = new GeoBuilder(), B = PAL.brass, D = tint(PAL.brass, -0.25);
  b.box(4.16, 0.06, 0.06, B, 0, 6.37, 1.73, 0, 0.02).box(0.06, 0.06, 3.4, B, 2.05, 6.37, 0.05, 0, 0.02).box(0.06, 0.06, 3.4, B, -2.05, 6.37, 0.05, 0, 0.02);
  b.box(3.56, 0.07, 0.07, B, 0, FLOOR - 0.02, 1.4, 0, 0.02);
  b.add(new THREE.TorusGeometry(0.42, 0.06, 6, 18), B, xf(0, 7.46, 0, 0, Math.PI / 2)); b.cyl(0.1, 0.16, 0.3, B, 0, 7.5, 0, 10);
  b.box(2.96, 0.05, 0.09, D, 0, 6.94, 1.89, 0, 0.02);
  // lip of the sloping desk
  b.add(bevelBox(2.72, 0.09, 0.07, 0.025), B, xf(0, 4.26, 2.1, 0, 0.24));
  // crane arm with pulley for the basket
  rod(b, V(BASKET.x, 6.3, 1.1), V(BASKET.x, 6.3, 2.51), 0.035, B, 8); rod(b, V(BASKET.x, 6.02, 1.5), V(BASKET.x, 6.28, 2.1), 0.022, D);
  b.add(new THREE.TorusGeometry(0.09, 0.03, 6, 12), D, xf(BASKET.x, 6.2, 2.45, Math.PI / 2));
  // balcony rail
  const P = [V(-1.85, 0, 0.92), V(-3.18, 0, 0.92), V(-3.18, 0, -0.52), V(-1.85, 0, -0.52)];
  P.forEach((p, i) => { rod(b, V(p.x, FLOOR, p.z), V(p.x, 4.62, p.z), 0.025, B); b.add(ball(0.05, 8, 6), B, xf(p.x, 4.65, p.z)); const q = P[i + 1]; if (q) { rod(b, V(p.x, 4.6, p.z), V(q.x, 4.6, q.z), 0.022, B); rod(b, V(p.x, 4.26, p.z), V(q.x, 4.26, q.z), 0.014, B); } });
  // counter bell
  b.add(new THREE.SphereGeometry(0.1, 14, 7, 0, 7, 0, Math.PI / 2), B, xf(0.42, 4.53, 1.36)); b.cyl(0.12, 0.13, 0.03, D, 0.42, 4.515, 1.36, 14).cyl(0.018, 0.018, 0.05, D, 0.42, 4.645, 1.36, 6);
  // kettle
  b.add(ball(0.15, 14, 9), tint(PAL.brass, 0.1), xf(-1.05, 4.62, 1.22, 0, 0, 0, 1, 0.82, 1)); b.add(new THREE.TorusGeometry(0.12, 0.017, 5, 12, Math.PI), D, xf(-1.05, 4.72, 1.22)); rod(b, V(-0.94, 4.62, 1.22), V(-0.82, 4.74, 1.24), 0.024, B); b.add(ball(0.03, 6, 5), D, xf(-1.05, 4.76, 1.22));
  // flag poles
  for (const s of [1, -1]) { rod(b, V(s * 1.95, 6.55, 1.45), V(s * 3.0, 7.85, 1.6), 0.03, B); b.add(ball(0.07, 8, 6), B, xf(s * 3.0, 7.88, 1.6)); }
  // lamp under the booth
  b.add(new THREE.CylinderGeometry(0.1, 0.27, 0.24, 14), B, xf(0, 3.36, 1.62, 0, -0.45)); rod(b, V(0, 3.66, 1.35), V(0, 3.44, 1.58), 0.03, D);
  b.add(new THREE.CylinderGeometry(0.1, 0.24, 0.1, 16, 1, true), B, xf(0, 6.29, 0.45)); b.add(new THREE.TorusGeometry(0.24, 0.02, 5, 18), B, xf(0, 6.24, 0.45, 0, Math.PI / 2));
  // hooks for the little stamps and chains of the flip sign
  rod(b, V(1.36, 5.62, 1.45), V(1.7, 5.62, 1.45), 0.014, D); for (const x of [-1.2, -0.44]) rod(b, V(x, 6.36, 1.62), V(x, 6.18, 1.62), 0.01, D, 4);
  return b.build();
}
function flowerBox(b: GeoBuilder, x: number, y: number, z: number, w: number, seed: number): void {
  const r = rng(seed); b.box(w, 0.2, 0.26, tint(PAL.terracotta, -0.1), x, y, z, 0, 0.04).box(w + 0.05, 0.05, 0.3, PAL.terracotta, x, y + 0.1, z, 0, 0.02);
  const bloom = [0xd8483a, 0xe0655c, 0xe98a86];
  for (let i = 0; i < Math.round(w * 13); i++) b.add(ball(0.085, 6, 4), i % 3 ? PAL.leafDark : PAL.leaf, xf(x + (r() - 0.5) * w, y + 0.13 + r() * 0.09, z + (r() - 0.5) * 0.26 + 0.03, r() * 3, 0, 0, 1.1, 0.7, 1));
  for (let i = 0; i < Math.round(w * 8); i++) { const px = x + (r() - 0.5) * w, py = y + 0.26 + r() * 0.12, pz = z + (r() - 0.4) * 0.26, c = bloom[Math.floor(r() * 3)]!; b.add(ball(0.055 + r() * 0.03, 7, 5), c, xf(px, py, pz)); }
}
export function kioskMatte(): THREE.BufferGeometry {
  const b = new GeoBuilder(), blue = tint(PAL.officeBlue, 0.22), W = PAL.wood;
  b.box(3.16, 2.3, 0.05, blue, 0, 5.16, -1.19, 0, 0.01).box(0.05, 2.3, 0.7, blue, 1.56, 5.16, -0.95, 0, 0.01).box(0.05, 2.3, 0.7, blue, -1.56, 5.16, -0.95, 0, 0.01);
  // pigeonholes with files
  const r = rng(91), files = [PAL.terracotta, PAL.paper, PAL.sage, PAL.brass, PAL.stampRed, 0xefe3c4];
  for (let j = 0; j < 4; j++) b.box(2.7, 0.05, 0.3, W, 0, 5.2 + j * 0.34, -1.02, 0, 0.015);
  for (let i = 0; i <= 6; i++) b.box(0.05, 1.06, 0.3, W, -1.33 + i * 0.443, 5.71, -1.02, 0, 0.015);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { let x = -1.27 + i * 0.443; const end = x + 0.34; while (x < end - 0.03) { const w = 0.05 + r() * 0.05, h = 0.19 + r() * 0.08; if (r() > 0.12) b.box(w, h, 0.22, files[Math.floor(r() * files.length)]!, x + w / 2, 5.23 + j * 0.34 + h / 2, -0.98, 0, 0.012); x += w + 0.006; } }
  // shelf and sloping desk
  b.box(2.66, 0.08, 0.5, W, 0, 4.46, 1.28, 0, 0.025); b.add(bevelBox(2.66, 0.07, 0.68, 0.025), tint(W, 0.08), xf(0, 4.355, 1.79, 0, 0.24)); b.add(bevelBox(1.0, 0.02, 0.5, 0.008), PAL.sage, xf(0, 4.4, 1.79, 0, 0.24));
  for (const x of [-1.2, 1.2]) b.add(bevelBox(0.1, 0.09, 0.62, 0.02), PAL.woodDark, xf(x, 4.2, 1.7, 0, -0.42));
  // high-backed chair
  const red = tint(PAL.terracotta, -0.12); b.box(0.86, 0.14, 0.7, red, 0, 4.45, -0.15, 0, 0.06).box(1.06, 1.66, 0.13, W, 0, 5.32, -0.32, 0, 0.06).box(0.86, 1.4, 0.12, red, 0, 5.34, -0.25, 0, 0.055).cyl(0.06, 0.06, 0.5, PAL.ink, 0, 4.15, -0.15, 8);
  for (const s of [1, -1]) b.add(ball(0.075, 8, 6), PAL.brass, xf(s * 0.48, 6.18, -0.32));
  // potted plant that likes to be talked to
  b.cyl(0.13, 0.1, 0.2, PAL.terracotta, 1.08, 4.6, 1.2, 10); for (let i = 0; i < 9; i++) { const a = i * 2.4; b.add(ball(0.1, 6, 5), i % 2 ? PAL.leaf : PAL.leafDark, mul(xf(1.08, 4.7, 1.2, a, 0.5 + (i % 3) * 0.22), xf(0, 0.2, 0, 0, 0, 0, 0.5, 1.7, 0.25))); }
  flowerBox(b, -1.15, 3.98, 1.62, 0.78, 5); flowerBox(b, 1.15, 3.98, 1.62, 0.78, 6); flowerBox(b, 1.9, 4.08, 0, 0.0 + 0.3, 7);
  // small stamps on their hooks
  [PAL.officeBlue, PAL.stampRed, PAL.sage].forEach((c, i) => { const x = 1.41 + i * 0.115; b.cyl(0.02, 0.03, 0.13, PAL.woodDark, x, 5.52, 1.46, 7).cyl(0.045, 0.045, 0.06, c, x, 5.43, 1.46, 8); });
  // pennants from the poles to the crown
  const cols = [PAL.terracotta, PAL.paper, PAL.sage, PAL.brass, PAL.officeBlue];
  for (const s of [1, -1]) { let prev = V(s * 3.0, 7.86, 1.6); for (let i = 1; i <= 7; i++) { const k = i / 7, p = V(s * 3.0 * (1 - k), 7.86 - k * 0.4 - Math.sin(k * Math.PI) * 0.42, 1.6 - k * 1.1); rod(b, prev, p, 0.009, PAL.woodDark, 4); const m = prev.clone().add(p).multiplyScalar(0.5), tri = new THREE.CylinderGeometry(0.15, 0.001, 0.3, 3, 1); b.add(tri, cols[(i + (s > 0 ? 0 : 2)) % 5]!, xf(m.x, m.y - 0.14, m.z, 0.35 * s, 0, 0, 1, 1, 0.13)); prev = p; } }
  return b.build();
}
export function kioskGlow(): THREE.BufferGeometry {
  const b = new GeoBuilder(), c = new THREE.Color(1, 0.74, 0.36);
  for (let i = 0; i < 12; i++) b.add(ball(0.045, 7, 5), c, xf(-1.43 + i * 0.26, 7.0, 1.9)); // bulbs along the sign
  b.add(ball(0.13, 10, 7), c, xf(0, 3.28, 1.66));
  // the room itself glows a little: warm ceiling around a lamp, blue back wall
  const near = new THREE.Color(0.62, 0.4, 0.17), far = new THREE.Color(0.2, 0.135, 0.075), o = new THREE.Color(); b.add(new THREE.PlaneGeometry(3.1, 2.4, 10, 8), (p) => o.copy(near).lerp(far, THREE.MathUtils.smoothstep(Math.hypot(p.x, p.z - 0.45), 0.15, 1.6)), xf(0, 6.34, 0, 0, Math.PI / 2));
  b.add(ball(0.12, 10, 7), c, xf(0, 6.25, 0.45)); b.add(new THREE.PlaneGeometry(3.1, 1.2), new THREE.Color(0.05, 0.085, 0.14), xf(0, 5.75, -1.155)); return b.build();
}
export function balloonShape(b: GeoBuilder, x: number, y: number, z: number, r: number, color: THREE.Color, seg = 18): void {
  const g = ball(r, seg, 12), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const v = p.getY(i) / r; if (v < 0) { const k = 1 - 0.28 * v * v; p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.18, p.getZ(i) * k); } }
  g.computeVertexNormals(); const lo = color.clone().multiplyScalar(0.72); const out = new THREE.Color(); b.add(g, (q) => out.copy(lo).lerp(color, THREE.MathUtils.smoothstep(q.y, y - r, y + r * 0.4)), xf(x, y, z));
  b.add(new THREE.ConeGeometry(0.075 * r + 0.02, 0.14 * r + 0.03, 7), lo, xf(x, y - r * 1.21, z));
}
/** Pivot at the brass crown (0, 7.45, 0). */
export const CROWN = 7.45;
export function balloonCluster(): THREE.BufferGeometry {
  const b = new GeoBuilder(), r = rng(28), cols = [0xf0e2c2, 0xcf7a52, 0xf0e2c2, 0xdfa088, 0xcf7a52, 0x9db384, 0xf0e2c2, 0xcf7a52, 0xe2b755].map((c) => new THREE.Color(c));
  let k = 0; const put = (x: number, y: number, z: number, s: number) => { balloonShape(b, x, y, z, s, cols[k++ % cols.length]!); rod(b, V(0, 0, 0), V(x, y - s * 1.24, z), 0.012, PAL.woodDark, 4); };
  const ring = (n: number, R: number, y: number, s: number, ph: number) => { for (let i = 0; i < n; i++) { const a = ph + (i / n) * Math.PI * 2; put(Math.sin(a) * R, y + (r() - 0.5) * 0.5, Math.cos(a) * R * 0.86, s * (0.9 + r() * 0.2)); } };
  ring(7, 1.95, 2.7, 0.92, 0.2); ring(6, 1.6, 4.3, 0.98, 0.5); ring(3, 0.7, 5.6, 0.95, 0.9); put(0, 3.0, 0.1, 0.9); return b.build();
}
/** One balloon on a string, origin at the end of the string. */
export function soloBalloon(): THREE.BufferGeometry { const b = new GeoBuilder(); balloonShape(b, 0.1, 3.1, 0, 0.78, new THREE.Color(0xd2603f), 22); rod(b, V(0, 0, 0), V(0.1, 2.16, 0), 0.013, PAL.woodDark, 4); return b.build(); }

export function basketGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder(), B = PAL.brass; b.box(0.62, 0.05, 0.5, tint(B, -0.15), 0, 0, 0, 0, 0.02);
  for (const y of [0.09, 0.17]) { b.box(0.66, 0.03, 0.03, B, 0, y, 0.25, 0, 0.01).box(0.66, 0.03, 0.03, B, 0, y, -0.25, 0, 0.01).box(0.03, 0.03, 0.5, B, 0.32, y, 0, 0, 0.01).box(0.03, 0.03, 0.5, B, -0.32, y, 0, 0, 0.01); }
  for (const x of [-0.31, 0.31]) for (const z of [-0.24, 0.24]) { rod(b, V(x, 0, z), V(x, 0.19, z), 0.016, B); rod(b, V(x, 0.18, z), V(0, 0.95, 0), 0.009, PAL.woodDark, 4); }
  b.add(new THREE.TorusGeometry(0.05, 0.016, 5, 10), B, xf(0, 1.0, 0)); return b.build();
}
export function stampGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder(); b.cyl(0.25, 0.27, 0.06, PAL.stampRed, 0, 0.03, 0, 24).cyl(0.29, 0.27, 0.13, PAL.woodDark, 0, 0.12, 0, 24).cyl(0.24, 0.29, 0.05, PAL.brass, 0, 0.21, 0, 24).cyl(0.075, 0.13, 0.3, PAL.wood, 0, 0.38, 0, 14);
  b.add(ball(0.14, 14, 10), PAL.wood, xf(0, 0.6, 0, 0, 0, 0, 1, 0.9, 1)); b.add(new THREE.TorusGeometry(0.085, 0.022, 6, 14), PAL.brass, xf(0, 0.48, 0, 0, Math.PI / 2)); return b.build();
}
export function suitcaseGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder(); b.box(0.56, 0.4, 0.2, PAL.wood, 0, -0.3, 0, 0, 0.05).box(0.05, 0.42, 0.22, PAL.woodDark, -0.16, -0.3, 0, 0, 0.015).box(0.05, 0.42, 0.22, PAL.woodDark, 0.16, -0.3, 0, 0, 0.015).box(0.07, 0.05, 0.03, PAL.brass, 0, -0.16, 0.105, 0, 0.01);
  b.box(0.13, 0.1, 0.012, PAL.stampRed, -0.05, -0.36, 0.103, 0.0, 0.005).box(0.1, 0.12, 0.012, PAL.sage, 0.07, -0.32, 0.104, 0, 0.005); b.add(new THREE.TorusGeometry(0.075, 0.016, 5, 10, Math.PI), PAL.woodDark, xf(0, -0.1, 0)); return b.build();
}
/** Official cap, origin where it sits on the head. */
export function capGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder(), N = tint(PAL.officeBlue, -0.12); b.cyl(0.318, 0.31, 0.1, PAL.officeBlueDark, 0, 0, 0, 24).cyl(0.385, 0.318, 0.12, N, 0, 0.1, 0, 24); b.add(new THREE.SphereGeometry(0.385, 24, 5, 0, 7, 0, Math.PI / 2), PAL.officeBlue, xf(0, 0.155, 0, 0, 0, 0, 1, 0.24, 1));
  b.add(new THREE.TorusGeometry(0.386, 0.014, 5, 26), PAL.brass, xf(0, 0.157, 0, 0, Math.PI / 2)); b.add(new THREE.TorusGeometry(0.319, 0.013, 5, 24), PAL.brass, xf(0, 0.045, 0, 0, Math.PI / 2));
  b.add(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 20), PAL.ink, xf(0, -0.045, 0.22, 0, 0.24, 0, 1, 1, 0.95));
  b.add(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 18), PAL.gold, xf(0, 0.1, 0.366, 0, Math.PI / 2 + 0.45)); b.add(bevelBox(0.02, 0.085, 0.014, 0.004), PAL.officeBlueDark, xf(0, 0.096, 0.385, 0, 0.45)); b.add(bevelBox(0.05, 0.016, 0.014, 0.004), PAL.officeBlueDark, xf(0, 0.057, 0.366, 0, 0.45)); b.add(bevelBox(0.026, 0.016, 0.014, 0.004), PAL.officeBlueDark, xf(-0.014, 0.126, 0.398, 0, 0.45, 0.6)); return b.build();
}
export function cushionGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder(), g = bevelBox(0.84, 0.2, 0.84, 0.07); b.add(g, tint(PAL.terracotta, -0.05)); b.add(ball(0.42, 16, 8), PAL.terracotta, xf(0, 0.03, 0, 0, 0, 0, 0.9, 0.36, 0.9));
  for (const x of [-1, 1]) for (const z of [-1, 1]) { b.add(ball(0.055, 8, 6), PAL.gold, xf(x * 0.4, 0, z * 0.4)); b.add(new THREE.ConeGeometry(0.05, 0.14, 7), PAL.brass, xf(x * 0.42, -0.1, z * 0.42)); } return b.build();
}

// ---------- people ----------
export const LADY: PersonLook = { skin: PAL.skin[0], cloth: PAL.terracotta, trim: 0xefe3c4, hairColor: 0xf1ece2, hatColor: PAL.officeBlue, bagColor: PAL.woodDark, hat: 'none', hair: 'short', glasses: 'none', bag: 'none', outfit: 'scarf', height: 1, girth: 1.1 };
/** Whites of the eyes, reading glasses low on the nose, cheeks, earrings, lipstick, bun. Same space as the body. */
export const EYE = { x: 0.104, y: 1.205, z: 0.285, rx: 0.098, ry: 0.106, rz: 0.098 } as const;
export function ladyFace(): THREE.BufferGeometry {
  const b = new GeoBuilder(), hair = LADY.hairColor;
  for (const s of [1, -1]) {
    b.add(ball(1, 16, 12), 0xfffdf6, xf(EYE.x * s, EYE.y, EYE.z, 0, 0, 0, EYE.rx, EYE.ry, EYE.rz));
    b.add(new THREE.TorusGeometry(0.082, 0.0125, 6, 18), PAL.brass, xf(0.096 * s, 1.09, 0.412, 0.1 * s, 0.2, 0, 1, 0.82, 1)); rod(b, V(0.17 * s, 1.1, 0.395), V(0.33 * s, 1.2, 0.02), 0.008, PAL.brass, 5);
    b.add(ball(0.055, 10, 7), 0xe89a80, xf(0.2 * s, 1.065, 0.262, 0.6 * s, 0, 0, 1, 0.8, 0.4)); b.add(ball(0.035, 8, 6), PAL.gold, xf(0.335 * s, 1.09, 0.01));
  }
  rod(b, V(-0.022, 1.105, 0.425), V(0.022, 1.105, 0.425), 0.011, PAL.brass, 5);
  b.cyl(0.29, 0.29, 0.02, tint(LADY.cloth, -0.5), 0, 0.1, 0, 18);
  const m = new THREE.TorusGeometry(0.056, 0.019, 6, 10, Math.PI * 0.76); b.add(m, 0xb8372e, xf(0, 1.045, 0.325, 0, -0.1, Math.PI * 1.12));
  b.add(ball(0.17, 14, 10), hair, xf(0, 1.46, -0.3)); b.add(new THREE.TorusGeometry(0.115, 0.028, 5, 14), PAL.stampRed, xf(0, 1.42, -0.22, 0, 0.6));
  for (const s of [1, -1]) b.add(ball(0.09, 8, 6), hair, xf(0.27 * s, 1.3, 0.09, 0, 0, 0, 0.7, 1.15, 0.9)); return b.build();
}
export function newcomerGeometry(): THREE.BufferGeometry {
  const look: PersonLook = { ...randomLook(3), skin: PAL.skin[2], cloth: PAL.sage, trim: 0xefe3c4, hairColor: 0x4a3022, hat: 'beanie', hatColor: PAL.brass, hair: 'short', glasses: 'round', bag: 'backpack', bagColor: PAL.officeBlue, outfit: 'scarf', height: 1, girth: 1 };
  return createPersonGeometry(look, 'high');
}
export function planeGeometry(): THREE.BufferGeometry { // folded paper, both sides
  const b = new GeoBuilder(), P = { n: [0, 0, 0.3], l: [0.17, 0.05, -0.2], r: [-0.17, 0.05, -0.2], m: [0, 0.02, -0.2], k: [0, -0.09, -0.18] } as const, c = new THREE.Color(PAL.paper);
  const tri = (a: readonly number[], d: readonly number[], e: readonly number[]) => { for (const o of [[a, d, e], [a, e, d]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap((p) => [...p!]), 3)); g.computeVertexNormals(); b.add(g, c); } };
  tri(P.n, P.l, P.m); tri(P.n, P.m, P.r); tri(P.n, P.m, P.k); return b.build();
}
/** Light cone from the lamp to the spot plus a ring on the ground. Attribute a = brightness, e = 1 where edges fade by view angle. */
export function lightCone(top: THREE.Vector3, spot: THREE.Vector3, r: number): { geometry: THREE.BufferGeometry; material: THREE.ShaderMaterial } {
  const pos: number[] = [], nor: number[] = [], at: number[] = [], idx: number[] = [], N = 40;
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); for (const [c, R, v] of [[top, 0.16, 0.5], [spot, r, 0.02]] as const) { pos.push(c.x + x * R, c.y, c.z + z * R); nor.push(x, 0.35, z); at.push(v, 1); } if (i < N) { const b = i * 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); } }
  const rings: [number, number][] = [[0, 0.34], [r * 0.72, 0.2], [r * 0.86, 0.2], [r * 0.9, 0.95], [r * 0.98, 0.95], [r * 1.02, 0]], base = pos.length / 3;
  for (const [R, v] of rings) for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; pos.push(spot.x + Math.sin(a) * R, spot.y, spot.z + Math.cos(a) * R); nor.push(0, 1, 0); at.push(v, 0); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i, b = a + N + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geometry.setAttribute('at', new THREE.Float32BufferAttribute(at, 2)); geometry.setIndex(idx); geometry.computeBoundingSphere();
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uK: { value: 1 } },
    vertexShader: 'attribute vec2 at; varying vec2 vA; varying vec3 vN, vV; void main(){ vA = at; vec4 w = modelMatrix * vec4(position, 1.0); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform float uK; varying vec2 vA; varying vec3 vN, vV; void main(){ float f = abs(dot(normalize(vN.xz + 1e-4), normalize(vV.xz + 1e-4))); float k = vA.x * mix(1.0, 0.55 * f * f, vA.y); gl_FragColor = vec4(vec3(1.0, 0.74, 0.36) * k * uK, 1.0); }' });
  return { geometry, material };
}
/** Smooth painted rubber for balloons, stamp and cap: like surface('matte') but with a soft highlight. */
export function glossMaterial(): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 }); }
export const matte = () => surface('matte');
