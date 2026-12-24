/**
 * One vertex program animates everybody: idle fidgeting, walking, hopping, tumbling, looks, hats. Per person it only needs an
 * id; position, look and pose come from two integer textures (static queue, dynamic actors). Three flavours share it:
 *   real   the detailed kit parts, for people within arm's reach (body mesh + accessory chunks pulled from a texture)
 *   paint  a lathe that morphs its hat and paints face, hair and outfit in the fragment shader (all other distances)
 *   depth  the paint geometry for the shadow map
 */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import { PALETTE } from './look';

/** Ids from here on live in the dynamic texture. */
export const DYN = 1 << 20;
export const MAX_DYN = 256, DYN_STRIDE = 8, DYN_WIDTH = 256, STAT_WIDTH = 512;
export const PART = { body: 0, handL: 1, handR: 2, footL: 3, footR: 4, topper: 5, bag: 6, eye: 7, pupil: 8, mouth: 9, brow: 10, caseR: 11, propeller: 12, hat: 13, outfit: 14, head: 15 } as const;
export const CHUNK_TRIS = 64;

export const CROWD_UNIFORMS = {
  uStat: { value: null as THREE.Texture | null }, uDyn: { value: null as THREE.Texture | null }, uAcc: { value: null as THREE.Texture | null },
  uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uPulse: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -100, 0)) },
  uPal: { value: PALETTE as THREE.Color[] }, uReach: { value: 30 }, uSun: { value: new THREE.Vector3() },
};

const FETCH = /* glsl */ `
  uniform highp usampler2D uStat; uniform highp usampler2D uDyn; uniform float uT; uniform vec3 uEye; uniform vec4 uPulse[4]; uniform float uReach;
  attribute uint aId;
  const uint DYN = ${DYN}u;
  float h1(float n) { return fract(sin(n * 127.1 + 1.7) * 43758.5453); }
  uvec4 dynT(int i) { int k = int(aId - DYN) * ${DYN_STRIDE} + i; return texelFetch(uDyn, ivec2(k & ${DYN_WIDTH - 1}, k / ${DYN_WIDTH}), 0); }
  uvec4 statT(int i) { int k = int(aId) * 2 + i; return texelFetch(uStat, ivec2(k & ${STAT_WIDTH - 1}, k / ${STAT_WIDTH}), 0); }
`;

// rows: hats 1..7 as in HATS, then 8 bun, 9 mohawk, 10 curls, 11 bob; five rings (radius, height) from brim to crown
const TOPS: [number, number][][] = [
  [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
  [[0.27, 1.395], [0.40, 1.41], [0.272, 1.43], [0.215, 1.60], [0, 1.675]],
  [[0.27, 1.33], [0.305, 1.34], [0.30, 1.37], [0.215, 1.55], [0, 1.615]],
  [[0.28, 1.29], [0.335, 1.325], [0.307, 1.37], [0.22, 1.57], [0, 1.70]],
  [[0.27, 1.37], [0.53, 1.38], [0.283, 1.415], [0.205, 1.57], [0, 1.625]],
  [[0.27, 1.31], [0.303, 1.32], [0.300, 1.385], [0.26, 1.392], [0.20, 1.392]],
  [[0.27, 1.33], [0.305, 1.34], [0.30, 1.37], [0.215, 1.55], [0, 1.63]],
  [[0.23, 1.40], [0.40, 1.42], [0.243, 1.44], [0.265, 1.78], [0, 1.785]],
  [[0.05, 1.44], [0.10, 1.48], [0.122, 1.55], [0.08, 1.64], [0, 1.67]],
  [[0.29, 1.22], [0.35, 1.36], [0.30, 1.54], [0.17, 1.67], [0, 1.70]],
  [[0.27, 1.14], [0.345, 1.25], [0.35, 1.42], [0.25, 1.56], [0, 1.60]],
  [[0.27, 0.985], [0.345, 1.0], [0.332, 1.2], [0.312, 1.33], [0.20, 1.42]],
];
const f = (n: number) => n.toFixed(4);
const TOP_GLSL = `const vec2 TOP[60] = vec2[60](${TOPS.flat().map(([r, y]) => `vec2(${f(r)},${f(y)})`).join(',')});`;

const VERT = /* glsl */ `
  ${FETCH}
  ${TOP_GLSL}
  #ifdef CROWD_REAL
    attribute float aSlot; attribute vec3 aTint; varying vec3 vTint;
  #endif
  #ifdef CROWD_ACC
    attribute uint aChunk; uniform highp sampler2D uAcc; varying vec3 vTint;
  #endif
  #ifndef CROWD_ACC
    attribute float aPart;
  #endif
  #ifndef CROWD_DEPTH
    varying vec3 vObj; flat varying float vPart; flat varying uvec2 vLk; flat varying vec4 vEyeP; flat varying float vTop; uniform vec3 uPal[36];
  #endif
  const float CPI = 3.14159265;
  vec3 slotTint(int slot, uint A) {
    #ifdef CROWD_DEPTH
      return vec3(1.0);
    #else
      if (slot == 1) return uPal[int(A & 7u)]; if (slot == 2) return uPal[5 + int((A >> 3) & 15u)]; if (slot == 3) return uPal[5 + int((A >> 7) & 15u)];
      if (slot == 4) return uPal[14 + int((A >> 11) & 7u)]; if (slot == 5) return uPal[22 + int((A >> 14) & 7u)]; if (slot == 6) return uPal[30 + int((A >> 17) & 7u)];
      return vec3(1.0);
    #endif
  }
  float bump(float x, float a, float b, float c, float d) { return smoothstep(a, b, x) * (1.0 - smoothstep(c, d, x)); }
  void turnY(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.xz = vec2(c * v.x + s * v.z, c * v.z - s * v.x); }
  void turnX(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.yz = vec2(c * v.y - s * v.z, s * v.y + c * v.z); }
  void turnZ(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.xy = vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

  void crowd(out vec3 P, out vec3 N) {
    vec4 t0; uvec4 t1; vec4 d2 = vec4(0.0, 1.0, 0.0, 0.0), d3 = vec4(0.0), d4 = vec4(1.0, 1.0, 0.0, 0.0); bool dyn = aId >= DYN;
    if (dyn) { t0 = uintBitsToFloat(dynT(0)); t1 = dynT(1); d2 = uintBitsToFloat(dynT(2)); d3 = uintBitsToFloat(dynT(3)); d4 = uintBitsToFloat(dynT(4)); }
    else { t0 = uintBitsToFloat(statT(0)); t1 = statT(1); }
    uint A = t1.x, B = t1.y; float S = uintBitsToFloat(t1.z), yaw = t0.w, ph = float((B >> 14) & 1023u) / 1024.0, idle = d4.y;
    float H = 0.84 + float((B >> 3) & 63u) / 63.0 * 0.32, W = H * (0.94 + float((B >> 9) & 31u) / 31.0 * 0.24);
    int hat = int((A >> 20) & 7u), hair = int((A >> 23) & 7u), bag = int((A >> 28) & 3u);
    // "excuse me": whoever the player walks into takes a step aside
    { vec2 dd = t0.xz - uEye.xz; float l = length(dd); if (l < 1.12 && abs(uEye.y - t0.y - 1.4) < 1.6 && d2.x < 0.5) t0.xz += (l > 0.02 ? dd / l : vec2(1.0, 0.0)) * (0.78 + 0.30 * l - l); }
    vec3 p, n; int part; vec3 off = vec3(0.0); int top = 0;

    // ---- rest shape
    #ifdef CROWD_ACC
      int v = int(aChunk) * ${CHUNK_TRIS * 3} + gl_VertexID; ivec2 c0 = ivec2((v * 2) & 511, (v * 2) / 512);
      vec4 a0 = texelFetch(uAcc, c0, 0), a1 = texelFetch(uAcc, c0 + ivec2(1, 0), 0); p = a0.xyz; n = a1.xyz; part = int(a0.w) & 31;
      vec3 q = vec3(mod(a1.w, 256.0), mod(floor(a1.w / 256.0), 256.0), floor(a1.w / 65536.0)) / 255.0; vTint = q * q * slotTint(int(a0.w) >> 5, A);
    #else
      p = position; n = normal; part = int(aPart + 0.5);
      #ifdef CROWD_REAL
        vTint = aTint * slotTint(int(aSlot + 0.5), A);
      #else
        if (part == ${PART.topper}) {
          top = hat != 0 ? hat : hair == 3 ? 8 : hair == 4 ? 9 : hair == 5 ? 10 : hair == 2 ? 11 : 0;
          int ring = int(p.y + 0.5); vec2 rg = TOP[top * 5 + ring], up = TOP[top * 5 + min(4, ring + 1)], dn = TOP[top * 5 + max(0, ring - 1)]; vec2 tg = up - dn; float front = p.z, r = rg.x, y = rg.y;
          if (top == 10 && front > 0.15 && ring < 2) { y = 1.40; r = 0.28; } if (top == 11 && front > 0.42) r *= 0.55;
          n = normalize(vec3(p.x * tg.y, -tg.x, p.z * tg.y) + vec3(0.0, 0.001, 0.0)); p = vec3(p.x * r, y, p.z * r);
          if ((top == 2 || top == 5) && ring < 2) { float k = smoothstep(0.35, 0.95, front); p.z += 0.17 * k; p.y -= 0.03 * k; }
          if (top == 8) p.z -= 0.10; if (top == 9) { p.x *= 0.13; n.x *= 4.0; n = normalize(n); }
          if (top == 0) p = vec3(0.0, 1.3, 0.0);
        } else if (part == ${PART.bag}) {
          vec3 bs = bag == 2 ? vec3(0.40, 0.48, 0.22) : bag == 3 ? vec3(0.10, 0.28, 0.42) : vec3(0.13, 0.24, 0.32), bc = bag == 2 ? vec3(0.0, 0.68, -0.42) : bag == 3 ? vec3(-0.45, 0.44, 0.1) : vec3(0.4, 0.4, -0.04);
          p = bag == 0 ? vec3(0.0, 0.6, 0.0) : p * bs + bc; if (bag == 3) part = ${PART.caseR};
        }
      #endif
    #endif
    vec3 obj = p;
    bool isHat = part == ${PART.hat} || part == ${PART.propeller} || (part == ${PART.topper} && top < 8);
    float T = uT + ph * 61.0, breath = sin(T * 1.9);
    float hop = d2.x, squash = d2.y, handsUp = d2.z, walk = d2.w, wph = uintBitsToFloat(t1.w), smile = h1(ph * 71.0) * 1.5 - 0.35, browUp = 0.0, stepFwd = 0.0;
    vec2 gaze = vec2(0.0); float hy = 0.0, hp = 0.0, lid = 1.31 - 0.055 * step(0.55, h1(ph * 33.0)) * h1(ph * 5.0) * 1.6;

    // ---- the whole line shuffles forward, a wave running back from the front
    if (!dyn) { float k = fract(uT / 17.0 + S / 95.0), go = smoothstep(0.0, 0.05, k); stepFwd = 0.26 * (go - k) - 0.1; float w = bump(k, 0.0, 0.012, 0.04, 0.055); walk = w; wph = k * 210.0; }

    #ifndef CROWD_FAR
      // look around in little jumps
      { float q = T / 2.6, i = mod(floor(q), 997.0), e = smoothstep(0.0, 0.16, fract(q)), a = h1(i + ph) - 0.5, b = h1(i + 1.0 + ph) - 0.5; hy = mix(a, b, e) * 0.9 * idle; hp = 0.07 * sin(T * 0.6); }
      { float q = T / 1.3, i = mod(floor(q), 997.0), e = smoothstep(0.0, 0.10, fract(q)); gaze = mix(vec2(h1(i + ph * 3.0), h1(i + ph * 7.0)), vec2(h1(i + 1.0 + ph * 3.0), h1(i + 1.0 + ph * 7.0)), e) * 2.0 - 1.0; gaze *= vec2(0.8, 0.5); }
      vec3 hl = vec3(0.0), hr = vec3(0.0); vec3 HL = vec3(0.43, 0.66, 0.10), HR = vec3(-0.43, 0.66, 0.10);
      hl.y = 0.018 * sin(T * 1.9 + 0.6); hr.y = 0.018 * sin(T * 1.9 + 1.4); hl.z = 0.02 * sin(T * 0.9); hr.z = -0.02 * sin(T * 0.8);
      // habits
      float gq = T / 8.0, gi = mod(floor(gq), 991.0), gt = fract(gq) * 8.0, pick = h1(gi * 1.37 + ph * 11.0), env = bump(gt, 0.0, 0.45, 3.2, 3.8) * idle * (1.0 - walk), tap = 0.0;
      if (pick < 0.13) { hl = mix(hl, vec3(0.10, 0.93, 0.47) - HL, env); hr = mix(hr, vec3(-0.06 + 0.02 * sin(gt * 9.0), 0.99 + 0.05 * abs(sin(gt * 7.0)), 0.52) - HR, env * smoothstep(1.0, 1.4, gt)); hy = mix(hy, 0.12, env); hp = mix(hp, 0.30, env); gaze = mix(gaze, vec2(0.1, -0.9), env); smile -= env; }
      else if (pick < 0.24 && bag != 3) { hr = mix(hr, vec3(-0.30, 1.42 + 0.03 * sin(gt * 13.0), 0.10 + 0.03 * cos(gt * 13.0)) - HR, env); hp = mix(hp, -0.12, env); gaze = mix(gaze, vec2(-0.5, 0.9), env); browUp += env; }
      else if (pick < 0.42) { tap = env * max(0.0, sin(gt * 11.0)); lid -= 0.05 * env; hl = mix(hl, vec3(0.37, 0.62, 0.05) - HL, env); hr = mix(hr, vec3(-0.37, 0.62, 0.05) - HR, env * float(bag != 3)); }
      else if (pick < 0.52) { hy = mix(hy, 1.0 * sin(gt * 1.6), env); browUp += env * 0.6; }
      else if (pick < 0.60) { hl = mix(hl, vec3(0.06, 0.80, 0.42) - HL, env); hr = mix(hr, vec3(-0.06, 0.76, 0.43) - HR, env * float(bag != 3)); }
      // curious about whoever walks by, and about what just happened next door
      float cheer = 0.0;
      #define FACE_TO(tx, ty, tz, wt) { vec2 dd = vec2(tx, tz) - t0.xz; float ang = mod(atan(dd.x, dd.y) - yaw + CPI, 2.0 * CPI) - CPI, ww = (wt) * (1.0 - smoothstep(1.9, 2.5, abs(ang))), hh = clamp(ang * 0.8, -1.15, 1.15), el = atan(ty - t0.y - 1.2 * H, max(0.3, length(dd))); \\
        hy = mix(hy, hh, ww); hp = mix(hp, clamp(-el * 0.7, -0.45, 0.35), ww); gaze = mix(gaze, vec2(clamp((ang - hh) * 1.6, -1.0, 1.0), clamp(el * 1.5, -1.0, 1.0)), ww); }
      float ed = distance(uEye.xz, t0.xz);
      if (ed < 9.0) { float q = T / 6.0, i = mod(floor(q), 983.0), fr = fract(q), want = mix(step(0.35, h1(i + ph * 5.0)), step(0.35, h1(i + 1.0 + ph * 5.0)), smoothstep(0.0, 0.06, fr)); float w = want * (1.0 - smoothstep(6.0, 9.0, ed)) * max(idle, 0.5) * (1.0 - env * float(pick < 0.24)); FACE_TO(uEye.x, uEye.y, uEye.z, w) browUp += 0.5 * w * (1.0 - smoothstep(1.5, 3.0, ed)); }
      for (int i = 0; i < 4; i++) { vec4 u = uPulse[i]; float age = uT - u.z; if (age < 4.0 && age >= 0.0) { float dd = distance(u.xy, t0.xz); if (dd < abs(u.w) && dd > 0.05) {
        float a = age - dd * 0.09, fall = 1.0 - smoothstep(abs(u.w) * 0.6, abs(u.w), dd); FACE_TO(u.x, t0.y + 1.2, u.y, fall * bump(a, 0.0, 0.18, 1.9, 2.6)) browUp += fall * bump(a, 0.0, 0.1, 1.2, 2.0);
        if (u.w > 0.0) { float e = fall * bump(a, 0.0, 0.14, 1.0, 1.4) * step(0.25, h1(ph * 17.0)); cheer = max(cheer, e); hop += e * abs(sin(a * 8.5)) * 0.2; } } } }
      handsUp = max(handsUp, cheer); smile = mix(smile, 1.6, max(handsUp, step(0.5, d4.z)));
      hy += d3.z;
      hl.z += walk * 0.17 * sin(wph); hr.z -= walk * 0.17 * sin(wph);
      hl = mix(hl, vec3(0.47, 1.50 + 0.07 * sin(uT * 17.0 + ph * 9.0), 0.12) - HL, handsUp); hr = mix(hr, vec3(-0.47, 1.50 + 0.07 * sin(uT * 17.0 + 2.0 + ph * 9.0), 0.12) - HR, handsUp);
      // blink
      { float k = fract(T / (2.8 + 2.4 * h1(ph * 3.0))) * 4.0; lid = mix(1.10, lid, clamp(abs(k - 0.07) / 0.07, 0.0, 1.0)); }

      // ---- apply to the parts
      float headW = part == ${PART.body} ? smoothstep(1.0, 1.07, p.y) : (part >= ${PART.eye} && part <= ${PART.brow}) || part == ${PART.topper} || isHat || part == ${PART.head} ? 1.0 : 0.0;
      if (part == ${PART.handL}) p += hl;
      else if (part == ${PART.handR} || part == ${PART.caseR}) p += hr;
      else if (part == ${PART.footL} || part == ${PART.footR}) { float sd = part == ${PART.footL} ? 1.0 : -1.0; p.z += walk * 0.15 * sin(wph) * -sd; p.y += walk * 0.10 * max(0.0, cos(wph) * -sd); if (part == ${PART.footR}) p.y += tap * 0.075 * smoothstep(-0.05, 0.16, p.z); }
      else if (part == ${PART.pupil}) p += vec3(gaze.x * 0.034, gaze.y * 0.030, -0.012 * dot(gaze, gaze) - 0.07 * (1.0 - smoothstep(1.115, 1.17, lid)));
      else if (part == ${PART.mouth}) { p.y = 1.075 + (p.y - 1.075) * clamp(smile, -0.8, 1.6); p.x *= 1.0 + 0.25 * handsUp; }
      else if (part == ${PART.brow}) p.y += 0.03 * min(browUp, 1.3) - 0.35 * max(0.0, 1.28 - lid) * 0.5;
      else if (part == ${PART.propeller}) turnY(p, uT * 5.0 + ph * 6.0 + d3.w * 30.0);
      if (headW > 0.0) { p.y -= 1.02; vec3 pt = p, nt = n; turnX(pt, hp); turnY(pt, hy); turnX(nt, hp); turnY(nt, hy); p = mix(p, pt, headW); n = mix(n, nt, headW); p.y += 1.02; }
      if (isHat) { p.y += d3.w; p.z -= d3.w * 0.25; }
      // breathing belly, weight from one foot to the other
      if (part == ${PART.body} || part == ${PART.outfit}) p.xz *= 1.0 + 0.014 * breath * bump(p.y, 0.1, 0.5, 0.7, 1.0);
    #endif
    #ifndef CROWD_DEPTH
      vObj = obj; vPart = float(part); vLk = uvec2(A, B); vEyeP = vec4(gaze, lid, smile); vTop = float(top);
    #endif
    bool planted = part == ${PART.footL} || part == ${PART.footR};
    float lean = (planted ? 0.0 : 0.028 * sin(T * 0.55) + 0.012 * sin(T * 1.3)) * idle + walk * 0.07 * sin(wph);
    p *= vec3(W, H, W); p.x += lean * p.y; p.y += abs(sin(wph)) * walk * 0.045 * float(!planted);
    p.y *= squash; p.xz *= 1.0 / sqrt(max(0.2, squash)); p *= d4.x;
    // cheat: people on the ramp grow with distance, so the spiral queue stays readable from the plaza
    if (!dyn) p *= 1.0 + 0.95 * smoothstep(0.3, 3.0, t0.y) * smoothstep(50.0, 130.0, distance(uEye, t0.xyz));
    vec3 c = vec3(0.0, 0.78 * H, 0.0); if (dyn) { p -= c; turnX(p, d3.x); turnX(n, d3.x); turnZ(p, d3.y); turnZ(n, d3.y); p += c; }
    p.y += hop; p.z += stepFwd;
    #ifdef CROWD_DEPTH
      { float near = 1.0 - smoothstep(uReach * 0.82, uReach, distance(uEye.xz, t0.xz)); p.y *= near; p.xz *= 0.93; }
    #endif
    turnY(p, yaw); turnY(n, yaw); P = p + t0.xyz; N = n;
  }
`;

const FRAG = /* glsl */ `
  varying vec3 vObj; flat varying float vPart; flat varying uvec2 vLk; flat varying vec4 vEyeP; flat varying float vTop; uniform vec3 uPal[36];
  #if defined(CROWD_REAL) || defined(CROWD_ACC)
    varying vec3 vTint;
  #endif
  const vec3 INK = vec3(${lin(PAL.ink)}), EYE = vec3(${lin(0xfffdf6)}), SHOE = vec3(${lin(PAL.woodDark)}), RED = vec3(${lin(PAL.stampRed)}), GOLD = vec3(${lin(PAL.gold)}), MOUTH = vec3(${lin(0x5a2a26)});
  float inside(float d) { return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); }
  /** Same for a small feature of the given size: fades out instead of growing once it is thinner than a pixel. */
  float dotty(float d, float size) { float w = max(fwidth(d), 1e-4); return clamp(0.5 - d / w, 0.0, 1.0) * min(1.0, size * 2.0 / w); }
  vec3 crowdColor() {
    uint A = vLk.x, B = vLk.y; vec3 o = vObj; int part = int(vPart + 0.5); vec3 col;
    vec3 skin = uPal[int(A & 7u)];
    #if defined(CROWD_REAL) || defined(CROWD_ACC)
      col = vTint;
      if (part == ${PART.eye} || part == ${PART.pupil}) col = mix(col, skin * vec3(0.90, 0.82, 0.78), smoothstep(vEyeP.z - 0.004, vEyeP.z + 0.004, o.y));
      if (part == ${PART.body}) col *= mix(1.0, mix(0.72, 1.0, smoothstep(1.0, 1.10, o.y)), step(1.0, o.y));
    #else
      vec3 cloth = uPal[5 + int((A >> 3) & 15u)], trim = uPal[5 + int((A >> 7) & 15u)], hairC = uPal[14 + int((A >> 11) & 7u)], hatC = uPal[22 + int((A >> 14) & 7u)];
      int hat = int((A >> 20) & 7u), hair = int((A >> 23) & 7u), glasses = int((A >> 26) & 3u), outfit = int(B & 7u);
      if (part == ${PART.body}) {
        col = cloth; float ang = atan(o.x, o.z), front = step(0.0, o.z);
        if (outfit == 0) col = mix(col, trim, inside(abs(o.y - 0.24) - 0.04));
        else if (outfit == 4) col = mix(col, trim, inside(max(abs(ang) - 0.95, abs(o.y - 0.5) - 0.275)));
        #ifndef CROWD_FAR
        else if (outfit == 1) { float k = 9.0; for (int i = 0; i < 3; i++) k = min(k, length(vec2(o.x, o.y - 0.84 + float(i) * 0.17))); col = mix(col, trim, dotty(k - 0.034, 0.034) * front); }
        #endif
        else if (outfit == 2) col = mix(col, trim, inside(max(abs(o.x) - 0.06, abs(o.y - 0.74) - 0.20)) * front);
        else if (outfit == 3) col = mix(col, trim, inside(max(abs(o.x - 0.12) - 0.065, abs(o.y - 0.79) - 0.17)) * front);
        col = mix(col, trim, inside(abs(o.y - (outfit == 3 ? 0.985 : 0.97)) - (outfit == 3 ? 0.06 : 0.034)));
        // head
        vec3 h = skin * mix(0.72, 1.0, smoothstep(1.0, 1.10, o.y)), d = normalize(o - vec3(0.0, 1.215, 0.0)); float hm = 0.0;
        #ifndef CROWD_FAR
          #define ELL(cx, cy, rx, ry) (length(vec2((o.x - (cx)) / (rx), (o.y - (cy)) / (ry))) - 1.0) * min(rx, ry)
          h = mix(h, h * vec3(0.93, 0.80, 0.76), dotty(ELL(0.0, 1.125, 0.042, 0.042), 0.04) * front);
          float ew = min(ELL(0.093, 1.2, 0.082, 0.089), ELL(-0.093, 1.2, 0.082, 0.089)); vec2 g = vEyeP.xy * vec2(0.034, 0.030);
          float pu = min(ELL(0.089 + g.x, 1.188 + g.y, 0.041, 0.043), ELL(-0.073 + g.x, 1.212 + g.y, 0.041, 0.043));
          vec3 eye = mix(EYE, INK, dotty(pu, 0.04)); eye = mix(eye, skin * vec3(0.90, 0.82, 0.78), smoothstep(vEyeP.z - 0.006, vEyeP.z + 0.006, o.y)); h = mix(h, eye, dotty(ew, 0.08) * front);
          h = mix(h, hairC, dotty(max(abs(abs(o.x) - 0.098) - 0.05, abs(o.y - 1.32) - 0.012), 0.012) * front);
          { float m = vEyeP.w, yy = o.y - 1.075 - clamp(m, -0.8, 1.6) * (o.x * o.x * 9.0 - 0.022); h = mix(h, MOUTH, dotty(max(abs(yy) - 0.012, abs(o.x) - 0.05), 0.012) * front); }
          if (glasses > 0) { float q = glasses == 1 ? abs(length(vec2(abs(o.x) - 0.095, o.y - 1.2)) - 0.092) - 0.013 : abs(max(abs(abs(o.x) - 0.097), abs(o.y - 1.2)) - 0.08) - 0.014; vec3 gc = glasses == 1 ? INK : RED;
            h = mix(h, gc, dotty(q, 0.014) * front); h = mix(h, gc, dotty(max(abs(o.y - 1.21) - 0.008, 0.18 - abs(o.x)), 0.008) * front); }
        #else
          h = mix(h, mix(EYE, INK, 0.35), 0.75 * front * inside(max(abs(o.x) - 0.16, abs(o.y - 1.2) - 0.07)));
        #endif
        bool lng = hair == 2 || hair == 5; float cut = hat != 0 && hat != 5 && !lng ? 1.32 : hair == 2 ? 1.5 : hair == 3 ? 1.36 : 1.3, tl = hair == 2 ? 0.5 : hair == 6 ? 0.3 : 0.43;
        if (hair != 0 && hair != 4) hm = inside(cos(cut) - dot(d, vec3(0.0, cos(tl), -sin(tl))));
        if (hair == 2 || (hair == 5 && hat != 0)) hm = max(hm, inside(1.15 - abs(ang)));
        if (hair == 6 && hat == 0) hm = max(hm, inside(1.375 - o.y));
        h = mix(h, hairC, hm); col = mix(col, h, inside(1.0 - o.y));
      } else if (part == ${PART.topper}) {
        int top = int(vTop + 0.5); col = top < 8 ? hatC : hairC;
        if (top == 1) col = mix(col, INK, inside(abs(o.y - 1.455) - 0.026)); else if (top == 7) col = mix(col, RED, inside(abs(o.y - 1.475) - 0.035));
        else if (top == 4) col = mix(col, trim, inside(abs(o.y - 1.44) - 0.03)); else if (top == 3) col = mix(col, trim, max(inside(o.y - 1.365), inside(1.61 - o.y)));
      } else if (part <= ${PART.handR}) col = skin;
      else if (part <= ${PART.footR}) col = SHOE;
      else col = uPal[30 + int((A >> 17) & 7u)];
    #endif
    // people shade each other: darker towards the feet, more so in a dense line
    bool dense = (B & ${1 << 25}u) != 0u;
    col *= part == ${PART.footL} || part == ${PART.footR} ? 0.7 : mix(dense ? 0.52 : 0.74, 1.0, smoothstep(0.02, dense ? 0.85 : 0.6, o.y));
    if ((B & ${1 << 24}u) != 0u && part != ${PART.eye} && part != ${PART.pupil}) col = mix(col, GOLD, 0.72);
    return col;
  }
`;
function lin(hex: number): string { const c = new THREE.Color(hex); return `${f(c.r)}, ${f(c.g)}, ${f(c.b)}`; }

export type Flavour = 'real' | 'acc' | 'paint' | 'far';
export function crowdMaterial(kind: Flavour): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 });
  const define = { real: '#define CROWD_REAL', acc: '#define CROWD_ACC', paint: '', far: '#define CROWD_FAR' }[kind];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, CROWD_UNIFORMS);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${define}\n${VERT}`)
      .replace('#include <beginnormal_vertex>', 'vec3 crowdP, crowdN; crowd(crowdP, crowdN); vec3 objectNormal = crowdN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = crowdP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${define}\n${FRAG}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = crowdColor();')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n if (int(vPart + 0.5) == ${PART.eye} || int(vPart + 0.5) == ${PART.pupil}) roughnessFactor = 0.28;`)
      .replace('#include <emissivemap_fragment>', `{ float rim = 1.0 - max(0.0, dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += diffuseColor.rgb * (0.07 + vec3(1.0, 0.86, 0.62) * 0.55 * rim * rim * rim); }
        if ((vLk.y & ${1 << 24}u) != 0u) totalEmissiveRadiance += diffuseColor.rgb * 0.35;`);
  };
  m.customProgramCacheKey = () => `crowd-${kind}`;
  return m;
}
export function crowdDepthMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, CROWD_UNIFORMS);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n#define CROWD_DEPTH\n${VERT}`).replace('#include <begin_vertex>', 'vec3 crowdP, crowdN; crowd(crowdP, crowdN); vec3 transformed = crowdP;');
  };
  m.customProgramCacheKey = () => 'crowd-depth';
  return m;
}

/** Soft ground shadows: a contact spot for everyone, plus a long one where the real shadow map ends. Multiplies the ground. */
export function blobMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, toneMapped: false, uniforms: CROWD_UNIFORMS,
    vertexShader: /* glsl */ `${FETCH} uniform vec3 uSun; varying vec2 vQ; flat varying vec4 vK; varying float vHaze;
      void main() {
        vec4 t0; uvec4 t1; float hop = 0.0, sc = 1.0;
        if (aId >= DYN) { t0 = uintBitsToFloat(dynT(0)); t1 = dynT(1); hop = uintBitsToFloat(dynT(2).x); sc = uintBitsToFloat(dynT(4).x); } else { t0 = uintBitsToFloat(statT(0)); t1 = statT(1); }
        uint B = t1.y; float H = 0.84 + float((B >> 3) & 63u) / 63.0 * 0.32, d = distance(uEye, t0.xyz);
        float far = smoothstep(uReach * 0.78, uReach, distance(uEye.xz, t0.xz)); bool ramp = (B & ${1 << 26}u) != 0u; if (ramp) far = 0.0;
        float len = 1.5 * H * length(uSun.xz) / uSun.y * far * step(hop, 0.3), up = 1.0 / (1.0 + 2.0 * hop);
        float lo = -0.56, hi = 0.56 + len; vQ = vec2(position.x * 0.56, mix(lo, hi, position.y));
        vec2 dir = -normalize(uSun.xz), sd = vec2(-dir.y, dir.x), g = sd * vQ.x + dir * vQ.y; vK = vec4(len, far * ((B & ${1 << 25}u) != 0u ? 0.42 : 0.62), up * sc * smoothstep(3.0, 1.0, hop), H);
        vec4 mv = viewMatrix * vec4(t0.x + g.x, t0.y + 0.025 + min(0.05, d * 0.0006), t0.z + g.y, 1.0); vHaze = exp(-0.0021 * length(mv.xyz)); gl_Position = projectionMatrix * mv;
        if (vK.z <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; flat varying vec4 vK; varying float vHaze;
      void main() {
        float r = length(vQ), c = (1.0 - smoothstep(0.10, 0.54, r)) * 0.62, k = clamp(vQ.y / max(vK.x, 0.01), 0.0, 1.0), soft = mix(0.10, 0.24, k);
        float l = vK.x > 0.05 ? length(vec2(vQ.x, vQ.y - clamp(vQ.y, 0.0, vK.x))) - 0.30 : 1.0, s = (1.0 - smoothstep(-soft, soft, l)) * vK.y * (1.0 - 0.35 * k);
        float a = (1.0 - (1.0 - c) * (1.0 - s)) * vK.z * vHaze; gl_FragColor = vec4(mix(vec3(1.0), vec3(0.30, 0.29, 0.33), a), 1.0);
      }`,
  });
}
