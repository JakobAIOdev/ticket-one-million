/** The split-flap digits of the big board: a glyph strip and a few uniforms, so nothing is uploaded while the number runs. */
import * as THREE from 'three';
import { fmtFull } from '@/shared/i18n';
import { canvasTexture } from '../kit';

const GLYPHS = 13, BLANK = 12, COMMA = 10, DOT = 11, CELLS = 9; // 0-9 , . blank
const FLIP = 0.16, EVERY = 0.13;

export function createDigits(w: number, h: number): { mesh: THREE.Mesh; show(n: number, dt: number): void; dispose(): void } {
  const cw = 128, ch = 256;
  const tex = canvasTexture(cw * GLYPHS, ch, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, cw * GLYPHS, ch); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = '800 236px "Helvetica Neue",Arial,sans-serif';
    for (let i = 0; i < 10; i++) { const s = String(i), k = Math.min(1, 108 / g.measureText(s).width); g.save(); g.translate(cw * (i + 0.5), 213); g.scale(k, 1); g.fillText(s, 0, 0); g.restore(); }
    for (const [i, s] of [[COMMA, ','], [DOT, '.']] as const) { g.save(); g.translate(cw * (i + 0.5), 213); g.scale(1.5, 1); g.fillText(s, 0, 0); g.restore(); }
  }, { srgb: false });
  const cur = new Float32Array(CELLS).fill(BLANK), next = new Float32Array(CELLS).fill(BLANK), flip = new Float32Array(CELLS).fill(1), target = new Float32Array(CELLS).fill(BLANK);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, fog: false }) /* no haze: the number stays readable from the plaza */;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGlyph: { value: tex }, uCur: { value: cur }, uNext: { value: next }, uFlip: { value: flip } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vB; uniform sampler2D uGlyph; uniform float uCur[${CELLS}], uNext[${CELLS}], uFlip[${CELLS}]; float gInk;
      float glyph(float id, vec2 p, vec2 gx, vec2 gy){ p = clamp(p, 0.01, 0.99); return textureGrad(uGlyph, vec2((id + p.x) / ${GLYPHS}.0, p.y), gx, gy).r; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float x = vB.x * 7.9, w = 1.0, a; int i; // 1 000 000: digit, comma, three digits, comma, three digits
        if (x < 1.0) { i = 0; a = 0.0; } else if (x < 1.45) { i = 1; a = 1.0; w = 0.45; } else if (x < 4.45) { a = floor(x - 1.45); i = 2 + int(a); a += 1.45; } else if (x < 4.9) { i = 5; a = 4.45; w = 0.45; } else { a = min(2.0, floor(x - 4.9)); i = 6 + int(a); a += 4.9; }
        vec2 p = vec2((x - a) / w, vB.y), dx = dFdx(vB), dy = dFdy(vB), sc = vec2(7.9 / ${GLYPHS}.0, 1.0);
        vec2 pw = vec2(max(length(vec2(dFdx(vB.x), dFdy(vB.x))), 1e-5) * 7.9, max(length(vec2(dFdx(vB.y), dFdy(vB.y))), 1e-5));
        float A = uCur[i], B = uNext[i], f = uFlip[i], up = step(0.5, p.y), shade = 1.0, id = mix(A, B, up); vec2 q = p;
        float c = max(abs(cos(f * 3.14159)), 0.02), fy = (p.y - 0.5) / c + 0.5;
        if (f < 0.5 && up > 0.5 && fy < 1.0) { id = A; q.y = fy; shade = 0.55 + 0.45 * c; }
        else if (f >= 0.5 && up < 0.5 && fy > 0.0) { id = B; q.y = fy; shade = 0.6 + 0.4 * c; }
        gInk = glyph(id, q, dx * sc, dy * sc);
        float ex = min(p.x, 1.0 - p.x) * w, ey = min(p.y, 1.0 - p.y);
        float gap = smoothstep(0.0, pw.x, ex - 0.035) * smoothstep(0.0, pw.y, ey - 0.02);
        float mid = 1.0 - (1.0 - smoothstep(0.006, 0.006 + pw.y, abs(p.y - 0.5))) * 0.8 * min(1.0, 0.012 / pw.y);
        vec3 flap = vec3(0.058, 0.074, 0.115) * (0.85 + 0.5 * p.y) * shade;
        gInk *= gap * mid * shade; diffuseColor.rgb = mix(mix(vec3(0.30, 0.19, 0.05), flap, gap) * mid, vec3(0.98, 0.93, 0.78), gInk); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.86, 0.55) * gInk * 0.75;');
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.receiveShadow = true;
  let shown = NaN, wait = 0, busy = false, first = true;
  return {
    mesh,
    show(n, dt) {
      wait -= dt;
      if (n !== shown && wait <= 0) {
        shown = n; wait = EVERY; const s = fmtFull(n); let c = CELLS - 1; target.fill(BLANK);
        for (let i = s.length - 1; i >= 0 && c >= 0; i--, c--) { const k = s.charCodeAt(i) - 48; target[c] = k >= 0 && k <= 9 ? k : s[i] === '.' ? DOT : COMMA; }
        if (first) { cur.set(target); next.set(target); first = false; }
        busy = true;
      }
      if (!busy) return;
      busy = false;
      for (let i = 0; i < CELLS; i++) {
        if (flip[i]! < 1) { flip[i] = Math.min(1, flip[i]! + dt / FLIP); if (flip[i] === 1) cur[i] = next[i]!; busy = true; }
        else if (next[i] !== target[i]) { cur[i] = next[i]!; next[i] = target[i]!; flip[i] = 0; busy = true; }
      }
    },
    dispose() { mesh.geometry.dispose(); m.dispose(); tex.dispose(); },
  };
}
