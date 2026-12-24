/**
 * GOODS KIT - reusable by every team. One instanced mesh (one draw call) shows any mix of paper, forms and stamped
 * forms including laminated / bound / sealed / golden looks.
 *
 *   const goods = createItemMesh(64);        capacity grows on its own
 *   scene.add(goods.mesh);                   (or add it to a group you move, e.g. a hand)
 *   each frame:
 *     goods.begin();
 *     carry.forEach((item, i) => goods.add(item, x, y + i * ITEM_STACK, z, yaw));      // y = underside of the sheet
 *     goods.addMatrix(item, matrix4);                                                  // free orientation
 *     goods.end();
 *   goods.dispose();
 *
 * Fixed slots (belts, storage) instead of begin/end: setCount(n), setLook(i, item), setPose(i, x, y, z, yaw, tilt, scale), commit().
 * A sheet is ITEM_SIZE.w x h x d metres, lies flat, its header points to -Z. No allocations per call.
 */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import type { Item } from '@/shared/types';
import { DECALS } from './atlas';
import { atlasTexture, detailTexture } from './atlas';

export const ITEM_SIZE = { w: 0.78, h: 0.13, d: 1.0 } as const;
/** Vertical distance between two sheets in a stack. */
export const ITEM_STACK = 0.14;

export interface ItemMesh {
  readonly mesh: THREE.InstancedMesh;
  readonly count: number;
  begin(): void;
  add(item: Item, x: number, y: number, z: number, yaw?: number, tilt?: number, scale?: number): void;
  addMatrix(item: Item, m: THREE.Matrix4): void;
  end(): void;
  setCount(n: number): void;
  setLook(i: number, item: Item): void;
  /** Look as four packed numbers from packLook(), for callers that keep their own list. */
  addPacked(look: Float32Array, at: number, x: number, y: number, z: number, yaw: number, tilt: number, scale: number): void;
  /** Copies look and pose of instance `from` to `to` (swap-removal). */
  copy(from: number, to: number): void;
  setPose(i: number, x: number, y: number, z: number, yaw: number, tilt?: number, scale?: number): void;
  commit(): void;
  dispose(): void;
}

/** Per-vertex tag: 0 page body, 1 printed top, 2 laminate rim, 3 binding, 4 wax seal and ribbon. */
function geometry(far: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], tag: number[] = [], idx: number[] = [];
  // Bevel 0 = hard box. The first box is the shadow caster (see SHADOW_INDICES).
  const box = (cx: number, y0: number, cz: number, w: number, h: number, d: number, r: number, t: number, ry = 0) => {
    const b = pos.length / 3, H = [w / 2, h / 2, d / 2], cs = Math.cos(ry), sn = Math.sin(ry), cy = y0 + h / 2;
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
      const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1], q = [0, 1, 2].map((i) => s[i]! * (H[i]! - (i === a ? 0 : r))), n = [0, 0, 0]; n[a] = s[a]!;
      pos.push(cx + q[0]! * cs + q[2]! * sn, cy + q[1]!, cz - q[0]! * sn + q[2]! * cs); nor.push(n[0]! * cs + n[2]! * sn, n[1]!, -n[0]! * sn + n[2]! * cs);
      uv.push(q[0]! / w + 0.5, 0.5 - q[2]! / d); tag.push(t === 0 && a === 1 && s[1]! > 0 ? 1 : t);
    }
    const V = (c: number, a: number) => b + c * 3 + a;
    const tri = (i: number, j: number, k: number) => {
      const p = (n: number) => new THREE.Vector3(pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]), A = p(i), n = p(j).sub(A).cross(p(k).sub(A));
      if (n.dot(A.sub(new THREE.Vector3(cx, cy, cz))) >= 0) idx.push(i, j, k); else idx.push(i, k, j);
    };
    for (let a = 0; a < 3; a++) {
      const p = 1 << ((a + 1) % 3), q = 1 << ((a + 2) % 3);
      for (const f of [0, 1 << a]) { if (a === 1 && f === 0 && (t !== 0 || far)) continue; tri(V(f, a), V(f | p, a), V(f | p | q, a)); tri(V(f, a), V(f | p | q, a), V(f | q, a)); }
      if (r > 0) for (let e = 0; e < 4; e++) { const c0 = (e & 1 ? p : 0) | (e & 2 ? q : 0), c1 = c0 | (1 << a), f = (a + 1) % 3, g = (a + 2) % 3; tri(V(c0, f), V(c1, f), V(c1, g)); tri(V(c0, f), V(c1, g), V(c0, g)); }
    }
    if (r > 0) for (let c = 0; c < 8; c++) tri(V(c, 0), V(c, 1), V(c, 2));
  };
  const { w, h, d } = ITEM_SIZE;
  if (far) box(0, 0, 0, w, h, d, 0, 0); else {
  box(0.012, 0, -0.01, w * 0.97, h * 0.46, d * 0.97, 0, 0, 0.035); // two slightly twisted halves read as a pile of pages
  box(0, h * 0.42, 0, w, h * 0.58, d, 0.022, 0, -0.015);
  box(0, h * 0.25, 0, w + 0.07, h * 0.4, d + 0.07, 0, 2);
  box(-w / 2 + 0.04, -0.004, 0, 0.13, h + 0.02, d + 0.015, 0, 3);
  box(0.17, h - 0.004, 0.24, 0.24, 0.045, 0.24, 0, 4, 0.5); box(0.17, h - 0.006, 0.24, 0.24, 0.045, 0.24, 0, 4, 0.5 + Math.PI / 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aTag', new THREE.Float32BufferAttribute(tag, 1)); g.setIndex(idx);
  return g;
}
const rect = (r: readonly number[]) => `vec4(${r.map((v) => v.toFixed(6)).join(',')})`;
const VS = /* glsl */ `
attribute float aTag; attribute vec4 aLook; // kind, laminated, bound, sealed + 2 * golden
flat varying vec4 vLook; flat varying float vTag; varying vec2 vPage; varying vec3 vObj;
bool hiddenPart() { return (aTag > 1.5 && aTag < 2.5 && aLook.y < 0.5) || (aTag > 2.5 && aTag < 3.5 && aLook.z < 0.5) || (aTag > 3.5 && mod(aLook.w, 2.0) < 0.5); }`;
/** In the shadow pass only the first (hard) box is drawn: 12 triangles per sheet. */
const SHADOW_INDICES = 36;
let mat: THREE.MeshStandardMaterial | null = null, dep: THREE.MeshDepthMaterial | null = null, geoNear: THREE.BufferGeometry | null = null, geoFar: THREE.BufferGeometry | null = null;
function material(): THREE.MeshStandardMaterial {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial(); mat.defines = { ...mat.defines, USE_UV: '' };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uAtlas = { value: atlasTexture() }; s.uniforms.uDetail = { value: detailTexture() };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VS}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLook = aLook; vTag = aTag; vPage = uv; vObj = position; if (hiddenPart()) transformed = vec3(0.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uAtlas, uDetail; flat varying vec4 vLook; flat varying float vTag; varying vec2 vPage; varying vec3 vObj; float iR = 0.9, iM = 0.0; vec3 iG = vec3(0.0);`)
      .replace('#include <color_fragment>', `{
        bool gold = vLook.w > 1.5; vec3 paper = vLook.x < 0.5 ? vec3(0.93, 0.89, 0.79) : vLook.x < 1.5 ? vec3(0.96, 0.92, 0.82) : vec3(0.97, 0.94, 0.86); vec3 c = paper;
        if (gold) { c = vec3(1.0, 0.60, 0.075); iM = 0.75; iR = 0.3; iG = vec3(0.30, 0.15, 0.01); }
        float ln = abs(fract(vObj.y * 46.0) - 0.5) * 2.0; if (vTag < 0.5) c *= 0.74 + 0.26 * smoothstep(0.1, 0.55, ln);
        if (vTag > 0.5 && vTag < 1.5) {
          vec2 q = clamp(vPage, 0.0, 1.0);
          if (vLook.x > 0.5) { vec4 r = vLook.x > 1.5 ? ${rect(DECALS.stamped)} : ${rect(DECALS.form)}; vec2 p = (q - 0.5) / 0.93 + 0.5;
            if (all(greaterThan(p, vec2(0.0))) && all(lessThan(p, vec2(1.0)))) { vec4 k = textureGrad(uAtlas, mix(r.xy, r.zw, p), dFdx(p) * 0.115, dFdy(p) * 0.115); c = mix(c * (1.0 - k.a) + k.rgb, c, gold ? 0.35 : 0.0); } }
          else { vec2 b = abs(q - 0.5); c *= 0.95 + 0.05 * texture2D(uDetail, q * 0.7).a; c *= 1.0 - 0.10 * step(0.44, max(b.x, b.y)) ; }
          if (vLook.y > 0.5) { iR = 0.12; float g = smoothstep(0.03, 0.0, abs(fract(q.x * 0.8 + q.y * 0.5) - 0.5) - 0.06); c = mix(c, vec3(0.80, 0.93, 0.98), 0.16 + 0.22 * g); }
        }
        if (vTag > 1.5 && vTag < 2.5) { c = vec3(0.42, 0.70, 0.80); iR = 0.08; iM = 0.1; }
        if (vTag > 2.5 && vTag < 3.5) { c = gold ? vec3(0.45, 0.05, 0.03) : vec3(0.035, 0.095, 0.24); iM = 0.0; iR = 0.6; iG = vec3(0.0); float st = abs(fract(vPage.y * 7.0) - 0.5); if (st < 0.11) { c = vec3(0.70, 0.40, 0.05); iM = 0.8; iR = 0.3; } }
        if (vTag > 3.5) { c = vec3(0.56, 0.035, 0.022); iM = 0.0; iR = 0.3; iG = vec3(0.0); vec2 b = vPage - 0.5; float r = length(b); if (r < 0.36) { c = vec3(1.0, 0.56, 0.07); iM = 0.8; iR = 0.25; } }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = iR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = iM;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += iG;');
  };
  mat.customProgramCacheKey = () => 'goods';
  return mat;
}
function depthMaterial(): THREE.MeshDepthMaterial {
  if (dep) return dep;
  dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  dep.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\n if (hiddenPart()) transformed = vec3(0.0);'); };
  dep.customProgramCacheKey = () => 'goodsDepth';
  return dep;
}

export function packLook(it: Item, out: Float32Array, o: number): void {
  const r = it.refinements;
  out[o] = it.kind === 'paper' ? 0 : it.kind === 'form' ? 1 : 2; out[o + 1] = r.includes('laminated') ? 1 : 0; out[o + 2] = r.includes('bound') ? 1 : 0; out[o + 3] = (r.includes('sealed') ? 1 : 0) + (it.golden ? 2 : 0);
}
/** far = one hard box per sheet (10 triangles) for goods in the distance. */
export function createItemMesh(capacity = 64, far = false): ItemMesh {
  const geo = far ? (geoFar ??= geometry(true)) : (geoNear ??= geometry(false));
  let cap = 0, look!: THREE.InstancedBufferAttribute, mesh!: THREE.InstancedMesh, count = 0;
  const make = (n: number) => {
    const g = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]!); g.setIndex(geo.index);
    const l = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); l.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aLook', l);
    const mats = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); mats.setUsage(THREE.DynamicDrawUsage);
    if (mesh) { l.array.set(look.array); mats.array.set(mesh.instanceMatrix.array); mesh.geometry.dispose(); mesh.dispose(); mesh.geometry = g; mesh.instanceMatrix = mats; }
    else { mesh = new THREE.InstancedMesh(g, material(), n); mesh.instanceMatrix = mats; mesh.customDepthMaterial = depthMaterial(); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, SHADOW_INDICES); mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, Infinity); }
    look = l; cap = n;
  };
  make(Math.max(4, capacity)); mesh.count = 0; mesh.visible = false;
  const setLook = (i: number, it: Item) => { packLook(it, look.array as Float32Array, i * 4); look.needsUpdate = true; };
  const setPose = (i: number, x: number, y: number, z: number, yaw: number, tilt = 0, s = 1) => {
    const a = mesh.instanceMatrix.array, o = i * 16, c = Math.cos(yaw), n = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt); // Ry * Rx
    a[o] = c * s; a[o + 1] = 0; a[o + 2] = -n * s; a[o + 3] = 0; a[o + 4] = n * st * s; a[o + 5] = ct * s; a[o + 6] = c * st * s; a[o + 7] = 0;
    a[o + 8] = n * ct * s; a[o + 9] = -st * s; a[o + 10] = c * ct * s; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  };
  const setCount = (n: number) => { if (n > cap) make(Math.max(n, cap * 2)); count = n; mesh.count = n; mesh.visible = n > 0; };
  const commit = () => { mesh.instanceMatrix.needsUpdate = true; };
  return {
    get mesh() { return mesh; }, get count() { return count; },
    begin() { count = 0; },
    add(item, x, y, z, yaw = 0, tilt = 0, scale = 1) { if (count === cap) { mesh.count = count; make(cap * 2); } setLook(count, item); setPose(count++, x, y, z, yaw, tilt, scale); },
    addPacked(l, at, x, y, z, yaw, tilt, scale) { if (count === cap) { mesh.count = count; make(cap * 2); } const a = look.array, o = count * 4; a[o] = l[at]!; a[o + 1] = l[at + 1]!; a[o + 2] = l[at + 2]!; a[o + 3] = l[at + 3]!; look.needsUpdate = true; setPose(count++, x, y, z, yaw, tilt, scale); },
    addMatrix(item, m) { if (count === cap) make(cap * 2); setLook(count, item); m.toArray(mesh.instanceMatrix.array, count++ * 16); },
    end() { mesh.count = count; mesh.visible = count > 0; commit(); },
    setCount, setLook, setPose, commit,
    copy(f, t) { mesh.instanceMatrix.array.copyWithin(t * 16, f * 16, f * 16 + 16); look.array.copyWithin(t * 4, f * 4, f * 4 + 4); look.needsUpdate = true; },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); },
  };
}
