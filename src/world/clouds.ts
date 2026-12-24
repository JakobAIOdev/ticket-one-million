import * as THREE from 'three';
import type { RenderCtx } from '@/shared/render';
import { GeoBuilder, WORLD_UNIFORMS, noiseTexture, rng, xf, type Part } from './kit';

/** Chunky cumulus built from overlapping puffs with flat bottoms, drifting slowly. One instanced draw call per shape. */
export function createClouds(ctx: RenderCtx): Part {
  WORLD_UNIFORMS.uNoise.value ??= noiseTexture();
  const group = new THREE.Group(), r = rng(4711), SHAPES = 3, EACH = 5, HALF = 1300;
  const mat = new THREE.ShaderMaterial({
    fog: false, transparent: true,
    uniforms: { ...WORLD_UNIFORMS, uSun: { value: ctx.sunDir.clone().normalize() } },
    vertexShader: `uniform float uTime; varying vec3 vN, vW; varying float vY;
      void main(){ vec4 w = instanceMatrix * vec4(position, 1.0); w.x = mod(w.x + uTime * 1.6 + ${HALF}.0, ${HALF * 2}.0) - ${HALF}.0;
        vN = normalize(mat3(instanceMatrix) * normal); vW = w.xyz; vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uSun; uniform sampler2D uNoise; varying vec3 vN, vW; varying float vY;
      void main(){ vec3 d = vW - cameraPosition; float dist = length(d); d /= dist;
        vec3 n = normalize(vN + (texture2D(uNoise, vW.xy * 0.006 + vW.z * 0.004).rgb - 0.5) * 0.9);
        float sun = smoothstep(-0.35, 0.9, dot(n, uSun)), low = smoothstep(-0.1, 0.65, vY);
        vec3 c = mix(vec3(0.52, 0.55, 0.70), vec3(1.75, 1.42, 1.08), sun * (0.25 + 0.75 * low));
        c = mix(c, vec3(1.0, 0.80, 0.62), 0.25 * (1.0 - low));
        float rim = pow(1.0 - abs(dot(n, d)), 2.5); c += vec3(0.10, 0.08, 0.06) * rim;
        float haze = 1.0 - exp(-dist * 0.00085); haze = mix(haze, 1.0, 1.0 - smoothstep(0.03, 0.26, d.y));
        c = mix(c, mix(vec3(0.98, 0.76, 0.55), vec3(0.47, 0.62, 0.78), smoothstep(0.08, 0.7, d.y)), haze * 0.62);
        float a = smoothstep(0.02, 0.09, d.y) * (1.0 - smoothstep(1100.0, ${HALF}.0, max(abs(vW.x), abs(vW.z))));
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geos: THREE.BufferGeometry[] = [];
  for (let s = 0; s < SHAPES; s++) {
    const b = new GeoBuilder(), puff = new THREE.IcosahedronGeometry(1, 2), n = 9 + s * 2;
    puff.deleteAttribute('uv');
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1, big = (1 - Math.abs(u) ** 1.6) * 0.62 + 0.24 + r() * 0.12;
      b.add(puff, 0xffffff, xf(u * (1.5 + s * 0.35) + (r() - 0.5) * 0.25, big * 0.45 + r() * 0.12, (r() - 0.5) * 0.9, 0, 0, 0, big, big * 0.92, big));
    }
    for (let i = 0; i < 10; i++) { const u = (r() * 2 - 1) * (1.0 + s * 0.3), k = 0.2 + r() * 0.2, top = (1 - Math.abs(u / (1.5 + s * 0.35)) ** 1.6) * 0.95; b.add(puff, 0xffffff, xf(u, Math.max(0.12, top) + (r() - 0.5) * 0.2, (r() - 0.5) * 1.1, 0, 0, 0, k)); }
    const g = b.build(), p = g.getAttribute('position'); // flatten the underside
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * 0.18);
    geos.push(g);
    const m = new THREE.InstancedMesh(g, mat, EACH); m.frustumCulled = false; m.renderOrder = -1000; // first of the transparent list, right after the sky
    for (let i = 0; i < EACH; i++) {
      const a = ((i + s / SHAPES) / EACH) * Math.PI * 2 + r() * 0.4, d = 560 + r() * 560, k = 34 + r() * 48;
      m.setMatrixAt(i, xf(Math.cos(a) * d, 150 + r() * 170 + d * 0.10, Math.sin(a) * d - 60, r() * 6.28, 0, 0, k, k * (0.75 + r() * 0.3), k));
    }
    group.add(m);
  }
  return { group, dispose: () => { geos.forEach((g) => g.dispose()); mat.dispose(); } };
}
