import * as THREE from 'three';
import { PAL } from '@/shared/render';
import type { Item, Refinement } from '@/shared/types';

/**
 * Look of one carried sheet: instanced slab + atlas. Single place to swap in another item look:
 * a CarryStack only needs createSheets(), sheetHeight() and writeSheet().
 * Atlas: columns = refinement bitmask (1 laminated, 2 bound, 4 sealed), rows = kind.
 */
export const SHEET_W = 0.21, SHEET_D = 0.285;
const COLS = 8, ROWS = 3, CW = 256, CH = 352, EDGE = 40;
const KIND = { paper: 0, form: 1, stamped: 2 } as const;
const BIT: Record<Refinement, number> = { laminated: 1, bound: 2, sealed: 4 };
const css = (h: number, a = 1): string => `rgba(${h >> 16},${(h >> 8) & 255},${h & 255},${a})`;

export function sheetHeight(it: Item): number {
  let h = it.kind === 'paper' ? 0.0085 : 0.0105;
  if (it.refinements.includes('bound')) h += 0.006;
  if (it.refinements.includes('laminated')) h += 0.0015;
  return it.golden ? h + 0.004 : h;
}

let geo: THREE.BufferGeometry | null = null;
function sheetGeometry(): THREE.BufferGeometry {
  if (geo) return geo;
  const r = 0.016, ring: [number, number, number, number][] = []; // x z nx nz
  const corners: [number, number, number][] = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
  for (const [sx, sz, q] of corners) for (let k = 0; k <= 3; k++) {
    const a = (q + k / 3) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    ring.push([sx * (SHEET_W / 2 - r) + c * r, sz * (SHEET_D / 2 - r) + s * r, c, s]);
  }
  const p: number[] = [], n: number[] = [], uv: number[] = [], idx: number[] = [];
  const e = EDGE / CH;
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number => {
    p.push(x, y, z); n.push(nx, ny, nz); uv.push(0.01 + u * 0.98, v); return p.length / 3 - 1;
  };
  const faceV = (z: number): number => e + 0.012 + (0.5 - z / SHEET_D) * (1 - e - 0.02);
  for (const top of [true, false]) {
    const y = top ? 1 : 0, ny = top ? 1 : -1;
    const mid = add(0, y, 0, 0, ny, 0, 0.5, top ? faceV(0) : e * 0.5);
    const first = p.length / 3;
    for (const [x, z] of ring) add(x, y, z, 0, ny, 0, top ? 0.5 + x / SHEET_W : 0.35, top ? faceV(z) : e * 0.5);
    for (let i = 0; i < ring.length; i++) {
      const a = first + i, b = first + (i + 1) % ring.length;
      if (top) idx.push(mid, b, a); else idx.push(mid, a, b);
    }
  }
  // Rim: the long sides (|nx| dominant) use the left half of the edge strip, front and back the right half.
  for (let i = 0; i < ring.length; i++) {
    const A = ring[i]!, B = ring[(i + 1) % ring.length]!;
    const side = Math.abs(A[2] + B[2]) > Math.abs(A[3] + B[3]);
    const spine = side && A[2] + B[2] < 0;
    const u = (q: [number, number, number, number]): number => side ? (spine ? 0.02 : 0.27) + (q[1] / SHEET_D + 0.5) * 0.21 : 0.52 + (q[0] / SHEET_W + 0.5) * 0.46;
    const a = add(A[0], 0, A[1], A[2], 0, A[3], u(A), 0.012), b = add(B[0], 0, B[1], B[2], 0, B[3], u(B), 0.012);
    const c = add(B[0], 1, B[1], B[2], 0, B[3], u(B), e - 0.012), d = add(A[0], 1, A[1], A[2], 0, A[3], u(A), e - 0.012);
    idx.push(a, d, c, a, c, b);
  }
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

function drawCell(c: CanvasRenderingContext2D, kind: number, bits: number): void {
  const H = CH - EDGE;
  const lam = (bits & 1) !== 0, bound = (bits & 2) !== 0, sealed = (bits & 4) !== 0;
  c.fillStyle = css(PAL.paper); c.fillRect(0, 0, CW, CH);
  c.strokeStyle = css(PAL.concreteDark, 0.55); c.lineWidth = 5; c.strokeRect(5, 5, CW - 10, H - 9);
  if (kind === 0) {
    c.strokeStyle = css(PAL.concreteDark, 0.22); c.lineWidth = 4;
    for (let y = 60; y < H - 30; y += 34) { c.beginPath(); c.moveTo(34, y); c.lineTo(CW - 34, y); c.stroke(); }
  } else {
    c.fillStyle = css(PAL.officeBlue); c.beginPath(); c.roundRect(26, 24, CW - 52, 40, 8); c.fill();
    c.fillStyle = css(PAL.paper); c.beginPath(); c.arc(48, 44, 10, 0, 7); c.fill(); c.fillRect(70, 38, 104, 12);
    c.lineCap = 'round'; c.lineWidth = 8;
    [92, 120, 206, 234].forEach((y, i) => {
      c.strokeStyle = css(PAL.ink, 0.72); c.beginPath(); c.moveTo(34, y); c.lineTo(i % 2 ? 150 : 206, y); c.stroke();
    });
    c.lineWidth = 6; c.strokeStyle = css(PAL.officeBlue, 0.8);
    for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(34 + i * 66, 144, 40, 36, 7); c.stroke(); }
    c.strokeStyle = css(PAL.ink, 0.85); c.beginPath(); c.moveTo(41, 162); c.lineTo(52, 174); c.lineTo(74, 144); c.stroke();
    c.strokeStyle = css(PAL.officeBlue, 0.75); c.lineWidth = 5; // signature
    c.beginPath(); c.moveTo(36, 284); c.bezierCurveTo(60, 246, 66, 306, 88, 272); c.bezierCurveTo(100, 252, 104, 296, 128, 274); c.stroke();
  }
  if (kind === 2) {
    c.save(); c.translate(164, 198); c.rotate(-0.28);
    c.strokeStyle = c.fillStyle = css(PAL.stampRed, 0.92);
    c.lineWidth = 11; c.beginPath(); c.arc(0, 0, 62, 0, 7); c.stroke();
    c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 47, 0, 7); c.stroke();
    c.font = '900 50px "Trebuchet MS", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('OK', 0, 4);
    c.restore();
  }
  if (bound) {
    c.fillStyle = css(PAL.terracotta); c.fillRect(0, 0, 36, H);
    c.fillStyle = css(PAL.woodDark, 0.5); c.fillRect(32, 0, 6, H);
    c.fillStyle = css(PAL.gold); for (let y = 34; y < H; y += 62) c.fillRect(7, y, 20, 9);
  }
  if (lam) {
    c.strokeStyle = css(PAL.water, 0.85); c.lineWidth = 15; c.strokeRect(7, 7, CW - 14, H - 14);
    c.save(); c.beginPath(); c.rect(12, 12, CW - 24, H - 24); c.clip();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 34; c.beginPath(); c.moveTo(-20, 230); c.lineTo(230, -20); c.stroke();
    c.lineWidth = 12; c.beginPath(); c.moveTo(30, 260); c.lineTo(290, 0); c.stroke(); c.restore();
  }
  if (sealed) {
    c.fillStyle = css(PAL.officeBlue); c.save(); c.translate(196, 262);
    c.beginPath(); c.moveTo(-22, 0); c.lineTo(-30, 46); c.lineTo(-12, 36); c.lineTo(0, 46); c.lineTo(10, 36); c.lineTo(28, 46); c.lineTo(22, 0); c.fill();
    c.fillStyle = css(PAL.gold); c.beginPath();
    for (let i = 0; i <= 32; i++) { const a = i / 32 * Math.PI * 2, r = 33 + (i % 2) * 6; c.lineTo(Math.cos(a) * r, Math.sin(a) * r - 6); }
    c.fill(); c.strokeStyle = css(PAL.brass); c.lineWidth = 6; c.beginPath(); c.arc(0, -6, 20, 0, 7); c.stroke(); c.restore();
  }
  // Edge strip: spine side | other side | front and back.
  c.save(); c.translate(0, H);
  c.fillStyle = css(PAL.concrete); c.fillRect(0, 0, CW, EDGE);
  c.fillStyle = css(PAL.paper); c.fillRect(0, 6, CW, EDGE - 14);
  if (kind === 1) { c.fillStyle = css(PAL.officeBlue); c.fillRect(CW * 0.6, 6, 22, EDGE - 12); c.fillRect(CW * 0.34, 6, 13, EDGE - 12); }
  if (kind === 2) { c.fillStyle = css(PAL.stampRed); c.fillRect(CW * 0.79, 6, 30, EDGE - 12); c.fillRect(CW * 0.41, 6, 16, EDGE - 12); }
  if (lam) { c.fillStyle = css(PAL.water); c.fillRect(0, 0, CW, 10); }
  if (bound) { c.fillStyle = css(PAL.terracotta); c.fillRect(0, 0, CW * 0.25, EDGE); c.fillRect(CW * 0.51, 0, 17, EDGE); }
  if (sealed) { c.fillStyle = css(PAL.gold); c.fillRect(CW * 0.92, 4, 13, EDGE - 8); }
  c.restore();
}

let material: THREE.MeshStandardMaterial | null = null;
function sheetMaterial(): THREE.MeshStandardMaterial {
  if (material) return material;
  const cv = document.createElement('canvas');
  cv.width = CW * COLS; cv.height = CH * ROWS;
  const c = cv.getContext('2d')!;
  for (let r = 0; r < ROWS; r++) for (let b = 0; b < COLS; b++) {
    c.save(); c.translate(b * CW, r * CH); c.beginPath(); c.rect(0, 0, CW, CH); c.clip(); drawCell(c, r, b); c.restore();
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  material = new THREE.MeshStandardMaterial({ map, roughness: 0.78 });
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + aCell) / vec2(${COLS}.0, ${ROWS}.0);`);
  };
  material.customProgramCacheKey = () => 'carry-sheet';
  return material;
}

const WHITE = new THREE.Color(0xffffff), GOLD = new THREE.Color(PAL.gold);

export function createSheets(cap: number): THREE.InstancedMesh {
  const g = sheetGeometry().clone();
  g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2));
  const m = new THREE.InstancedMesh(g, sheetMaterial(), cap);
  m.setColorAt(0, WHITE); // allocates instanceColor
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count = 0; m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** Sets the look of instance i. */
export function writeSheet(m: THREE.InstancedMesh, i: number, it: Item): void {
  let bits = 0;
  for (const r of it.refinements) bits |= BIT[r];
  const a = m.geometry.getAttribute('aCell') as THREE.InstancedBufferAttribute;
  a.setXY(i, bits, ROWS - 1 - KIND[it.kind]); a.needsUpdate = true;
  m.setColorAt(i, it.golden ? GOLD : WHITE); m.instanceColor!.needsUpdate = true;
}
