/**
 * Geometry & material kit shared by everything in src/world and src/crowd.
 * Idea: collect many coloured pieces in a GeoBuilder, build ONE mesh with vertex colours. Few draw calls, one look.
 */
import * as THREE from 'three';
import { tint } from '@/shared/render';

/** Deterministic visual RNG (never the sim's). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Box with chamfered, smooth-shaded edges: 44 triangles, 24 vertices, reads as a chunky rounded block. Origin at centre. */
export function bevelBox(w: number, h: number, d: number, bevel = 0.06): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.49, h * 0.49, d * 0.49);
  const H = [w / 2, h / 2, d / 2] as const;
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  // vertex id: axis(3) * 8 + corner bits
  for (let ax = 0; ax < 3; ax++) for (let c = 0; c < 8; c++) {
    const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    for (let k = 0; k < 3; k++) pos.push(s[k]! * (H[k]! - (k === ax ? 0 : b)));
    for (let k = 0; k < 3; k++) nor.push(k === ax ? s[k]! : 0);
  }
  const P = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (i: number, j: number, k: number) => {
    const p = P(i), n = P(j).sub(p).cross(P(k).sub(p));
    if (n.dot(P(i).add(P(j)).add(P(k))) >= 0) idx.push(i, j, k); else idx.push(i, k, j);
  };
  const quad = (a: number, c: number, d2: number, e: number) => { tri(a, c, d2); tri(a, d2, e); };
  const bit = [1, 2, 4];
  for (let ax = 0; ax < 3; ax++) {
    const u = bit[(ax + 1) % 3]!, v = bit[(ax + 2) % 3]!, n = bit[ax]!;
    for (const s of [0, n]) quad(ax * 8 + s, ax * 8 + s + u, ax * 8 + s + u + v, ax * 8 + s + v);
    // edges parallel to ax, between faces of the two other axes
    const A = ((ax + 1) % 3) * 8, B = ((ax + 2) % 3) * 8;
    for (const su of [0, u]) for (const sv of [0, v]) quad(A + su + sv, A + su + sv + n, B + su + sv + n, B + su + sv);
  }
  for (let c = 0; c < 8; c++) tri(c, 8 + c, 16 + c);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n3 = new THREE.Matrix3();
const IDENT = new THREE.Matrix4();
export function xf(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
}

export type ColorFn = (p: THREE.Vector3, n: THREE.Vector3) => THREE.Color;
/** Collects geometry with baked transforms and vertex colours. */
export class GeoBuilder {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private idx: number[] = [];
  get triangles(): number { return this.idx.length / 3; }
  /** color: hex, Color, or a function of the transformed position/normal (gradients, baked AO). */
  add(g: THREE.BufferGeometry, color: number | THREE.Color | ColorFn, m?: THREE.Matrix4): this {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), base = this.pos.length / 3;
    const mm = m ?? IDENT; _n3.getNormalMatrix(mm);
    const flip = mm.determinant() < 0;
    const fixed = typeof color === 'function' ? null : typeof color === 'number' ? new THREE.Color(color) : color;
    const nn = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(mm); this.pos.push(_v.x, _v.y, _v.z);
      nn.fromBufferAttribute(n, i).applyMatrix3(_n3).normalize(); this.nor.push(nn.x, nn.y, nn.z);
      const c = fixed ?? (color as ColorFn)(_v, nn); this.col.push(c.r, c.g, c.b);
    }
    const push = (a: number, b: number, c: number) => { if (flip) this.idx.push(base + a, base + c, base + b); else this.idx.push(base + a, base + b, base + c); };
    if (g.index) { const ix = g.index; for (let i = 0; i < ix.count; i += 3) push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); }
    else for (let i = 0; i < p.count; i += 3) push(i, i + 1, i + 2);
    return this;
  }
  /** Bevelled box by centre. */
  box(w: number, h: number, d: number, color: number | THREE.Color | ColorFn, x = 0, y = 0, z = 0, ry = 0, bevel = 0.06): this {
    return this.add(bevelBox(w, h, d, bevel), color, xf(x, y, z, ry));
  }
  cyl(rt: number, rb: number, h: number, color: number | THREE.Color | ColorFn, x = 0, y = 0, z = 0, seg = 12): this {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, xf(x, y, z));
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** Baked fake AO/bounce: darker and warmer towards y0, normal at y1. */
export function groundShade(hex: number, y0: number, y1: number, amount = 0.3): ColorFn {
  const lo = tint(hex, -amount), hi = new THREE.Color(hex), out = new THREE.Color();
  return (p) => out.copy(lo).lerp(hi, THREE.MathUtils.smoothstep(p.y, y0, y1));
}

// ---------- textures ----------
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, opts: { srgb?: boolean; repeat?: boolean } = {}): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
let noiseTex: THREE.DataTexture | null = null;
/** Tileable 256² noise. r: soft fbm clouds, g: medium fbm, b: fine grain, a: cellular blotches. Linear 0..1, mean about 0.5. */
export function noiseTexture(): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const N = 256, data = new Uint8Array(N * N * 4), r = rng(77);
  const lattice = (cells: number) => { const g = Array.from({ length: cells * cells }, r); return (x: number, y: number) => {
    const fx = (x / N) * cells, fy = (y / N) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy); let u = fx - x0, v = fy - y0; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const at = (i: number, j: number) => g[((j + cells) % cells) * cells + ((i + cells) % cells)]!;
    return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v; }; };
  const L = [4, 8, 16, 32, 64, 128].map(lattice);
  const pts = Array.from({ length: 60 }, () => [r() * N, r() * N] as const);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const n = L.map((f) => f(x, y)); let d = 1e9;
    for (const [px, py] of pts) { let dx = Math.abs(px - x), dy = Math.abs(py - y); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy); d = Math.min(d, dx * dx + dy * dy); }
    const i = (y * N + x) * 4, c = (v: number) => Math.max(0, Math.min(255, v * 255));
    data[i] = c(n[0]! * 0.5 + n[1]! * 0.3 + n[2]! * 0.2); data[i + 1] = c(n[2]! * 0.5 + n[3]! * 0.3 + n[4]! * 0.2);
    data[i + 2] = c(r() * 0.6 + n[5]! * 0.4); data[i + 3] = c(Math.sqrt(d) / 34);
  }
  noiseTex = new THREE.DataTexture(data, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true;
  return noiseTex;
}

/** Shared uniforms; the world updates uTime once per frame. */
export const WORLD_UNIFORMS = { uTime: { value: 0 }, uNoise: { value: null as THREE.Texture | null }, uWind: { value: 1 } };

export type Surface = 'concrete' | 'matte' | 'foliage' | 'metal' | 'glow';
const surfaces = new Map<string, THREE.MeshStandardMaterial>();
/**
 * Vertex-coloured material with world-space triplanar mottling (so big flat faces never look like plastic).
 * concrete: blotches + rain streaks; matte: slight; foliage: wind sway (grows with height above the instance origin) and
 * backlight; metal: brass/steel; glow: emissive = vertex colour. Works for Mesh and InstancedMesh. Never mutate, never dispose.
 */
export function surface(kind: Surface): THREE.MeshStandardMaterial {
  const hit = surfaces.get(kind); if (hit) return hit;
  WORLD_UNIFORMS.uNoise.value ??= noiseTexture();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, roughness: kind === 'metal' ? 0.38 : kind === 'foliage' ? 0.75 : 0.88, metalness: kind === 'metal' ? 0.55 : 0 });
  if (kind === 'glow') { m.emissive.set(0xffffff); m.emissiveIntensity = 1.6; }
  const amount = { concrete: 0.17, matte: 0.07, foliage: 0.16, metal: 0.05, glow: 0 }[kind];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, WORLD_UNIFORMS);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; uniform float uTime; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 wm = modelMatrix * instanceMatrix;
        #else
          mat4 wm = modelMatrix;
        #endif
        vec3 wp0 = (wm * vec4(transformed, 1.0)).xyz;
        ${kind === 'foliage' ? `float hgt = max(0.0, transformed.y); vec3 org = wm[3].xyz;
        float ph = uTime * 1.1 + org.x * 0.21 + org.z * 0.17;
        vec2 sway = vec2(sin(ph) + 0.4 * sin(ph * 2.3 + wp0.y), 0.6 * cos(ph * 0.8)) * 0.012 * hgt;
        sway += 0.018 * vec2(sin(uTime * 3.1 + wp0.x * 2.0 + wp0.y * 3.0), cos(uTime * 2.7 + wp0.z * 2.0)) * smoothstep(0.3, 2.0, hgt);
        transformed.xz += sway * uWind;` : ''}
        vWp = wp0; vWn = normalize(mat3(wm) * objectNormal);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; uniform sampler2D uNoise;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${amount > 0 ? `{ vec3 w = abs(normalize(vWn)); w = pow(w, vec3(4.0)); w /= w.x + w.y + w.z;
        vec4 a = texture2D(uNoise, vWp.zy * 0.045) * w.x + texture2D(uNoise, vWp.xz * 0.045) * w.y + texture2D(uNoise, vWp.xy * 0.045) * w.z;
        vec4 b = texture2D(uNoise, vWp.zy * 0.31) * w.x + texture2D(uNoise, vWp.xz * 0.31) * w.y + texture2D(uNoise, vWp.xy * 0.31) * w.z;
        float n = (a.r - 0.5) * 1.2 + (b.g - 0.5) * 0.7 + (b.b - 0.5) * 0.25;
        diffuseColor.rgb *= 1.0 + n * ${amount.toFixed(3)} * 2.0;
        ${kind === 'concrete' ? `float streak = texture2D(uNoise, vec2((vWp.x + vWp.z) * 0.11, vWp.y * 0.012)).r;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.90, 0.86, 0.80), smoothstep(0.55, 0.8, streak) * (1.0 - w.y) * 0.8);` : ''} }` : ''}`)
      .replace('#include <emissivemap_fragment>', kind === 'glow' ? 'totalEmissiveRadiance *= vColor.rgb;'
        : kind === 'foliage' ? `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.95, 0.88, 0.40) * 0.20 * smoothstep(-0.8, 0.8, normalize(vWn).y);` : '#include <emissivemap_fragment>');
  };
  m.customProgramCacheKey = () => `world-${kind}`;
  surfaces.set(kind, m); return m;
}

/** What every part of the world implements; index.ts wires them together. */
export interface Part {
  group: THREE.Object3D;
  update?(dt: number, cam: THREE.Vector3): void;
  /** Circle collision; mutates p. */
  collide?(p: { x: number; z: number }, radius: number): void;
  /** Ground height, or null when this part has no opinion about (x, z). */
  height?(x: number, z: number): number | null;
  dispose?(): void;
}
export type Collider = { kind: 'circle'; x: number; z: number; r: number } | { kind: 'box'; x: number; z: number; hw: number; hd: number; ry: number };
/** Pushes p out of a set of static colliders. Uses an 8 m hash grid, so thousands are fine. */
export function makeCollider(list: Collider[]): (p: { x: number; z: number }, radius: number) => void {
  const G = 8, grid = new Map<number, Collider[]>(), key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
  for (const c of list) { const e = c.kind === 'circle' ? c.r : Math.hypot(c.hw, c.hd);
    for (let i = Math.floor((c.x - e - 1) / G); i <= Math.floor((c.x + e + 1) / G); i++) for (let j = Math.floor((c.z - e - 1) / G); j <= Math.floor((c.z + e + 1) / G); j++) {
      const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(c); } }
  return (p, radius) => {
    const a = grid.get(key(Math.floor(p.x / G), Math.floor(p.z / G))); if (!a) return;
    for (const c of a) {
      const dx = p.x - c.x, dz = p.z - c.z;
      if (c.kind === 'circle') { const d = Math.hypot(dx, dz), m2 = c.r + radius; if (d < m2 && d > 1e-5) { p.x = c.x + (dx / d) * m2; p.z = c.z + (dz / d) * m2; } continue; }
      const co = Math.cos(c.ry), si = Math.sin(c.ry), lx = dx * co - dz * si, lz = dx * si + dz * co;
      const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
      let ox = lx, oz = lz; const ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d >= radius) continue;
      if (d > 1e-5) { ox = qx + (ex / d) * radius; oz = qz + (ez / d) * radius; }
      else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) ox = Math.sign(lx || 1) * (c.hw + radius); else oz = Math.sign(lz || 1) * (c.hd + radius);
      p.x = c.x + ox * co + oz * si; p.z = c.z - ox * si + oz * co;
    }
  };
}
