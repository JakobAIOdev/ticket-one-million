/** The one material of all machines: per-vertex surface types, animated parts from a texture, level trim, fake wear. */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import { atlasTexture, detailTexture } from './atlas';

/** All animated part matrices of all machines: 3 texels (rows of a 3x4 matrix) per part. */
export class PartStore {
  static readonly COLS = 256; // parts per texture row
  data = new Float32Array(0); tex!: THREE.DataTexture; rows = 0;
  private free = new Map<number, number[]>(); private next = 1;
  constructor() { this.grow(4); }
  private grow(rows: number): void {
    const d = new Float32Array(rows * PartStore.COLS * 12); d.set(this.data); this.data = d; this.rows = rows;
    this.tex?.dispose(); this.tex = new THREE.DataTexture(d, PartStore.COLS * 3, rows, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true; UNI.uParts.value = this.tex;
  }
  alloc(n: number): number {
    if (n === 0) return 0;
    const f = this.free.get(n); if (f?.length) return f.pop()!;
    if ((this.next % PartStore.COLS) + n > PartStore.COLS) this.next = Math.ceil(this.next / PartStore.COLS) * PartStore.COLS;
    const at = this.next; this.next += n; while (this.next > this.rows * PartStore.COLS) this.grow(this.rows * 2);
    return at;
  }
  release(at: number, n: number): void { if (n) { let f = this.free.get(n); if (!f) this.free.set(n, (f = [])); f.push(at); } }
}

const lin = (h: number) => new THREE.Color(h);
/** Trim per level 1..5: oiled wood, blue enamel, steel, brass, gold. */
export const TRIM = [PAL.wood, PAL.wood, PAL.officeBlue, 0xaab2ba, PAL.brass, 0xffc22e];
export const UNI = {
  uParts: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uAtlas: { value: null as THREE.Texture | null }, uDetail: { value: null as THREE.Texture | null },
  uTrim: { value: TRIM.map(lin) },
};

const VERT_PARS = /* glsl */ `
attribute vec4 aCol; attribute vec4 aDat;
attribute vec4 aInst; // part base, visibility mask (+128 = far version), level, status
attribute vec4 aFx;   // flash, belt speed, seed (2 = fast belt), run
uniform highp sampler2D uParts;
varying vec4 vCol; varying vec2 vUvw; flat varying vec4 vSurf; varying vec4 vFx;
mat4 partMatrix() {
  if (aDat.x < 0.5) return mat4(1.0);
  int i = int(aInst.x + aDat.x + 0.5) - 1; ivec2 t = ivec2((i % 256) * 3, i / 256);
  vec4 a = texelFetch(uParts, t, 0), b = texelFetch(uParts, t + ivec2(1, 0), 0), c = texelFetch(uParts, t + ivec2(2, 0), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}`;
const VERT_POS = /* glsl */ `
#ifdef MACHINE_DEPTH
  mat4 pm = partMatrix();
#endif
transformed = (pm * vec4(transformed, 1.0)).xyz;
if ((int(aDat.y + 0.5) & int(aInst.y + 0.5) & 127) == 0 || (aDat.w > 1.5 && aInst.y < 127.5)) transformed = vec3(0.0);
`;
const FRAG_PARS = /* glsl */ `
uniform sampler2D uAtlas, uDetail; uniform float uTime; uniform vec3 uTrim[6];
varying vec4 vCol; varying vec2 vUvw; flat varying vec4 vSurf; varying vec4 vFx;
float mRough = 0.8, mMetal = 0.0; vec3 mGlow = vec3(0.0);`;
const FRAG_COLOR = /* glsl */ `
{
  float code = vSurf.x + 0.5; bool trim = code >= 32.0; int sf = int(trim ? code - 32.0 : code); int lv = int(vSurf.y + 0.5);
  vec3 c = vCol.rgb * vCol.rgb; if (trim) { c = uTrim[lv]; sf = lv == 1 ? 2 : lv == 2 ? 0 : lv == 3 ? 3 : 4; }
  float edge = clamp((1.0 - length(vNormal)) * 3.2, 0.0, 1.0); // rounded bevels only: their interpolated normal is short
  vec4 d = texture2D(uDetail, vUvw * 0.42); float ao = vCol.a, wear = 0.16;
  if (sf == 1) { c *= 0.86 + 0.2 * d.a + 0.14 * (d.r - 0.5); mRough = 0.95; wear = 0.13; }
  else if (sf == 2) { vec4 g = texture2D(uDetail, vUvw * vec2(0.22, 0.62)); c *= 0.66 + 0.5 * g.g + 0.16 * (g.a - 0.5); mRough = 0.7; wear = 0.3; }
  else if (sf == 3) { c *= 0.86 + 0.24 * d.b; mMetal = 0.72; mRough = 0.4 + 0.16 * d.a; wear = 0.4; }
  else if (sf == 4) { c *= 0.88 + 0.2 * d.a; mMetal = 0.85; mRough = 0.27 + 0.14 * d.b; wear = 0.35; }
  else if (sf == 5) { c *= 0.97 + 0.05 * d.a; mRough = 0.9; wear = 0.0; }
  else if (sf == 6) {
    vec2 q = vUvw; if (q.x > 5.0) { q.x -= 10.0; float r = length(q); q = vec2(r - 1.0, 1.57 - atan(q.y, q.x)); } // corners carry their offset from the bend's centre
    float k = q.y + abs(q.x) * 0.55 - uTime * vFx.y, s = fract(k * 2.0), w = fwidth(k * 2.0);
    float line = smoothstep(0.0, w + 0.03, s) * (1.0 - smoothstep(0.2, 0.23 + w, s));
    c = mix(vec3(0.052, 0.049, 0.052), vFx.z > 1.5 ? vec3(0.42, 0.10, 0.05) : vec3(0.17, 0.155, 0.13), line * (1.0 - smoothstep(0.35, 0.8, w))); mRough = 0.85; wear = 0.0;
  }
  else if (sf == 7) { c *= 0.9 + 0.16 * d.a + 0.1 * (d.r - 0.5); mRough = 0.95; wear = 0.05; }
  else if (sf == 8) { mGlow = c * (0.25 + 1.5 * vFx.w); mRough = 0.5; }
  else if (sf == 9) {
    float st = vSurf.z; vec3 l = st < 0.5 ? vec3(0.12, 0.72, 0.16) : st < 1.5 ? vec3(0.75, 0.62, 0.38) : st < 3.5 ? vec3(1.0, 0.48, 0.06) : vec3(1.0, 0.1, 0.05);
    c = l; mGlow = l * (st < 0.5 ? 1.3 : st < 1.5 ? 0.25 : 1.1 + 0.8 * sin(uTime * 5.0)); mRough = 0.3;
  }
  else if (sf == 10) { c *= 0.9 + 0.2 * d.a; mRough = 0.9; }
  else if (sf == 11) { float f = pow(1.0 - abs(normalize(vNormal).z), 2.0); c = mix(c * 0.55, vec3(0.86, 0.97, 0.98), 0.25 + 0.75 * f); mGlow = c * 0.12; mRough = 0.06; }
  else if (sf == 12) { vec4 k = texture2D(uAtlas, vUvw); c = c * (1.0 - k.a) + k.rgb; mRough = 0.85; }
  else if (sf == 13) { mRough = 0.8; wear = 0.0; }
  else { c *= 0.92 + 0.13 * d.a; mRough = 0.55 + 0.12 * d.a; wear = 0.2; }
  c *= 1.0 + wear * edge * ao; // worn, sunlit edges
  c *= mix(vec3(0.42, 0.32, 0.28), vec3(1.0), ao); // warm contact shading
  c = mix(c, vec3(1.0, 0.86, 0.5), vFx.x * 0.55); mGlow += vec3(1.0, 0.72, 0.3) * vFx.x * 0.7;
  diffuseColor.rgb = c;
}`;

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
function patchVertex(s: Shader, depth: boolean): void {
  Object.assign(s.uniforms, UNI);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${depth ? '#define MACHINE_DEPTH' : ''}\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_POS}`);
  if (!depth) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n mat4 pm = partMatrix(); objectNormal = mat3(pm) * objectNormal;\n vCol = aCol; vUvw = uv; vSurf = vec4(aDat.z, aInst.z, aInst.w, 0.0); vFx = aFx;`);
}

let main: THREE.MeshStandardMaterial | null = null, depth: THREE.MeshDepthMaterial | null = null;
export function machineMaterial(): THREE.MeshStandardMaterial {
  if (main) return main;
  UNI.uAtlas.value = atlasTexture(); UNI.uDetail.value = detailTexture();
  main = new THREE.MeshStandardMaterial(); main.defines = { ...main.defines, USE_UV: '' };
  main.onBeforeCompile = (s) => {
    patchVertex(s, false);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mGlow;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= mix(1.0, vCol.a, 0.35);\n#include <opaque_fragment>');
  };
  main.customProgramCacheKey = () => 'machine';
  return main;
}
export function machineDepthMaterial(): THREE.MeshDepthMaterial {
  if (depth) return depth;
  depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (s) => patchVertex(s, true); depth.customProgramCacheKey = () => 'machineDepth';
  return depth;
}
/** Flat overlay materials: 'outline' = pushed-out back faces, 'ghost' = translucent blueprint. */
export function overlayMaterial(kind: 'outline' | 'ghost'): THREE.ShaderMaterial {
  const ghost = kind === 'ghost';
  return new THREE.ShaderMaterial({
    uniforms: { ...UNI, uColor: { value: new THREE.Color(0xffc040) }, uWidth: { value: 0.045 } }, transparent: ghost, depthWrite: true, side: ghost ? THREE.FrontSide : THREE.BackSide,
    vertexShader: `#include <common>\n${VERT_PARS}\nuniform float uWidth; varying vec3 vN; varying vec3 vW; varying vec3 vL;
      void main(){ mat4 pm = partMatrix(); vec3 transformed = position; vec3 n = normalize(mat3(pm) * normal); vCol = aCol; vUvw = uv; vSurf = vec4(aDat.z); vFx = aFx;
      ${VERT_POS} vec4 w = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vN = normalize(mat3(modelMatrix * instanceMatrix) * n); vL = transformed;
      ${ghost ? '' : 'w.xyz += vN * uWidth * clamp(distance(w.xyz, cameraPosition) * 0.16, 0.5, 2.4);'}
      vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec3 vN; varying vec3 vW; varying vec3 vL; varying vec4 vCol;
      void main(){ ${ghost
        ? `vec3 v = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(normalize(vN), v)), 1.6); float l = 0.55 + 0.45 * dot(normalize(vN), normalize(vec3(-0.4, 0.8, 0.5)));
           float scan = smoothstep(0.9, 1.0, fract(vL.y * 1.4 - uTime * 0.5)); vec3 base = mix(vCol.rgb * vCol.rgb, uColor, 0.72) * (0.55 + 0.6 * l) * mix(0.5, 1.0, vCol.a);
           gl_FragColor = vec4(base + uColor * (f * 0.7 + scan * 0.18), 0.62 + 0.3 * f);`
        : 'gl_FragColor = vec4(uColor * 1.6, 1.0);'}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
}
