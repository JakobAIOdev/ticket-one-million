/** The city that waits with you: three hazy rings of pastel brutalist blocks, one mesh. Haze does the layering. */
import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import type { WorldDeps } from './index';
import { GeoBuilder, WORLD_UNIFORMS, noiseTexture, rng, xf, type Part } from './kit';
import { terrainHeight } from './landLayout';

const TONES = [0xe6d2ac, 0xdcb596, 0xc9c3a4, 0xb9c4c2, 0xe0c3b0, 0xcfd0b4, 0xeadfc4, 0xd8a184];

export function createSkyline(_d: WorldDeps): Part {
  WORLD_UNIFORMS.uNoise.value ??= noiseTexture();
  const b = new GeoBuilder(), r = rng(1234), unit = new THREE.BoxGeometry(1, 1, 1); unit.translate(0, 0.5, 0);
  let base = 0, m = new THREE.Matrix4();
  const box = (w: number, h: number, d: number, c: THREE.Color, x = 0, y = 0, z = 0, ry = 0, rz = 0) => { b.add(unit, c, m.clone().multiply(xf(x, base + y, z, ry, 0, rz, w, h, d))); };
  const cyl = (rt: number, rb: number, h: number, c: THREE.Color, x: number, y: number, z: number, seg = 10) => { b.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, m.clone().multiply(xf(x, base + y + h / 2, z))); };
  const kinds: ((w: number, h: number, c: THREE.Color, k: THREE.Color) => void)[] = [
    (w, h, c, k) => { box(w, h, w * 0.7, c); box(w * 1.12, h * 0.16, w * 0.82, k, 0, h * 0.84); box(w * 0.2, h * 1.12, w * 0.2, k, w * 0.38, 0, w * 0.3); },                       // top-heavy slab
    (w, h, c, k) => { for (let i = 0; i < 4; i++) box(w * (1.25 - i * 0.26), h * (0.36 + i * 0.21), w * (0.9 - i * 0.16), i % 2 ? k : c, i * w * 0.07); },                            // ziggurat
    (w, h, c, k) => { box(w * 0.42, h, w * 0.5, c, -w * 0.4); box(w * 0.42, h * 0.8, w * 0.5, c, w * 0.4); for (const y of [0.3, 0.55, 0.72]) box(w * 0.9, h * 0.06, w * 0.32, k, 0, h * y); }, // twins with bridges
    (w, h, c, k) => { for (let i = 0; i < 6; i++) box(w * (i % 2 ? 0.78 : 1), h / 6.2, w * (i % 2 ? 0.6 : 0.8), i % 2 ? k : c, (i % 3) * w * 0.05, (i * h) / 6); },                    // stacked trays
    (w0, h, c, k) => { const w = Math.min(w0 * 0.5, h * 0.42); cyl(w * 0.45, w * 0.5, h, c, 0, 0, 0, 12); cyl(w * 0.62, w * 0.5, h * 0.12, k, 0, h * 0.9, 0, 12); cyl(w * 0.1, w * 0.42, h * 0.1, k, 0, h * 1.02, 0, 12); },      // drum
    (w, h, c, k) => { box(w * 1.9, h * 0.42, w * 0.8, c); for (let i = 0; i < 5; i++) box(w * 0.26, h * 0.2, w * 0.85, k, (i - 2) * w * 0.38, h * 0.42); },                          // archive hall
  ];
  const clock = (h: number, c: THREE.Color, k: THREE.Color) => { const w = h * 0.17; box(w, h, w, c); box(w * 1.35, w * 1.5, w * 1.35, k, 0, h * 0.8); b.add(new THREE.ConeGeometry(w * 0.95, w * 1.5, 4), new THREE.Color(PAL.terracotta), m.clone().multiply(xf(0, base + h * 0.8 + w * 2.25, 0, Math.PI / 4)));
    for (const s of [-1, 1]) { const f = new THREE.CircleGeometry(w * 0.52, 18); b.add(f, new THREE.Color(0xfff6e0), m.clone().multiply(xf(0, base + h * 0.8 + w * 0.75, s * w * 0.69, s < 0 ? Math.PI : 0))); box(w * 0.07, w * 0.4, 0.4, new THREE.Color(0x3d3a4a), 0, h * 0.8 + w * 0.75, s * w * 0.7); box(w * 0.3, w * 0.07, 0.4, new THREE.Color(0x3d3a4a), s * w * 0.13, h * 0.8 + w * 0.72, s * w * 0.7); } };
  const crane = (h: number, c: THREE.Color) => { box(h * 0.035, h, h * 0.035, c); box(h * 0.8, h * 0.03, h * 0.03, c, h * 0.22, h * 0.94); box(h * 0.1, h * 0.09, h * 0.07, c, -h * 0.15, h * 0.87); box(h * 0.03, h * 0.14, h * 0.03, c, 0, h); b.add(unit, c, m.clone().multiply(xf(h * 0.02, base + h * 1.12, 0, 0, 0, -1.9, h * 0.012, h * 0.5, h * 0.012))); box(h * 0.008, h * 0.3, h * 0.008, c, h * 0.5, h * 0.64); };
  const chimney = (h: number, c: THREE.Color) => { cyl(h * 0.05, h * 0.085, h, c, 0, 0, 0); cyl(h * 0.058, h * 0.058, h * 0.05, new THREE.Color(PAL.terracotta), 0, h * 0.86, 0); };

  // rings around the middle of the site; a dip straight north keeps the Office alone against the sky
  for (const [R, step, h0, h1, light] of [[350, 0.095, 20, 42, 0.02], [510, 0.07, 40, 84, 0.12], [700, 0.058, 74, 150, 0.22]] as const) {
    let a = r() * 0.05; while (a < Math.PI * 2) {
      const q = R * (0.94 + r() * 0.14), x = Math.sin(a) * q, z = -60 - Math.cos(a) * q, north = Math.exp(-Math.pow(Math.atan2(Math.sin(a), Math.cos(a)) / 0.24, 2)), cluster = 0.55 + 0.45 * Math.sin(a * 5 + R) * Math.sin(a * 2.3 + 1);
      const h = (h0 + (h1 - h0) * r() * r()) * (0.72 + cluster * 0.6) * (1 - north * 0.55), w = h * (0.42 + r() * 0.35) + 9, tone = TONES[Math.floor(r() * TONES.length)]!, c = tint(tone, light), k = tint(tone, light - 0.16);
      base = terrainHeight(x, z) - 6; m = xf(x, 0, z, -a + (r() - 0.5) * 0.7); const u = r();
      if (u < 0.045 && north < 0.2) clock(h1 * (0.95 + r() * 0.25), c, k); else if (u < 0.085) crane(h1 * 0.95, tint(PAL.brass, light)); else if (u < 0.13) chimney(h1 * 0.9, c); else if (u > 0.93) { /* a gap: sky */ } else kinds[Math.floor(r() * kinds.length)]!(w, h, c, k);
      a += step * (0.75 + r() * 0.7);
    }
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, WORLD_UNIFORMS);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSp; varying vec3 vSn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSp = position; vSn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSp; varying vec3 vSn; uniform sampler2D uNoise;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float u = dot(vSp.xz, normalize(vec2(-vSn.z, vSn.x) + 1e-4)), fy = fwidth(vSp.y), fu = fwidth(u);
          float wy = smoothstep(0.30, 0.30 + fy / 5.0 + 0.02, abs(fract(vSp.y / 5.0) - 0.5)), wx = smoothstep(0.16, 0.16 + fu / 4.0 + 0.02, abs(fract(u / 4.0) - 0.5));
          float win = (1.0 - wy) * wx * (1.0 - smoothstep(1.2, 4.0, max(fy, fu))) + 0.4 * smoothstep(1.2, 4.0, max(fy, fu));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.70, 0.78), win * step(abs(vSn.y), 0.5) * 0.8);
          diffuseColor.rgb *= 0.9 + 0.22 * texture2D(uNoise, vec2(u, vSp.y) * 0.011).r; }`); };
  mat.customProgramCacheKey = () => 'land-skyline';
  const g = b.build(), mesh = new THREE.Mesh(g, mat); mesh.name = 'skyline'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  return { group: mesh, dispose() { g.dispose(); mat.dispose(); unit.dispose(); } };
}
