/** The Fountain of Eternal Filing: a brass paper clip over a stone ink pad, fed by eight inkwells. */
import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { WORLD_UNIFORMS, bevelBox, groundShade, noiseTexture, xf } from './kit';
import type { Pen } from './landProps';

export function fountainStone(p: Pen): void {
  const C = PAL.concrete, B = 0x2f5f97;
  p.lathe([[8.25, 0], [8.25, 0.16], [8.0, 0.2], [7.95, 0.6], [8.12, 0.68], [8.12, 0.86], [7.95, 0.94], [7.35, 0.94], [7.2, 0.86], [7.2, 0.1]], groundShade(C, 0, 0.8, 0.35), 48); p.lathe([[8.02, 0.3], [8.05, 0.34], [8.05, 0.48], [8.02, 0.52]], PAL.terracotta, 48);
  p.geo(new THREE.CircleGeometry(7.3, 32), 0x3f8f98, xf(0, 0.14, 0, 0, -Math.PI / 2));
  p.lathe([[1.7, 0.1], [1.2, 0.7], [1.1, 1.4], [1.7, 1.75], [3.1, 2.1], [3.3, 2.25], [3.3, 2.45], [3.1, 2.5], [2.95, 2.4], [1.2, 2.2]], groundShade(C, 0.2, 2.2, 0.3), 32); p.box(2.3, 0.7, 1.7, PAL.terracotta, 0, 2.6, 0, 0, 0.12); p.box(1.9, 0.5, 1.3, C, 0, 3.15, 0, 0, 0.1);
  // the clip: one endless wire
  const c: [number, number, number][] = [[-1.05, 3.3, 0], [-1.05, 7.6, 0], [-0.72, 8.5, 0], [0, 8.85, 0], [0.72, 8.5, 0], [1.05, 7.6, 0], [1.05, 4.9, 0], [0.8, 4.2, 0], [0.22, 3.95, 0], [-0.36, 4.2, 0], [-0.55, 4.9, 0], [-0.55, 7.0, 0], [-0.36, 7.65, 0], [0.05, 7.85, 0], [0.42, 7.6, 0], [0.55, 7.0, 0], [0.55, 5.4, 0]];
  p.tube(c, 0.15, PAL.brass, 120, 9); p.ball(0.15, PAL.brass, 0.55, 5.4, 0, 1, p.s.metal, 8);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, x = Math.sin(a) * 6.2, z = Math.cos(a) * 6.2; p.lathe([[0.5, 0], [0.5, 0.55], [0.28, 0.72], [0.24, 0.85], [0.32, 0.9], [0.32, 1.0], [0.18, 1.0]], B, 10, p.s.metal, x, 0.12, z); }
  for (const [x, z, ry] of [[7.6, 1.2, 0.3], [-7.5, -1.6, 1.3], [1.4, 7.55, 0.9]] as const) p.geo(bevelBox(0.5, 0.05, 0.36, 0.02), tint(PAL.paper, -0.03), xf(x, 0.97, z, ry)); // somebody's forms, drying
}

/** All water in one mesh. aFlow: 0 = pool, 1 = falling. */
export function createWater(x: number, z: number): { mesh: THREE.Mesh; dispose(): void } {
  WORLD_UNIFORMS.uNoise.value ??= noiseTexture();
  const pos: number[] = [], nor: number[] = [], flow: number[] = [], uv: number[] = [], idx: number[] = [];
  const add = (g: THREE.BufferGeometry, f: number, m = xf()) => { const h = g.clone().applyMatrix4(m), P = h.getAttribute('position'), N = h.getAttribute('normal'), U = h.getAttribute('uv'), b = pos.length / 3;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(U.getX(i), U.getY(i)); flow.push(f); } const I = h.index!; for (let i = 0; i < I.count; i++) idx.push(b + I.getX(i)); h.dispose(); g.dispose(); };
  add(new THREE.RingGeometry(0.9, 7.25, 40, 1), 0, xf(0, 0.58, 0, 0, -Math.PI / 2)); add(new THREE.RingGeometry(0.4, 3.12, 28, 1), 0, xf(0, 2.42, 0, 0, -Math.PI / 2));
  add(new THREE.LatheGeometry([[3.5, 0.56], [3.46, 1.2], [3.4, 1.9], [3.33, 2.36], [3.2, 2.5], [3.0, 2.46]].map(([a, b]) => new THREE.Vector2(a, b)), 40), 1);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), pts: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) { const u = k / 8, r = 6.2 - u * 3.6; pts.push(new THREE.Vector3(s * r, 1.1 + u * 1.35 + 4 * 1.9 * u * (1 - u), c * r)); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.085, 6), 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1)); g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ color: 0x5fb9ba, roughness: 0.16, metalness: 0, transparent: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, WORLD_UNIFORMS);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFlow; varying float vFlow; varying vec3 vL; varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow; vL = position; vU = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFlow; varying vec3 vL; varying vec2 vU; uniform sampler2D uNoise; uniform float uTime; vec2 wN;')
      .replace('#include <color_fragment>', `
        float r = length(vL.xz), ang = atan(vL.x, vL.z);
        if (vFlow < 0.5) { vec2 p = vL.xz; float hi = step(1.5, vL.y);
          vec4 a = texture2D(uNoise, p * 0.11 + vec2(uTime * 0.020, uTime * 0.013)), b = texture2D(uNoise, p * 0.17 - vec2(uTime * 0.017, -uTime * 0.021));
          float c = 1.0 - smoothstep(0.0, 0.16, abs(a.a - b.a)); float rip = sin(r * 7.0 - uTime * 5.0) * exp(-abs(r - 3.5) * 0.9) * (1.0 - hi);
          vec3 col = mix(vec3(0.075, 0.33, 0.36), vec3(0.20, 0.55, 0.54), a.r * 0.6 + b.r * 0.5); col = mix(col, vec3(0.55, 0.86, 0.80), c * 0.42);
          float foam = smoothstep(0.55, 0.9, (1.0 - smoothstep(0.0, 0.85, abs(r - 3.6))) * (1.0 - hi) + 0.55 * smoothstep(6.95, 7.22, r) + b.g * 0.35 + rip * 0.12);
          diffuseColor.rgb = mix(col, vec3(0.95, 0.97, 0.92), foam * 0.85); diffuseColor.a = 0.94; wN = (vec2(a.g, b.g) - 0.5) * 0.5 + (p / max(r, 0.1)) * rip * 0.12;
        } else { float t = vFlow < 1.5 ? vL.y * 0.10 + uTime * 0.55 : vU.x * 0.35 - uTime * 0.75; vec2 q = vFlow < 1.5 ? vec2(ang * 1.9, t * 0.45) : vec2(vU.y * 0.5, t);
          float n = texture2D(uNoise, q).g * 0.6 + texture2D(uNoise, q * vec2(2.7, 1.6)).g * 0.4;
          float w = smoothstep(0.42, 0.62, n + (vFlow < 1.5 ? 0.18 * smoothstep(1.1, 0.5, vL.y) : 0.08)); diffuseColor.rgb = mix(vec3(0.24, 0.60, 0.62), vec3(0.96, 0.98, 0.95), w); diffuseColor.a = mix(0.42, 0.92, w); wN = vec2(n - 0.5) * 0.3; }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * vec3(wN.x, 0.0, wN.y));'); };
  m.customProgramCacheKey = () => 'land-water';
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x, 0, z); mesh.receiveShadow = true; mesh.renderOrder = 2; mesh.name = 'water';
  return { mesh, dispose() { g.dispose(); m.dispose(); } };
}
