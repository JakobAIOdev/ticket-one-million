/**
 * The ground: one mesh, one shader that paints paving, lawns, gravel and inlays from the world position, plus one mesh of
 * painted decals (footprints, queue lines, medallion). Everything is analytic and box-filtered, so nothing tiles or flickers.
 */
import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { ZONES } from '@/shared/types';
import type { WorldDeps } from './index';
import { WORLD_UNIFORMS, noiseTexture, type Part } from './kit';
import { createDecals } from './landDecals';
import { contactShadows } from './landPlan';
import { BANDSTAND, FOUNTAIN, STATUE, WALK, terrainHeight, zoneRect } from './landLayout';

const v3 = (c: THREE.Color | number) => { const k = typeof c === 'number' ? new THREE.Color(c) : c; return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };
const rect = (i: number) => { const r = zoneRect(i); return `vec4(${[(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2, (r.z1 - r.z0) / 2].map((n) => n.toFixed(2)).join(', ')})`; };

const HEAD = `
  varying vec3 vWp; uniform sampler2D uNoise; uniform float uTime; uniform vec4 uBorder; uniform float uFlash;
  vec3 gN; float gR;
  float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float box(vec2 p, vec4 r){ vec2 d = abs(p - r.xy) - r.zw; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
  // coverage of a line of half width w at distance d, for a pixel footprint f
  float ln(float d, float w, float f){ return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / f); }
  float rep(float x, float p, float w, float f){ return mix(ln((fract(x / p + 0.5) - 0.5) * p, w, f), 2.0 * w / p, smoothstep(0.35 * p, 0.9 * p, f)); }
  float fill(float d, float f){ return clamp(0.5 - d / f, 0.0, 1.0); }
  // slabs of S metres, some halved or quartered; returns brightness, writes the joint coverage and bevel normal
  float slabs(vec2 p, vec2 f, float S, out float joint, out vec2 bev){
    vec2 c = floor(p / S), q = p - c * S; float h = h12(c + 7.3);
    vec2 s = vec2(S) * (h < 0.40 ? vec2(1.0) : h < 0.62 ? vec2(0.5, 1.0) : h < 0.86 ? vec2(1.0, 0.5) : vec2(0.5));
    vec2 i = floor(q / s), l = q - i * s, e = min(l, s - l), sg = sign(l - s * 0.5);
    vec2 j = vec2(ln(e.x, 0.013, max(f.x, 0.004)), ln(e.y, 0.013, max(f.y, 0.004)));
    joint = max(j.x, j.y); float near = 1.0 - smoothstep(0.02, 0.09, max(f.x, f.y));
    bev = sg * (1.0 - smoothstep(0.012, 0.05, e)) * near;
    float t = h12(c * 2.0 + i + 0.5) - 0.5, t2 = h12(c * 2.0 + i + 31.7) - 0.5;
    return mix(1.0, 1.0 + t * 0.24 + step(0.40, t2) * 0.08, 1.0 - smoothstep(0.25 * S, 1.2 * S, max(f.x, f.y))); }
`;

const PAINT = `
  { vec2 p = vWp.xz, f = max(fwidth(p), vec2(1e-3)); float fm = max(f.x, f.y), dist = length(vWp - cameraPosition);
    vec4 n0 = texture2D(uNoise, p * 0.0061), n1 = texture2D(uNoise, p * 0.043 + 0.37), n2 = texture2D(uNoise, p * 0.37), n3 = texture2D(uNoise, p * 1.9);
    float wob = (n1.g - 0.5) * 0.5; float close = 1.0 - smoothstep(6.0, 34.0, dist);
    gN = vec3(0.0); gR = 0.95;

    // ---- regions as signed distances (negative inside) ----
    float dCorner = box(p, ${rect(0)}), dPlaza = box(p, ${rect(1)}), dPark = box(p, ${rect(2)}), dTerr = box(p, ${rect(3)}), dFore = box(p, ${rect(4)});
    float dProm = box(p, vec4(0.0, 45.5, 86.0, 10.0));
    float dTower = length(p - vec2(0.0, -150.0)) - 79.0, dAve = box(p, vec4(0.0, -70.0, 8.0, 20.0));
    float dRound = min(length(p - vec2(${FOUNTAIN.x.toFixed(1)}, ${FOUNTAIN.z.toFixed(1)})) - 14.5, box(p, vec4(0.0, 60.0, 5.0, 9.0)));
    float dPave = min(min(min(max(dFore, -max(dPark, -dPlaza)), dProm), min(dTower, dAve)), dRound);
    // gravel: ring walk around the site, garden loop, two round squares, the approach to the Office, park paths
    float wx = abs(p.x) - 113.0 - 2.6 * sin(p.y * 0.052), gz = p.y - 88.0 - 1.8 * sin(p.x * 0.071);
    float loop = max(abs(wx) - 1.7, abs(p.y + 16.0) - 105.0); loop = min(loop, max(abs(gz) - 1.7, abs(p.x) - 114.0));
    float dGrav = min(loop, max(abs(abs(p.x) - 83.5) - 3.6, abs(p.y + 5.0) - 57.0));
    dGrav = min(dGrav, min(length(p - vec2(${BANDSTAND.x.toFixed(1)}, ${BANDSTAND.z.toFixed(1)})), length(p - vec2(${STATUE.x.toFixed(1)}, ${STATUE.z.toFixed(1)}))) - 12.0);
    dGrav = min(dGrav, max(abs(p.y - 2.0) - 2.2, abs(abs(p.x) - 98.0) - 15.0));
    dGrav = min(dGrav, min(seg(p, vec2(-84.0, -61.0), vec2(-58.0, -62.0)), seg(p, vec2(-60.0, -62.0), vec2(0.0, -66.0))) - 2.9);
    dGrav = min(dGrav, seg(p, vec2(84.0, -61.0), vec2(8.0, -61.0)) - 2.4);
    float inPark = min(min(abs(p.y + 16.0 - 1.6 * sin(p.x * 0.11)) - 1.3, abs(length(p - vec2(-52.0, 8.0)) - 9.0) - 1.1), max(abs(p.x + 52.0 - 1.4 * sin(p.y * 0.13)) - 1.3, max(p.y + 1.0, -p.y - 24.0)));
    inPark = min(inPark, max(abs(p.x + 52.0) - 1.3, 17.0 - p.y)); inPark = min(inPark, max(abs(p.y - 8.0) - 1.3, 9.0 - abs(p.x + 52.0)));
    dGrav = min(dGrav, max(inPark, max(dPark, -dPlaza)));

    // ---- lawn ----
    vec3 g = mix(${v3(0x7d9450)}, ${v3(0x9aa662)}, smoothstep(0.3, 0.7, n1.r + (n0.r - 0.5) * 0.8));
    g = mix(g, ${v3(0xbfae6e)}, 0.45 * smoothstep(0.55, 0.75, n0.g + (n1.g - 0.5) * 0.4));
    float parkIn = fill(max(dPark, -dPlaza), 0.6);
    float mc = mix(p.x * 0.7071 + p.y * 0.7071, p.x, parkIn), ms = sin(mc * 1.5708); float mow = clamp(ms / max(0.25, fm * 1.5), -1.0, 1.0) * (1.0 - smoothstep(0.6, 2.2, fm));
    float flatL = 1.0 - smoothstep(0.5, 3.0, vWp.y);
    g *= 1.0 + mow * 0.075 * flatL;
    float blade = texture2D(uNoise, vec2(p.x * 4.1, p.y * 2.3)).b - 0.5, tuft = n3.g - 0.5;
    g *= 1.0 + (blade * 0.55 + tuft * 0.75) * close + (n2.g - 0.5) * 0.32;
    vec2 fc = floor(p * 1.6), fp = (fract(p * 1.6) - 0.5) / 1.6; float fh = h12(fc);          // daisies
    float daisy = step(0.90, fh) * smoothstep(0.35, 0.6, n1.a) * fill(length(fp - vec2(h12(fc + 3.0), h12(fc + 9.0)) * 0.3 + 0.15) - 0.035, max(fm, 0.012)) * (1.0 - smoothstep(9.0, 26.0, dist));
    g = mix(g, fh > 0.96 ? ${v3(0xf3cf55)} : ${v3(0xfbf5e4)}, daisy * (1.0 - parkIn * 0.6));
    // hills: a patchwork of soft fields
    vec2 fq = mat2(0.94, 0.34, -0.34, 0.94) * p + (n0.rg - 0.5) * 60.0; float fh2 = h12(floor(fq / vec2(95.0, 70.0)));
    vec3 field = fh2 < 0.3 ? ${v3(0xd8bf78)} : fh2 < 0.55 ? ${v3(0x93a95e)} : fh2 < 0.75 ? ${v3(0xb7bd76)} : ${v3(0x7f9a54)};
    g = mix(g, field * (0.9 + n1.r * 0.2), 0.75 * smoothstep(1.0, 6.0, vWp.y));
    vec3 c = g; gN.xy = (vec2(n3.g, n3.r) - 0.5) * 0.55 * close;

    // ---- gravel ----
    float dg = dGrav + wob * 0.18, ig = fill(dg, max(fm, 0.05));
    vec3 gv = mix(${v3(0xdcc391)}, ${v3(0xcdae7c)}, n1.g) * (1.0 + (n3.b - 0.5) * 0.35 * close + (n2.b - 0.5) * 0.14 + (n0.g - 0.5) * 0.2);
    gv *= 1.0 - 0.22 * step(0.80, texture2D(uNoise, p * 3.3).b) * close;
    gv = mix(gv, gv * vec3(0.86, 0.80, 0.70), smoothstep(-0.9, 0.0, dg) * 0.55);
    c = mix(c, gv, ig); gN.xy = mix(gN.xy, (vec2(n3.b, texture2D(uNoise, p * 2.1 + 0.4).b) - 0.5) * 0.5 * close, ig);
    float curb = ln(dg - 0.07, 0.075, max(fm, 0.01)); c = mix(c, ${v3(0xeadcbd)}, curb * 0.9);

    // ---- paving ----
    float ip = fill(dPave, max(fm, 0.02));
    if (ip > 0.0) {
      float big = max(fill(max(dFore, -dPlaza), 0.05), max(fill(dTower, 0.05), fill(dAve, 0.05))), j; vec2 bv;
      float s = slabs(p + vec2(0.0, big), f, mix(2.0, 4.0, step(0.5, big)), j, bv);
      vec3 pv = mix(${v3(0xd8c294)}, ${v3(0xcbb182)}, big) ;
      float axis = fill(abs(p.x) - 4.0, f.x) * step(p.y, 60.0); pv = mix(pv, ${v3(0xe6d5ae)}, axis);
      pv *= s; pv *= 1.0 + (n1.r - 0.5) * 0.20 + (n0.r - 0.5) * 0.22 + (n2.g - 0.5) * 0.16 + (n3.b - 0.5) * 0.12 * close;
      pv = mix(pv, pv * vec3(0.80, 0.72, 0.60), smoothstep(0.52, 0.72, n0.g * 0.5 + n1.a * 0.5) * 0.35);    // old puddle stains
      // terracotta bands: a 12 m carpet on the plaza, long runs towards the Office on the big squares
      float bp = max(rep(p.x + 6.0, 12.0, 0.16, f.x), rep(p.y, 12.0, 0.16, f.y)) * (1.0 - big);
      float bb = max(rep(p.x + 4.0, 16.0, 0.34, f.x), rep(p.y, 16.0, 0.17, f.y) * 0.8) * big * (1.0 - step(dTower, 0.0));
      float rt = length(p - vec2(0.0, -150.0)); bb = max(bb, step(dTower, 0.0) * max(ln(rt - 77.6, 0.5, fm), ln(rt - 72.0, 0.2, fm)));
      float rf = length(p - vec2(${FOUNTAIN.x.toFixed(1)}, ${FOUNTAIN.z.toFixed(1)})); float rnd = fill(rf - 14.5, 0.05);
      bb = mix(max(bp, bb), max(ln(rf - 13.6, 0.4, fm), ln(rf - 10.4, 0.16, fm)), rnd);
      bb *= smoothstep(4.2, 4.4, length(p - vec2(0.0, 23.0)));
      pv = mix(pv, ${v3(PAL.terracotta)} * (0.86 + 0.28 * n2.r) * mix(1.0, s, 0.5) * 1.02, bb * 0.84);
      // blue and brass inlays: the axis everybody is supposed to follow
      float ax = max(ln(abs(p.x) - 4.0, 0.11, f.x), max(ln(abs(p.x) - 7.3, 0.11, f.x) * fill(max(dAve, p.y + 56.0), 0.05), ln(dCorner + 0.7, 0.07, fm))) * step(p.y, 66.0) * (1.0 - rnd);
      pv = mix(pv, ${v3(0x24609c)} * (0.9 + 0.2 * n2.r), ax * 0.88);
      float br = max(ln(abs(p.x) - 4.32, 0.03, f.x) * step(p.y, 66.0) * (1.0 - rnd), ln(dPlaza + 0.7, 0.035, fm));
      vec2 kn = (fract((p + vec2(6.0, 0.0)) / 12.0 + 0.5) - 0.5) * 12.0; float knob = fill(length(kn) - 0.42, fm) * (1.0 - big) * (1.0 - rnd); br = max(br, knob);
      pv = mix(pv, ${v3(0xd9a63a)} * 0.95, br * 0.9); 
      pv *= 1.0 - j * 0.42 * (1.0 - br); pv *= 1.0 - 0.12 * max(bv.x * bv.x, bv.y * bv.y);
      float moss = j * smoothstep(0.55, 0.7, n1.g) * close; pv = mix(pv, ${v3(0x8fa05a)}, moss * 0.5);
      c = mix(c, pv, ip); gN.xy = mix(gN.xy, bv * 0.30 + (vec2(n3.r, n3.g) - 0.5) * 0.10 * close, ip); gR = mix(gR, mix(0.82, 0.42, br), ip);
      float edge = ln(dPave + 0.14, 0.14, max(fm, 0.01)); c = mix(c, ${v3(0xf0e4c8)} * (0.94 + 0.1 * n2.r), edge * 0.85);
    }
    c *= 1.0 - 0.30 * smoothstep(0.35, 0.0, dPave) * (1.0 - ip);   // soft shade where lawn meets stone

    // ---- the border of what is ours ----
    float db = box(p, uBorder); float line = ln(db, 0.055, max(fm, 0.008));
    c = mix(c, ${v3(PAL.gold)} * 1.05, line * 0.9); c += ${v3(PAL.gold)} * (0.10 + uFlash) * exp(-abs(db) * mix(5.0, 0.8, uFlash)) * 0.8 * (1.0 - smoothstep(30.0, 90.0, dist) * 0.6);
    diffuseColor.rgb = c; }
`;

/** Few long triangles where it is flat, a finer mesh where the hills roll. */
function terrain(): THREE.BufferGeometry {
  const axis = (lo: number, hi: number) => {
    const out: number[] = []; for (let k = 0; k <= 6; k++) out.push(lo + ((hi - lo) * k) / 6);
    let d = 0; const up: number[] = []; while (d < 860) { d += d < 200 ? 15 : d < 420 ? 28 : 72; up.push(d); }
    return [...up.map((u) => lo - u).reverse(), ...out, ...up.map((u) => hi + u)];
  };
  const X = axis(-134, 134), Z = axis(-242, 104), pos: number[] = [], nor: number[] = [], idx: number[] = [], n = new THREE.Vector3(), W = X.length;
  for (const z of Z) for (const x of X) { const e = 3; pos.push(x, terrainHeight(x, z), z);
    n.set(terrainHeight(x - e, z) - terrainHeight(x + e, z), 2 * e, terrainHeight(x, z - e) - terrainHeight(x, z + e)).normalize(); nor.push(n.x, n.y, n.z); }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

export function createGround(d: WorldDeps): Part {
  WORLD_UNIFORMS.uNoise.value ??= noiseTexture();
  const border = new THREE.Vector4(), from = new THREE.Vector4(), to = new THREE.Vector4(), flash = { value: 0 }; let anim = 1;
  const aim = (chapter: number, out: THREE.Vector4) => { const r = zoneRect(Math.max(0, Math.min(ZONES.length, chapter) - 1)); out.set((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2, (r.z1 - r.z0) / 2); };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, WORLD_UNIFORMS, { uBorder: { value: border }, uFlash: flash });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <color_fragment>', PAINT)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * vec3(gN.x, 0.0, gN.y));');
  };
  m.customProgramCacheKey = () => 'land-ground';
  const mesh = new THREE.Mesh(terrain(), m); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'ground';
  const group = new THREE.Group(), decals = createDecals(contactShadows()); group.add(mesh, decals.group);
  const snap = () => { aim(d.sim.state.chapter, border); anim = 1; flash.value = 0; };
  snap();
  const off = [d.sim.on('chapter', (e) => { from.copy(border); aim(e.chapter, to); anim = from.equals(to) ? 1 : 0; }), d.sim.on('loaded', snap)];
  return {
    group,
    update(dt, cam) {
      decals.update?.(dt, cam);
      if (anim < 1) { anim = Math.min(1, anim + dt / 2.6); const e = 1 - Math.pow(1 - anim, 3); border.lerpVectors(from, to, e); flash.value = Math.sin(Math.PI * Math.min(1, anim * 1.02)) * 0.9; if (anim >= 1) { border.copy(to); flash.value = 0; } }
    },
    height(x, z) { const h = terrainHeight(x, z); return h > 0 ? h : null; },
    collide(p, r) { p.x = Math.max(WALK.x0 + r, Math.min(WALK.x1 - r, p.x)); p.z = Math.max(WALK.z0 + r, Math.min(WALK.z1 - r, p.z)); },
    dispose() { for (const f of off) f(); mesh.geometry.dispose(); m.dispose(); decals.dispose?.(); },
  };
}
