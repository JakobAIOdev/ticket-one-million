import * as THREE from 'three';
import type { RenderCtx } from '@/shared/render';
import type { Quality } from '@/shared/types';
import { HAZE } from './sky';
import { patchShaders } from './shaderPatch';

/** PAL.sun shifted a little towards peach: cream surfaces turn khaki otherwise. */
const SUN = 0xffd8b0;
const NEAR = { low: { map: 1024, half: 34 }, medium: { map: 2048, half: 46 }, high: { map: 4096, half: 60 } } as const;
const FAR = { low: 0, medium: 2048, high: 4096 } as const;

/** Hemisphere + sun as two static-direction cascades + sky-coloured environment. */
export function createLighting(ctx: RenderCtx) {
  const { scene, renderer, camera } = ctx, dir = ctx.sunDir.clone().normalize();
  patchShaders(dir);
  scene.fog = new THREE.FogExp2(0xffffff, 0.0021); scene.fog.color.copy(HAZE);
  const hemi = new THREE.HemisphereLight(0xb9cdea, 0xc99a70, 0.8);
  const sun = new THREE.DirectionalLight(SUN, 4), far = new THREE.DirectionalLight(SUN, 4);
  sun.name = 'sunNear'; far.name = 'sunFar';
  const group = new THREE.Group(); group.add(hemi, sun, sun.target, far, far.target); scene.add(group);

  // environment: tiny gradient sky, gives brass and glass something to reflect and shadows a cool fill
  const envScene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  const domeMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { s: { value: dir } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 s; void main(){ vec3 n = normalize(d); vec3 c = mix(vec3(.95,.76,.50), vec3(.36,.50,.68), smoothstep(-.02,.6,n.y));
      c = mix(vec3(.42,.32,.21), c, smoothstep(-.12,.04,n.y)); c += vec3(6.,4.2,2.2) * pow(max(dot(n,s),0.), 60.); gl_FragColor = vec4(c,1.); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), domeMat);
  envScene.add(dome); const env = pmrem.fromScene(envScene, 0.02); pmrem.dispose(); dome.geometry.dispose(); domeMat.dispose();
  scene.environment = env.texture; scene.environmentIntensity = 0.42;

  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right), v = new THREE.Vector3();
  const setup = (l: THREE.DirectionalLight, half: number, depth: number) => { const c = l.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = depth; c.updateProjectionMatrix(); };
  const place = (l: THREE.DirectionalLight, x: number, y: number, z: number, dist: number, texel: number) => {
    v.set(x, y, z); const a = Math.round(v.dot(right) / texel) * texel - v.dot(right), b = Math.round(v.dot(up) / texel) * texel - v.dot(up);
    v.addScaledVector(right, a).addScaledVector(up, b); l.target.position.copy(v); l.position.copy(v).addScaledVector(dir, dist); l.updateMatrixWorld(); l.target.updateMatrixWorld();
  };
  let q: Quality | null = null, wait = 0, half = 46, texel = 0.05; const fwd = new THREE.Vector3();
  const setQuality = (n: Quality) => {
    if (n === q) return; q = n; const s = NEAR[n]; half = s.half; texel = (half * 2) / s.map;
    sun.castShadow = true; sun.shadow.mapSize.set(s.map, s.map); setup(sun, half, 320); sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0002; sun.shadow.radius = n === 'high' ? 3.2 : 2.2;
    const fm = FAR[n]; far.visible = fm > 0; far.castShadow = fm > 0; far.shadow.autoUpdate = false;
    if (fm) { far.shadow.mapSize.set(fm, fm); setup(far, 175, 700); far.shadow.normalBias = 0.25; far.shadow.bias = -0.0004; far.shadow.radius = 1.4; far.shadow.needsUpdate = true; }
    for (const l of [sun, far]) { l.shadow.map?.dispose(); l.shadow.map = null; }
  };
  setQuality(ctx.quality); place(far, 0, 20, -70, 400, 350 / 2048);
  return {
    group, sun, hemi,
    /** Re-render the static shadow map soon (scenery moved, zone opened, many machines built). */
    invalidate(): void { far.shadow.needsUpdate = true; },
    update(dt: number): void {
      setQuality(ctx.quality);
      camera.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1); fwd.normalize();
      const k = half * 0.62; place(sun, camera.position.x + fwd.x * k, Math.max(0, camera.position.y - 1.7), camera.position.z + fwd.z * k, 160, texel);
      if ((wait += dt) > 4) { wait = 0; if (far.visible) far.shadow.needsUpdate = true; }
    },
    dispose(): void { scene.remove(group); sun.dispose(); far.dispose(); env.dispose(); if (scene.environment === env.texture) scene.environment = null; scene.fog = null; },
  };
}
export type Lighting = ReturnType<typeof createLighting>;
