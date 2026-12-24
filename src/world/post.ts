/**
 * Renderer setup and post-processing. Own small chain instead of stacked addon passes:
 * scene (MSAA, HDR) → optional AO (high) → dual-filter bloom → one final pass (tone map, grade, vignette, dither).
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { RenderCtx } from '@/shared/render';
import type { Quality } from '@/shared/types';

const RATIO: Record<Quality, number> = { low: 1, medium: 1.25, high: 1.75 };
export function configureRenderer(renderer: THREE.WebGLRenderer, quality: Quality): void {
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, RATIO[quality]));
}

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FINAL = `varying vec2 vUv; uniform sampler2D tScene, tBloom, tAO; uniform float uBloom, uAO, uExposure, uAspect;
  float hash(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  // filmic curve with a soft shoulder; keeps pastel hues instead of bleaching them
  vec3 curve(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  void main(){
    vec3 c = texture2D(tScene, vUv).rgb;
    if (uAO > 0.0) { float ao = texture2D(tAO, vUv).r; c *= mix(vec3(1.0), mix(vec3(0.44, 0.34, 0.30), vec3(1.0), ao), uAO); }
    c += texture2D(tBloom, vUv).rgb * uBloom;
    c = curve(c * uExposure * 0.8);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);                                    // gentle contrast
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, 1.10);                                                    // a little more colour
    c = mix(c, c * vec3(0.95, 0.985, 1.09) + vec3(0.012, 0.012, 0.028) * 0.3, (1.0 - smoothstep(0.0, 0.42, l)) * 0.75); // cool, lifted shadows
    c = mix(c, c * vec3(1.03, 0.99, 0.95), smoothstep(0.4, 0.95, l));             // warm lights
    vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0); c *= 1.0 - 0.16 * smoothstep(0.25, 1.1, dot(q, q) * 2.4);
    gl_FragColor = vec4(max(c, 0.0), 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  }`;
const DOWN = `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uFirst;
  vec3 s(vec2 o){ vec3 c = min(texture2D(tIn, vUv + o * uPx).rgb, vec3(12.0));
    if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.95, 1.8, l); } return c; }
  void main(){ gl_FragColor = vec4((s(vec2(0.0)) * 4.0 + s(vec2(-1.0)) + s(vec2(1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0))) / 8.0, 1.0); }`;
const UP = `varying vec2 vUv; uniform sampler2D tIn, tAdd; uniform vec2 uPx;
  vec3 s(vec2 o){ return texture2D(tIn, vUv + o * uPx).rgb; }
  void main(){ vec3 c = s(vec2(-2.0,0.0)) + s(vec2(2.0,0.0)) + s(vec2(0.0,2.0)) + s(vec2(0.0,-2.0)) + 2.0 * (s(vec2(1.0)) + s(vec2(-1.0)) + s(vec2(1.0,-1.0)) + s(vec2(-1.0,1.0)));
    gl_FragColor = vec4(texture2D(tAdd, vUv).rgb * 0.55 + c / 12.0 * 0.75, 1.0); }`;
const AO = `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uProj, uInv; uniform vec2 uRes;
  vec3 vp(vec2 uv){ float z = texture2D(tDepth, uv).r; vec4 p = uInv * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  void main(){
    vec3 p = vp(vUv); if (-p.z > 130.0) { gl_FragColor = vec4(1.0); return; }
    vec2 e = 1.0 / uRes; vec3 r = vp(vUv + vec2(e.x, 0.0)) - p, l = p - vp(vUv - vec2(e.x, 0.0)), u = vp(vUv + vec2(0.0, e.y)) - p, d = p - vp(vUv - vec2(0.0, e.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    float R = clamp(-p.z * 0.06, 0.45, 5.0), a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, o = 0.0;
    float sr = min(R * uProj[1][1] * 0.5 / -p.z, 0.16);
    for (int i = 0; i < 12; i++) { float t = (float(i) + 0.5) / 12.0, an = a + float(i) * 2.39996; vec2 off = vec2(cos(an) * uRes.y / uRes.x, sin(an)) * sr * sqrt(t);
      vec3 v = vp(vUv + off) - p; float dd = length(v); o += max(0.0, dot(v, n) / max(dd, 1e-3) - 0.12) * (1.0 - smoothstep(R * 0.5, R * 1.6, dd)); }
    gl_FragColor = vec4(vec3(clamp(1.0 - o / 12.0 * 2.1 * (1.0 - smoothstep(45.0, 125.0, -p.z)), 0.0, 1.0)), 1.0);
  }`;
const BLUR = `varying vec2 vUv; uniform sampler2D tAO, tDepth; uniform vec2 uDir; uniform float uNear, uFar;
  float z(vec2 uv){ float d = texture2D(tDepth, uv).r; return uNear * uFar / (uFar - d * (uFar - uNear)); }
  void main(){ float c = z(vUv), s = 0.0, w = 0.0; for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float k = exp(-abs(z(uv) - c) * 6.0 / (0.3 + c * 0.05)) * (1.0 - abs(float(i)) * 0.2); s += texture2D(tAO, uv).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.0); }`;

export interface Composer { render(dt: number): void; setSize(w: number, h: number): void; setQuality(q: Quality): void; dispose(): void }
export function createComposer(ctx: RenderCtx): Composer {
  const { renderer, scene, camera } = ctx; let q: Quality = ctx.quality;
  const size = renderer.getSize(new THREE.Vector2()); let W = size.x, H = size.y;
  type RT = THREE.WebGLRenderTarget;
  let rt: RT | null = null, ao1: RT | null = null, ao2: RT | null = null, down: RT[] = [], up: RT[] = [];
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const mk = (fragmentShader: string, u: Record<string, unknown>) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])) });
  const fin = mk(FINAL, { tScene: null, tBloom: black, tAO: black, uBloom: 0.0, uAO: 0, uExposure: 1, uAspect: 1 });
  const dn = mk(DOWN, { tIn: null, uPx: new THREE.Vector2(), uFirst: 0 }), upm = mk(UP, { tIn: null, tAdd: null, uPx: new THREE.Vector2() });
  const ao = mk(AO, { tDepth: null, uProj: null, uInv: null, uRes: new THREE.Vector2() });
  const blur = mk(BLUR, { tAO: null, tDepth: null, uDir: new THREE.Vector2(), uNear: 0.1, uFar: 1000 });
  const quad = new FullScreenQuad(fin);
  const free = () => { rt?.depthTexture?.dispose(); for (const t of [rt, ao1, ao2, ...down, ...up]) t?.dispose(); ao1 = ao2 = null; down = []; up = []; };
  const build = () => {
    free(); const pr = renderer.getPixelRatio(), w = Math.max(2, Math.floor(W * pr)), h = Math.max(2, Math.floor(H * pr));
    rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q === 'low' ? 0 : 4 });
    if (q === 'high') { rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); const o = { depthBuffer: false }; ao1 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); ao2 = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); }
    if (q !== 'low') for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && b > 8; i++, a >>= 1, b >>= 1) { const o = { type: THREE.HalfFloatType, depthBuffer: false }; down.push(new THREE.WebGLRenderTarget(a, b, o)); up.push(new THREE.WebGLRenderTarget(a, b, o)); }
    fin.uniforms.uAspect!.value = w / h;
  };
  const U = (m: THREE.ShaderMaterial, k: string, v: unknown) => { m.uniforms[k]!.value = v; };
  const px = (m: THREE.ShaderMaterial, k: string, x: number, y: number) => { (m.uniforms[k]!.value as THREE.Vector2).set(x, y); };
  const pass = (m: THREE.ShaderMaterial, t: RT | null) => { quad.material = m; renderer.setRenderTarget(t); quad.render(renderer); };
  configureRenderer(renderer, q); build();
  return {
    render() {
      const auto = renderer.info.autoReset; renderer.info.autoReset = false; if (auto) renderer.info.reset(); // info covers the whole frame
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
      if (ao1 && ao2 && rt!.depthTexture) {
        const D = rt!.depthTexture, w = ao1.width, h = ao1.height;
        U(ao, 'tDepth', D); U(ao, 'uProj', camera.projectionMatrix); U(ao, 'uInv', camera.projectionMatrixInverse); px(ao, 'uRes', w, h); pass(ao, ao1);
        U(blur, 'tDepth', D); U(blur, 'uNear', camera.near); U(blur, 'uFar', camera.far);
        U(blur, 'tAO', ao1.texture); px(blur, 'uDir', 1 / w, 0); pass(blur, ao2); U(blur, 'tAO', ao2.texture); px(blur, 'uDir', 0, 1 / h); pass(blur, ao1); U(fin, 'tAO', ao1.texture);
      }
      const n = down.length;
      for (let i = 0; i < n; i++) { const src = i ? down[i - 1]! : rt!; U(dn, 'tIn', src.texture); px(dn, 'uPx', 1 / src.width, 1 / src.height); U(dn, 'uFirst', i ? 0 : 1); pass(dn, down[i]!); }
      for (let i = n - 2; i >= 0; i--) { const src = i === n - 2 ? down[n - 1]! : up[i + 1]!; U(upm, 'tIn', src.texture); U(upm, 'tAdd', down[i]!.texture); px(upm, 'uPx', 0.5 / src.width, 0.5 / src.height); pass(upm, up[i]!); }
      U(fin, 'tScene', rt!.texture); U(fin, 'tBloom', n > 1 ? up[0]!.texture : black); U(fin, 'uBloom', n > 1 ? 0.22 : 0); U(fin, 'uAO', ao1 ? 0.85 : 0); U(fin, 'uExposure', renderer.toneMappingExposure);
      pass(fin, null); renderer.info.autoReset = auto;
    },
    setSize(w, h) { W = w; H = h; renderer.setSize(w, h, false); build(); },
    setQuality(n) { if (n === q) return; q = n; ctx.quality = n; configureRenderer(renderer, n); renderer.setSize(W, H, false); build(); },
    dispose() { free(); for (const m of [fin, dn, upm, ao, blur]) m.dispose(); quad.dispose(); black.dispose(); },
  };
}
