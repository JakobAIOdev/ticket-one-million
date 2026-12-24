/** Instanced and moving things: windows, clocks, drawers, plants, tube capsules, paper from the chimneys, the halo. */
import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { GeoBuilder, WORLD_UNIFORMS, bevelBox, canvasTexture, rng, surface, xf } from '../kit';
import { C, mix, polys, slab } from './build';
import type { Spots } from './facade';

export interface Live { objects: THREE.Object3D[]; update(dt: number): void; dispose(): void }

const TILE_W = 128, TILE_H = 192;
/** Eight window panes: four by daylight, four lit with somebody at work behind them. */
function drawPanes(g: CanvasRenderingContext2D): void {
  const cell = (i: number, f: () => void) => { g.save(); g.translate((i % 4) * TILE_W, (i >> 2) * TILE_H); g.beginPath(); g.rect(0, 0, TILE_W, TILE_H); g.clip(); f(); g.restore(); };
  const grad = (a: string, b: string) => { const l = g.createLinearGradient(0, 0, 40, TILE_H); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(0, 0, TILE_W, TILE_H); };
  const person = (x: number, y: number, s: number) => { g.beginPath(); g.arc(x, y, 15 * s, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - 21 * s, y + 13 * s, 42 * s, 120 * s, 16 * s); g.fill(); };
  const muntins = () => { g.fillStyle = '#efe3c8'; g.fillRect(59, 0, 10, TILE_H); g.fillRect(0, 62, TILE_W, 9); };
  for (let i = 0; i < 4; i++) cell(i, () => {
    grad('#8fb0cc', '#2c4a6d'); g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(20, 192); g.lineTo(90, 0); g.lineTo(118, 0); g.lineTo(48, 192); g.fill();
    if (i === 1) { g.fillStyle = '#e9dcbd'; for (let y = 0; y < 92; y += 13) g.fillRect(0, y, TILE_W, 10); }
    if (i === 2) { g.fillStyle = '#c9714a'; g.fillRect(0, 0, 30, 192); g.fillRect(98, 0, 30, 192); }
    if (i === 3) { g.fillStyle = '#41643a'; for (const [x, y, r] of [[34, 160, 24], [60, 148, 20], [88, 164, 26]] as const) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
    muntins();
  });
  for (let i = 0; i < 4; i++) cell(4 + i, () => {
    grad('#ffd98c', '#e89a45'); g.fillStyle = '#6a3f27';
    if (i === 0) { person(40, 92, 1.1); g.fillRect(70, 150, 58, 8); g.fillRect(84, 118, 26, 32); }
    if (i === 1) { person(88, 104, 1); g.fillRect(0, 110, 40, 90); for (let y = 118; y < 190; y += 18) { g.fillStyle = '#ffce7a'; g.fillRect(6, y, 28, 4); } }
    if (i === 2) { person(34, 110, 0.9); person(94, 100, 1.05); }
    if (i === 3) { g.fillRect(0, 160, 128, 32); g.beginPath(); g.ellipse(84, 146, 22, 16, 0, 0, 7); g.arc(66, 130, 11, 0, 7); g.moveTo(57, 124); g.lineTo(58, 112); g.lineTo(66, 121); g.moveTo(68, 121); g.lineTo(75, 112); g.lineTo(76, 126); g.fill(); g.fillRect(100, 120, 6, 28); }
    muntins();
  });
}

export function createLive(spots: Spots, tubes: THREE.CatmullRomCurve3[], halo: THREE.Vector3): Live {
  const objects: THREE.Object3D[] = [], trash: { dispose(): void }[] = [];
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, ms: THREE.Matrix4[], own = false): THREE.InstancedMesh => {
    const o = new THREE.InstancedMesh(g, m, ms.length); ms.forEach((x, i) => o.setMatrixAt(i, x)); o.computeBoundingSphere(); trash.push(g, o); if (own) trash.push(m); objects.push(o); return o;
  };

  // windows: thick reveals around a pane, sill below
  const F = new GeoBuilder(), hi = tint(PAL.concrete, 0.5), lo = mix(C.wallLo, C.dark, 0.55);
  { const [w, h, a, b, d] = [1, 1.5, 0.74, 1.24, 0.62]; const q = (x: number, y: number, z: number) => [x, y + 1.5, z];
    F.add(polys([[q(a, -b, d), q(w, -h, d), q(w, h, d), q(a, b, d)], [q(-w, -h, d), q(-a, -b, d), q(-a, b, d), q(-w, h, d)], [q(-a, b, d), q(a, b, d), q(w, h, d), q(-w, h, d)]]), hi);
    F.add(polys([[q(w, -h, d), q(w, -h, 0), q(w, h, 0), q(w, h, d)], [q(-w, -h, 0), q(-w, -h, d), q(-w, h, d), q(-w, h, 0)], [q(-w, h, d), q(w, h, d), q(w, h, 0), q(-w, h, 0)]]), C.wall);
    F.add(polys([[q(a, -b, 0), q(a, -b, d), q(a, b, d), q(a, b, 0)], [q(-a, -b, d), q(-a, -b, 0), q(-a, b, 0), q(-a, b, d)], [q(-a, b, 0), q(a, b, 0), q(a, b, d), q(-a, b, d)]].map((f) => [...f].reverse())), lo);
    F.add(slab(2.3, 0.3, 0.95, 0.1), C.terra, xf(0, 0, 0)); }
  const ms = spots.windows.map((w) => w.m), frames = inst(F.build(), surface('matte'), ms); frames.receiveShadow = true;
  const paneTex = canvasTexture(TILE_W * 4, TILE_H * 2, drawPanes), paneMat = new THREE.MeshStandardMaterial({ map: paneTex, roughness: 0.25, metalness: 0 }); trash.push(paneTex);
  const paneGeo = new THREE.PlaneGeometry(1.5, 2.5).translate(0, 1.5, 0.06), tile = new Float32Array(spots.windows.map((w) => w.tile));
  paneGeo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 1));
  paneMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTile; varying float vLit;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((mod(aTile, 4.0) + 0.01 + uv.x * 0.98) / 4.0, (1.0 - floor(aTile / 4.0) + 0.01 + uv.y * 0.98) / 2.0); vLit = step(3.5, aTile);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * vLit * 0.95;');
  };
  inst(paneGeo, paneMat, ms, true).receiveShadow = true;

  // clocks, no two of which agree
  const face = new THREE.CylinderGeometry(0.5, 0.5, 0.12, 36).rotateX(Math.PI / 2); face.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(spots.clocks.map((c) => c.phase)), 1));
  const clockMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  clockMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = WORLD_UNIFORMS.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPhase; varying vec3 vC; varying float vPh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = position; vPh = aPhase;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vC; varying float vPh; uniform float uTime;
      float hand(vec2 p, float turn, float len, float w){ float a = turn * 6.28318; vec2 d = vec2(sin(a), cos(a)); float t = clamp(dot(p, d), -0.05, len); float e = length(p - d * t); return 1.0 - smoothstep(w, w + fwidth(e) + 1e-4, e); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vC.xy; float r = length(p), aa = fwidth(r) + 1e-4, m = vPh * 720.0 + uTime * 0.05 * (0.6 + vPh), a = atan(p.x, p.y) / 6.28318 * 12.0;
        float tick = abs(a - floor(a + 0.5)) * r * 0.5236; vec3 c = vec3(0.98, 0.93, 0.80), ink = vec3(0.03, 0.06, 0.13);
        c = mix(c, ink, (1.0 - smoothstep(0.013, 0.013 + aa, tick)) * smoothstep(0.33, 0.33 + aa, r) * (1.0 - smoothstep(0.40, 0.40 + aa, r)));
        c = mix(c, ink, hand(p, m / 12.0, 0.20, 0.026)); c = mix(c, ink, hand(p, m, 0.33, 0.016)); c = mix(c, vec3(0.6, 0.06, 0.04), 1.0 - smoothstep(0.03, 0.03 + aa, r));
        diffuseColor.rgb = mix(c, vec3(0.62, 0.36, 0.06), smoothstep(0.43, 0.43 + aa, r)); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.18 * step(length(vC.xy), 0.43);');
  };
  inst(face, clockMat, spots.clocks.map((c) => c.m), true).receiveShadow = true;

  // filing drawers the size of houses
  const D = new GeoBuilder(), white = new THREE.Color(1, 1, 1);
  D.add(bevelBox(6.6, 4.4, 5.6, 0.05), mix(C.wood, white, 0.3), xf(0, 2.4, -2.1)); D.add(bevelBox(7, 5, 0.55, 0.16), white, xf(0, 2.5, 0.85)); D.add(slab(5.9, 3.9, 0.12, 0.05), mix(white, C.wallLo, 0.4), xf(0, 0.55, 1.1));
  D.add(slab(2.9, 1.15, 0.2, 0.06), C.brass, xf(0, 2.75, 1.15)); D.add(slab(2.5, 0.8, 0.06, 0.02), C.paper, xf(0, 2.92, 1.34)); D.add(slab(1.8, 0.14, 0.03, 0.01), C.ink, xf(0, 3.35, 1.39)); D.add(slab(1.2, 0.14, 0.03, 0.01), C.ink, xf(0, 3.08, 1.39));
  D.add(slab(2.6, 0.5, 0.6, 0.2), C.brass, xf(0, 1.45, 1.15));
  for (let i = 0; i < 9; i++) D.add(bevelBox(6 - (i % 3) * 0.6, 1.1 + (i % 2) * 0.35, 0.16, 0.03), [C.paper, C.terraHi, C.sageHi, C.paper][i % 4]!, xf((i % 3) * 0.3 - 0.3, 4.75, 0.1 - i * 0.5));
  const tones = [tint(PAL.sage, 0.5), tint(PAL.paper, 0), tint(PAL.terracotta, 0.55), tint(PAL.officeBlue, 0.62)];
  const drawers = inst(D.build(), surface('matte'), spots.drawers.map((d) => d.m)); drawers.receiveShadow = true; spots.drawers.forEach((d, i) => drawers.setColorAt(i, tones[d.tone]!));
  const movers = spots.drawers.flatMap((d, i) => (d.moves ? [{ i, x: d.m.elements[12]!, z: d.m.elements[14]!, dx: d.m.elements[8]!, dz: d.m.elements[10]! }] : []));

  // plants
  const round = (g: THREE.BufferGeometry) => { g.setAttribute('normal', g.getAttribute('position').clone()); return g; }; // smooth shading for coarse blobs
  const P = new GeoBuilder(), pr = rng(5);
  P.cyl(0.42, 0.3, 0.5, C.terra, 0, 0.1, 0, 8);
  for (const [x, y, z, s, c] of [[0, 0.75, 0, 0.55, PAL.leafDark], [0.38, 0.6, 0.15, 0.38, PAL.leaf], [-0.34, 0.65, -0.1, 0.42, PAL.sage], [0.05, 1.15, 0.05, 0.36, PAL.leaf]] as const) P.add(round(new THREE.IcosahedronGeometry(s, s > 0.5 ? 1 : 0)), (p) => tint(c, -0.25 + 0.3 * Math.min(1, p.y) + pr() * 0.05), xf(x, y, z));
  inst(P.build(), surface('foliage'), spots.plants.map((p) => p.m)).receiveShadow = true;

  // capsules shooting through the tubes (sampled once, so no curve maths per frame)
  const K = new GeoBuilder(); K.add(new THREE.CapsuleGeometry(0.42, 1.3, 3, 8).rotateX(Math.PI / 2), C.terra); K.add(new THREE.CylinderGeometry(0.47, 0.47, 0.3, 8).rotateX(Math.PI / 2), C.paper);
  const N = 500, tracks = tubes.map((c) => { const a = new Float32Array((N + 1) * 3); c.getSpacedPoints(N).forEach((p, i) => p.toArray(a, i * 3)); return { a, len: c.getLength() }; });
  const caps = tracks.flatMap((_, k) => Array.from({ length: 6 }, (__, i) => ({ k, u: (i + 0.37 * k) / 6, v: 17 + ((i * 7) % 5) * 2.5 })));
  const capMesh = inst(K.build(), surface('matte'), caps.map(() => new THREE.Matrix4())); capMesh.frustumCulled = false;
  const o3 = new THREE.Object3D(), a3 = new THREE.Vector3();

  // paper from the chimneys, all in the vertex shader
  const PER = 9, papers: THREE.Matrix4[] = [], seeds: number[] = [], sr = rng(8);
  for (const c of spots.chimneys) for (let i = 0; i < PER; i++) { papers.push(xf(c.x, c.y, c.z)); seeds.push((i + sr() * 0.7) / PER, sr()); }
  const sheet = new THREE.PlaneGeometry(1.0, 1.4); sheet.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 2));
  const paperMat = new THREE.MeshStandardMaterial({ color: PAL.paper, roughness: 0.9, side: THREE.DoubleSide, emissive: PAL.paper, emissiveIntensity: 0.18 });
  paperMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = WORLD_UNIFORMS.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSeed; uniform float uTime;').replace('#include <begin_vertex>', `float ag = fract(aSeed.x + uTime * 0.055), sp = uTime * (0.8 + aSeed.y) + aSeed.y * 40.0;
      float c1 = cos(sp), s1 = sin(sp), c2 = cos(sp * 0.7), s2 = sin(sp * 0.7), sz = smoothstep(0.0, 0.06, ag) * (1.0 - smoothstep(0.85, 1.0, ag));
      vec3 transformed = position * sz; transformed.yz = mat2(c1, s1, -s1, c1) * transformed.yz; transformed.xz = mat2(c2, s2, -s2, c2) * transformed.xz;
      transformed += vec3(ag * ag * 22.0 + sin(sp * 0.9) * 1.6 * ag, 11.0 * (1.0 - exp(-ag * 4.0)) - 6.0 * ag * ag, cos(sp * 0.6 + aSeed.y * 9.0) * 4.0 * ag - ag * 4.0);`);
  };
  const paperMesh = inst(sheet, paperMat, papers, true); paperMesh.frustumCulled = false;

  // halo of little lamps around the crown
  const H = new GeoBuilder(); H.add(new THREE.TorusGeometry(8.6, 0.28, 6, 56), mix(C.warm, C.brass, 0.5).multiplyScalar(0.6));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; H.add(new THREE.IcosahedronGeometry(i % 2 ? 0.45 : 0.75, 1), C.warm.clone().multiplyScalar(1.3), xf(Math.cos(a) * 8.6, Math.sin(a) * 8.6, 0)); }
  const ring = new THREE.Mesh(H.build().rotateX(Math.PI / 2), surface('glow')), tiltG = new THREE.Group(); tiltG.position.copy(halo); tiltG.rotation.set(0.16, 0, -0.1); tiltG.add(ring); objects.push(tiltG); trash.push(ring.geometry);

  let time = 0;
  const mat = drawers.instanceMatrix.array as Float32Array;
  return {
    objects,
    update(dt) {
      time += dt; ring.rotation.y = time * 0.12;
      for (let j = 0; j < movers.length; j++) {
        const m = movers[j]!, c = (time * 0.045 + j * 0.381) % 1, out = 3.3 * THREE.MathUtils.smoothstep(c, 0.05, 0.2) * (1 - THREE.MathUtils.smoothstep(c, 0.6, 0.7));
        mat[m.i * 16 + 12] = m.x + m.dx * out; mat[m.i * 16 + 14] = m.z + m.dz * out;
      }
      drawers.instanceMatrix.needsUpdate = true;
      for (let j = 0; j < caps.length; j++) {
        const c = caps[j]!, tr = tracks[c.k]!; c.u += (c.v * dt) / tr.len; if (c.u >= 1) c.u -= 1;
        const f = c.u * N, i = Math.min(N - 1, Math.floor(f)), k = f - i, a = tr.a, q = i * 3;
        o3.position.set(a[q]! + (a[q + 3]! - a[q]!) * k, a[q + 1]! + (a[q + 4]! - a[q + 1]!) * k, a[q + 2]! + (a[q + 5]! - a[q + 2]!) * k);
        a3.set(o3.position.x + a[q + 3]! - a[q]!, o3.position.y + a[q + 4]! - a[q + 1]!, o3.position.z + a[q + 5]! - a[q + 2]!); o3.lookAt(a3); o3.updateMatrix(); capMesh.setMatrixAt(j, o3.matrix);
      }
      capMesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const t of trash) t.dispose(); },
  };
}
