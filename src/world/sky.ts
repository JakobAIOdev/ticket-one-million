import * as THREE from 'three';
import type { RenderCtx } from '@/shared/render';
import { WORLD_UNIFORMS, noiseTexture, type Part } from './kit';

/** Haze colour shared by fog and horizon; a touch peachier than PAL.fog so it survives the tone curve. */
export const HAZE = new THREE.Color(0xf8d8b0).multiplyScalar(1.38);

/** Gradient dome with a soft sun, haze band and slow stylised clouds (all in one shader, one draw call). */
export function createSky(ctx: RenderCtx): Part {
  WORLD_UNIFORMS.uNoise.value ??= noiseTexture();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...WORLD_UNIFORMS, uSun: { value: ctx.sunDir.clone().normalize() }, uTop: { value: new THREE.Color(0x86aed2) }, uHor: { value: HAZE.clone().lerp(new THREE.Color(1.25, 1.25, 1.25), 0.15) }, uFog: { value: HAZE.clone() } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uTop, uHor, uFog; uniform float uTime; uniform sampler2D uNoise;
      float puffs(vec2 p){ // rounded cumulus: big shape from low noise, lumpy edge from cells
        float base = texture2D(uNoise, p * 0.055 + vec2(uTime * 0.00035, 0.0)).r;
        vec4 c = texture2D(uNoise, p * 0.21 + vec2(uTime * 0.0006, 0.0)); vec4 d = texture2D(uNoise, p * 0.62);
        return base + (0.5 - c.a) * 0.16 + (0.5 - d.a) * 0.05; }
      void main(){
        vec3 d = normalize(vD); float h = max(d.y, 0.0);
        vec3 col = mix(uHor, uTop, smoothstep(0.03, 0.42, h)); col = mix(col, uTop * 0.86, smoothstep(0.5, 1.0, h));
        float s = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.72, 0.38) * (0.20 * pow(s, 6.0) + 0.35 * pow(s, 60.0)); col += vec3(1.0, 0.86, 0.6) * 5.0 * smoothstep(0.9993, 0.9997, s);
        if (d.y > 0.015) {
          vec2 p = d.xz / (d.y + 0.11);
          float n = puffs(p), lit = puffs(p + normalize(uSun.xz) * 0.16);
          float a = smoothstep(0.545, 0.60, n), core = smoothstep(0.58, 0.72, n);
          vec3 cl = mix(vec3(1.0, 0.955, 0.86), vec3(0.80, 0.77, 0.76), clamp(0.18 + (lit - n) * -1.5 + core * 0.35, 0.0, 1.0));
          cl = mix(cl, uHor * 1.02, 0.55 * (1.0 - smoothstep(0.05, 0.35, d.y)));
          col = mix(col, cl, a * 0.30 * smoothstep(0.03, 0.16, d.y));
        }
        col = mix(uFog, col, smoothstep(-0.01, 0.13, d.y));
        float fs = pow(max(0.0, dot(normalize(d.xz + 1e-4), normalize(uSun.xz))), 3.0);
        col = mix(col, col * vec3(1.10, 1.0, 0.84), fs * (1.0 - smoothstep(0.0, 0.3, d.y)));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), m); mesh.frustumCulled = false; mesh.renderOrder = 1000; // after opaque: cheap
  return { group: mesh, dispose: () => { mesh.geometry.dispose(); m.dispose(); } };
}
