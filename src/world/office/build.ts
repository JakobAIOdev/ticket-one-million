/** Building blocks for the Office: spiral sweeps, frames on the spiral wall, arches, the jointed concrete material. */
import * as THREE from 'three';
import { OFFICE } from '@/shared/types';
import { PAL, tint } from '@/shared/render';
import { GeoBuilder, surface, xf, type ColorFn } from '../kit';
import { HALF, RISE, TAU, rAt, yAt } from './maths';

export type Col = number | THREE.Color | ColorFn;
export const C = {
  wall: tint(PAL.concrete, 0.12), wallHi: tint(PAL.concrete, 0.4), wallLo: tint(PAL.concreteDark, 0.05), dark: tint(PAL.concreteDark, -0.45), deep: tint(PAL.woodDark, -0.35),
  floor: tint(PAL.paving, 0.12), floorLo: tint(PAL.pavingAlt, -0.12), terra: new THREE.Color(PAL.terracotta), terraHi: tint(PAL.terracotta, 0.25), terraLo: tint(PAL.terracotta, -0.3),
  sage: tint(PAL.sage, 0.1), sageHi: tint(PAL.sage, 0.45), sageLo: tint(PAL.sage, -0.3), blue: new THREE.Color(PAL.officeBlue), blueDark: new THREE.Color(PAL.officeBlueDark), blueHi: tint(PAL.officeBlue, 0.45),
  brass: new THREE.Color(PAL.brass), brassHi: tint(PAL.gold, 0.2), paper: new THREE.Color(PAL.paper), wood: new THREE.Color(PAL.wood), warm: new THREE.Color(1, 0.62, 0.24), ink: new THREE.Color(PAL.ink),
} as const;
export const mix = (a: THREE.Color, b: THREE.Color, k: number): THREE.Color => a.clone().lerp(b, k);

/** Output meshes: big shapes that cast shadows (three height sections, so far ones can be culled), small detail, brass, light. */
export class Layers {
  low = new GeoBuilder(); mid = new GeoBuilder(); top = new GeoBuilder();
  detail = new GeoBuilder(); metal = new GeoBuilder(); glow = new GeoBuilder();
  big(y: number): GeoBuilder { return y < 40 ? this.low : y < 88 ? this.mid : this.top; }
}

/** A spot on the wall below the ramp at angle t: local x along the wall (to the right), y absolute height, z outwards from the wall face. */
export interface Frame { t: number; R: number; yb: number; yt: number; put(x: number, y: number, z: number, ry?: number, rx?: number, rz?: number, sx?: number, sy?: number, sz?: number): THREE.Matrix4 }
export function frameAt(t: number): Frame {
  const R = rAt(t) + HALF, m = new THREE.Matrix4().makeRotationY(-t).setPosition(OFFICE.x - Math.sin(t) * R, 0, OFFICE.z + Math.cos(t) * R);
  return { t, R, yb: t < TAU ? 0 : yAt(t - TAU), yt: yAt(t), put: (x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) => m.clone().multiply(xf(x, y, z, ry, rx, rz, sx, sy, sz)) };
}

type Row = [r: number, y: number, color: THREE.Color];
/** Sweeps a profile along the spiral. Rows run bottom to top on outward faces, then inwards. Hard edges between rows, smooth along. */
export function sweep(b: (y: number) => GeoBuilder, t0: number, t1: number, seg: number, profile: (t: number) => Row[], sections = 1): void {
  for (let s = 0; s < sections; s++) {
    const a0 = t0 + ((t1 - t0) * s) / sections, a1 = t0 + ((t1 - t0) * (s + 1)) / sections, n = Math.max(1, Math.round(((a1 - a0) * rAt((a0 + a1) / 2)) / seg));
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], cols: THREE.Color[] = [];
    const prof = Array.from({ length: n + 1 }, (_, i) => profile(a0 + ((a1 - a0) * i) / n)), m = prof[0]!.length;
    for (let j = 0; j + 1 < m; j++) for (let i = 0; i <= n; i++) {
      const t = a0 + ((a1 - a0) * i) / n, p = prof[i]![j]!, q = prof[i]![j + 1]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nr = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l, sx = -Math.sin(t), sz = Math.cos(t);
      for (const v of [p, q]) { pos.push(OFFICE.x + sx * v[0], v[1], OFFICE.z + sz * v[0]); nor.push(sx * nr, ny, sz * nr); cols.push(v[2]); }
      if (i < n) { const o = pos.length / 3 - 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    let c = 0; b(prof[0]![0]![1]).add(g, () => cols[c++]!);
  }
}

/** Flat quads/fans with face normals. Points counter-clockwise seen from outside. */
export function polys(list: number[][][]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const f of list) for (let i = 1; i + 1 < f.length; i++) {
    const [p, q, r] = [f[0]!, f[i]!, f[i + 1]!];
    a.set(q[0]! - p[0]!, q[1]! - p[1]!, q[2]! - p[2]!); b.set(r[0]! - p[0]!, r[1]! - p[1]!, r[2]! - p[2]!); a.cross(b).normalize();
    for (const v of [p, q, r]) { pos.push(v[0]!, v[1]!, v[2]!); nor.push(a.x, a.y, a.z); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
/** Outline of an arched opening of width w and total height h, from bottom right over the top to bottom left. */
export function archLine(w: number, h: number, n = 10): [number, number][] {
  const r = w / 2, s = h - r, out: [number, number][] = [[r, 0]];
  for (let i = 0; i <= n; i++) { const a = (Math.PI * i) / n; out.push([Math.cos(a) * r, s + Math.sin(a) * r]); }
  out.push([-r, 0]); return out;
}
/** Raised frame around an arch: reveal, front, outer side. Stands from z = 0 to z = d; origin at the foot of the opening. */
export function archFrame(w: number, h: number, th: number, d: number, n = 10): THREE.BufferGeometry {
  const A = archLine(w, h, n), B = archLine(w + th * 2, h + th, n), f: number[][][] = [];
  for (let i = 0; i + 1 < A.length; i++) {
    const [a, a2, b, b2] = [A[i]!, A[i + 1]!, B[i]!, B[i + 1]!];
    f.push([[a[0], a[1], d], [b[0], b[1], d], [b2[0], b2[1], d], [a2[0], a2[1], d]]);
    f.push([[a[0], a[1], 0], [a[0], a[1], d], [a2[0], a2[1], d], [a2[0], a2[1], 0]]);
    f.push([[b[0], b[1], d], [b[0], b[1], 0], [b2[0], b2[1], 0], [b2[0], b2[1], d]]);
  }
  return polys(f);
}
export function archFill(w: number, h: number, z = 0, n = 10): THREE.BufferGeometry { return polys([[[0, 0, z], ...archLine(w, h, n).map(([x, y]) => [x, y, z])]]); }
/** Open prism (front, sides, top, bottom; no back) for reliefs glued to a wall: 10 triangles. Origin bottom centre, back at z = 0. */
export function slab(w: number, h: number, d: number, ch = 0.12): THREE.BufferGeometry {
  const x = w / 2, c = Math.min(ch, x * 0.4, d * 0.6);
  return polys([
    [[-x + c, 0, d], [x - c, 0, d], [x - c, h, d], [-x + c, h, d]],
    [[x - c, 0, d], [x, 0, d - c], [x, h, d - c], [x - c, h, d]], [[-x, 0, d - c], [-x + c, 0, d], [-x + c, h, d], [-x, h, d - c]],
    [[x, 0, d - c], [x, 0, 0], [x, h, 0], [x, h, d - c]], [[-x, 0, 0], [-x, 0, d - c], [-x, h, d - c], [-x, h, 0]],
    [[-x, h, 0], [-x, h, d - c], [-x + c, h, d], [x - c, h, d], [x, h, d - c], [x, h, 0]], [[x, 0, 0], [x, 0, d - c], [x - c, 0, d], [-x + c, 0, d], [-x, 0, d - c], [-x, 0, 0]],
  ]);
}

/** Baked occlusion for things on a wall: darker near the ramp below and under the cornice. */
export function wallShade(c: THREE.Color, yb: number, yt: number): ColorFn {
  const lo = mix(c, C.dark, 0.6), o = new THREE.Color();
  return (p, n) => { const k = THREE.MathUtils.smoothstep(p.y, yb - 1, yb + 5) * (1 - 0.75 * THREE.MathUtils.smoothstep(p.y, yt - 5, yt - 1.8)); o.copy(lo).lerp(c, k); if (n.y < -0.5) o.lerp(C.dark, 0.5); return o; };
}

let joint: THREE.MeshStandardMaterial | null = null;
/** The kit's concrete plus big cast blocks around the tower axis: joints with a light lower lip, and a slightly different tone per block. */
export function facadeMaterial(): THREE.MeshStandardMaterial {
  if (joint) return joint;
  const base = surface('concrete'), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = (s, r) => {
    base.onBeforeCompile(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec3 an = abs(normalize(vWn)); float wallK = 1.0 - smoothstep(0.35, 0.6, an.y), flr = smoothstep(0.8, 0.95, an.y);
        vec2 q = vWp.xz - vec2(${OFFICE.x.toFixed(1)}, ${OFFICE.z.toFixed(1)}); float R = max(length(q), 1.0);
        float n = max(6.0, floor(6.28318 * (floor(R / 3.0 + 0.5) * 3.0) / 3.7 + 0.5)), row = vWp.y / ${(RISE / 10).toFixed(4)}, fr = floor(row);
        float u = (atan(q.x, q.y) / 6.28318 + 0.5) * n + 0.5 * mod(fr, 2.0) * wallK, cu = floor(u);
        float du = min(u - cu, 1.0 - u + cu) * 6.28318 * R / n, dv = (row - fr) * ${(RISE / 10).toFixed(4)}, dt = ${(RISE / 10).toFixed(4)} - dv;
        float px = length(fwidth(vWp)) * 0.8 + 1e-4, fade = min(1.0, 0.14 / px);
        float ln = 1.0 - smoothstep(0.035, 0.035 + px, mix(du, min(du, min(dv, dt)), wallK));
        float lip = (1.0 - smoothstep(0.08, 0.10 + px, dt)) * wallK * (1.0 - ln);
        float id = fract(sin(dot(vec2(cu, mix(floor(R / 6.0), fr, wallK)), vec2(12.9898, 78.233))) * 43758.5453);
        float k = max(wallK, flr * 0.7) * (1.0 - smoothstep(64.4, 64.8, R)); // only on the tower itself
        ln *= step(R, 64.6); lip *= step(R, 64.6);
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.90, 0.87, 0.82), vec3(1.07, 1.06, 1.03), id), k);
        diffuseColor.rgb *= 1.0 - ln * 0.42 * fade * k; diffuseColor.rgb *= 1.0 + lip * 0.10 * fade; }`);
  };
  m.customProgramCacheKey = () => 'office-facade';
  return (joint = m);
}
