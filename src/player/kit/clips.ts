import type { HandAction, HandPose } from './types';
import type { PropId } from './props';

/**
 * Hand clips as keyframes. Values are offsets from the resting hand (or absolute positions when `abs`),
 * always written for a RIGHT hand; left hand keys are mirrored by the rig.
 * Channels: x y z, rx ry rz (order YXZ), sq = squash (negative flattens).
 */
export const CH = 7;
export type Ease = 'l' | 's' | 'i' | 'o';
type K = Partial<Record<'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz' | 'sq', number>>;
type Key = readonly [t: number, ease: Ease, k?: K];

export interface Track { n: number; t: Float32Array; ease: Ease[]; v: Float32Array }
export interface Clip {
  dur: number;
  abs: boolean;
  r: Track; l: Track | null;
  poseR: readonly (readonly [number, HandPose])[];
  poseL: readonly (readonly [number, HandPose])[];
  /** Prop held during the clip; undefined keeps whatever the mode asks for. */
  prop: PropId | null | undefined;
  /** Time at which the prop leaves the hand. */
  release: number;
}
interface Src { dur: number; abs?: boolean; r: Key[]; l?: Key[] | 'same'; poseR?: [number, HandPose][]; poseL?: [number, HandPose][]; prop?: PropId | null; release?: number }

const ORDER = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'sq'] as const;
function track(keys: Key[]): Track {
  const v = new Float32Array(keys.length * CH);
  keys.forEach(([, , k], i) => ORDER.forEach((c, j) => { v[i * CH + j] = k?.[c] ?? 0; }));
  return { n: keys.length, t: Float32Array.from(keys, (k) => k[0]), ease: keys.map((k) => k[1]), v };
}
export function clip(s: Src): Clip {
  const r = track(s.r);
  return {
    dur: s.dur, abs: s.abs ?? false, r, l: s.l === 'same' ? r : s.l ? track(s.l) : null,
    poseR: s.poseR ?? [], poseL: s.poseL ?? (s.l === 'same' ? s.poseR ?? [] : []), prop: s.prop, release: s.release ?? Infinity,
  };
}

/** Writes the CH channels at time t. */
export function sample(tr: Track, t: number, out: Float32Array, o: number): void {
  let i = 0;
  while (i < tr.n - 1 && t >= tr.t[i + 1]!) i++;
  const a = i * CH;
  if (i === tr.n - 1 || t <= tr.t[0]!) { for (let c = 0; c < CH; c++) out[o + c] = tr.v[a + c]!; return; }
  let u = (t - tr.t[i]!) / (tr.t[i + 1]! - tr.t[i]!);
  switch (tr.ease[i + 1]) {
    case 's': u = u * u * (3 - 2 * u); break;
    case 'i': u = u * u * u; break;
    case 'o': u = 1 - (1 - u) ** 3; break;
  }
  for (let c = 0; c < CH; c++) out[o + c] = tr.v[a + c]! + (tr.v[a + CH + c]! - tr.v[a + c]!) * u;
}

const UP = 1.32;
/** First person. Impacts land about 0.1 to 0.17 s in, so sound and effects started with play() fit. */
export const FP_CLIPS: Record<HandAction, Clip> = {
  grab: clip({
    dur: 0.38, poseR: [[0, 'open'], [0.12, 'grip'], [0.29, 'relaxed']],
    r: [[0, 'l'], [0.11, 'o', { x: -0.06, y: 0.035, z: -0.13, rx: 0.12, ry: 0.25, rz: 0.25, sq: 0.14 }], [0.16, 's', { x: -0.065, y: 0.02, z: -0.125, rx: 0.02, ry: 0.25, rz: 0.2, sq: -0.2 }], [0.27, 's', { x: -0.06, y: 0.045, z: 0.03, rx: 0.4, ry: 0.15, sq: 0.06 }], [0.38, 's']],
  }),
  put: clip({
    dur: 0.4, poseR: [[0, 'grip'], [0.13, 'flat'], [0.3, 'relaxed']],
    r: [[0, 'l'], [0.07, 'o', { x: -0.03, y: 0.045, z: 0.04, rx: 0.4, ry: 0.2 }], [0.17, 'o', { x: -0.09, y: 0.05, z: -0.14, rx: 0.1, ry: 0.35, rz: 0.3, sq: 0.1 }], [0.23, 's', { x: -0.09, y: 0.02, z: -0.14, rx: 0.0, ry: 0.35, rz: 0.3, sq: -0.18 }], [0.4, 's']],
  }),
  throw: clip({
    dur: 0.48, prop: 'letter', release: 0.12, poseR: [[0, 'grip'], [0.1, 'open'], [0.32, 'relaxed']],
    r: [[0, 'l', { x: 0.01, y: 0.12, z: 0.06, rx: 0.8 }], [0.05, 'o', { x: 0.02, y: 0.15, z: 0.09, rx: 1.0, sq: -0.1 }], [0.13, 'i', { x: -0.07, y: 0.1, z: -0.17, rx: 0.2, ry: 0.4, sq: 0.22 }], [0.22, 'o', { x: -0.13, y: 0.0, z: -0.13, rx: -0.15, ry: 0.75, rz: 0.2, sq: 0.05 }], [0.48, 's']],
  }),
  shove: clip({
    dur: 0.46, l: 'same', poseR: [[0, 'open'], [0.3, 'relaxed']],
    r: [[0, 'l'], [0.08, 'o', { x: -0.03, y: 0.06, z: 0.07, rx: 1.0, sq: -0.08 }], [0.16, 'i', { x: -0.11, y: 0.12, z: -0.2, rx: 1.15, sq: -0.2 }], [0.24, 's', { x: -0.11, y: 0.11, z: -0.18, rx: 1.0, sq: 0.08 }], [0.46, 's']],
  }),
  stampOk: clip({
    dur: 0.44, prop: 'stamp', poseR: [[0, 'grip']],
    r: [[0, 'l'], [0.06, 'o', { y: 0.055, z: 0.03, rx: 0.3, sq: 0.08 }], [0.13, 'i', { x: -0.05, y: -0.085, z: -0.06, rx: -0.05, sq: -0.28 }], [0.18, 'o', { x: -0.05, y: -0.08, z: -0.06, rx: -0.05, sq: -0.12 }], [0.28, 's', { x: -0.02, y: 0.035, z: -0.02, rx: 0.12, sq: 0.1 }], [0.44, 's']],
  }),
  stampPerfect: clip({
    dur: 0.6, prop: 'stamp', poseR: [[0, 'grip']],
    r: [[0, 'l'], [0.08, 'o', { x: 0.02, y: 0.12, z: 0.05, rx: 0.6, sq: 0.2 }], [0.15, 'i', { x: -0.08, y: -0.1, z: -0.08, rx: -0.05, sq: -0.45 }], [0.2, 'l', { x: -0.08, y: -0.095, z: -0.08, rx: -0.05, sq: -0.32 }], [0.33, 'o', { x: -0.01, y: 0.12, z: -0.01, rx: 0.3, rz: 0.4, sq: 0.24 }], [0.43, 's', { y: 0.08, rx: 0.2, rz: -0.35, sq: -0.05 }], [0.6, 's']],
  }),
  stampMiss: clip({
    dur: 0.58, prop: 'stamp', poseR: [[0, 'grip']],
    r: [[0, 'l'], [0.07, 'o', { y: 0.05, z: 0.03, rx: 0.3 }], [0.14, 'i', { x: 0.0, y: -0.07, z: -0.05, rz: -0.6, rx: -0.1, sq: -0.15 }], [0.23, 'o', { x: 0.05, y: 0.0, z: -0.02, rz: -0.85, sq: 0.05 }], [0.31, 's', { x: -0.03, rz: 0.4 }], [0.39, 's', { x: 0.03, rz: -0.3 }], [0.47, 's', { x: -0.015, rz: 0.15 }], [0.58, 's']],
  }),
  build: clip({
    dur: 0.5, prop: 'blueprint', poseR: [[0, 'grip']],
    r: [[0, 'l'], [0.09, 'o', { x: 0.03, y: 0.09, z: 0.05, rx: 0.6, sq: 0.08 }], [0.17, 'i', { x: -0.08, y: 0.01, z: -0.09, rx: -0.85, ry: 0.35, sq: -0.24 }], [0.22, 'l', { x: -0.08, y: 0.015, z: -0.09, rx: -0.78, ry: 0.35, sq: -0.1 }], [0.33, 's', { x: -0.03, y: 0.06, z: -0.03, rx: 0.15, rz: 0.4, sq: 0.1 }], [0.5, 's']],
  }),
  demolish: clip({
    dur: 0.54, prop: 'mallet', poseR: [[0, 'grip']],
    r: [[0, 'l'], [0.1, 'o', { x: 0.03, y: 0.12, z: 0.03, rx: 0.8, sq: 0.12 }], [0.17, 'i', { x: -0.07, y: 0.02, z: -0.1, rx: -1.05, ry: 0.35, sq: -0.3 }], [0.22, 'l', { x: -0.07, y: 0.025, z: -0.1, rx: -1.0, ry: 0.35, sq: -0.15 }], [0.33, 'o', { x: -0.03, y: 0.09, z: -0.03, rx: 0.3, sq: 0.08 }], [0.54, 's']],
  }),
  link: clip({
    dur: 0.46, prop: 'plug', poseR: [[0, 'grip']],
    r: [[0, 'l'], [0.09, 'o', { x: 0.01, y: 0.02, z: 0.08, rx: 0.1, sq: -0.05 }], [0.17, 'i', { x: -0.09, y: 0.05, z: -0.13, sq: 0.16 }], [0.22, 'l', { x: -0.085, y: 0.05, z: -0.11, sq: -0.26 }], [0.3, 's', { x: -0.09, y: 0.05, z: -0.12, rz: -0.6 }], [0.46, 's']],
  }),
  press: clip({
    dur: 0.38, poseR: [[0, 'point'], [0.31, 'relaxed']],
    r: [[0, 'l'], [0.07, 'o', { x: -0.04, y: 0.07, z: 0.04, ry: 0.2 }], [0.14, 'i', { x: -0.1, y: 0.09, z: -0.14, rx: -0.05, ry: 0.4, sq: 0.12 }], [0.19, 'l', { x: -0.095, y: 0.09, z: -0.125, rx: -0.05, ry: 0.4, sq: -0.22 }], [0.38, 's']],
  }),
  wave: clip({
    dur: 1.45, abs: true, prop: null, poseR: [[0, 'open'], [1.25, 'relaxed']],
    r: [[0, 'l', { x: 0.2, y: -0.11, z: -0.5, rx: UP, rz: -0.35 }], [0.18, 's', { x: 0.2, y: -0.09, z: -0.5, rx: UP, rz: -0.5 }], [0.4, 's', { x: 0.235, y: -0.09, z: -0.5, rx: UP, rz: 0.4 }], [0.62, 's', { x: 0.19, y: -0.085, z: -0.5, rx: UP, rz: -0.5 }], [0.84, 's', { x: 0.235, y: -0.09, z: -0.5, rx: UP, rz: 0.4 }], [1.06, 's', { x: 0.195, y: -0.09, z: -0.5, rx: UP, rz: -0.4 }], [1.45, 's', { x: 0.23, y: -0.2, z: -0.5, rx: 0.8, rz: -0.1 }]],
  }),
  cheer: clip({
    dur: 1.5, abs: true, prop: null, l: 'same', poseR: [[0, 'fist'], [1.3, 'relaxed']],
    r: [[0, 'l', { x: 0.22, y: -0.25, z: -0.48, rx: UP }], [0.16, 'o', { x: 0.21, y: -0.02, z: -0.5, rx: UP, rz: -0.2, sq: 0.18 }], [0.36, 's', { x: 0.23, y: -0.17, z: -0.48, rx: UP, rz: 0.1, sq: -0.15 }], [0.54, 'o', { x: 0.21, y: -0.01, z: -0.5, rx: UP, rz: -0.2, sq: 0.18 }], [0.74, 's', { x: 0.23, y: -0.17, z: -0.48, rx: UP, rz: 0.1, sq: -0.15 }], [0.92, 'o', { x: 0.205, y: 0.0, z: -0.5, rx: UP, rz: -0.25, sq: 0.2 }], [1.15, 's', { x: 0.21, y: -0.02, z: -0.5, rx: UP, rz: -0.2 }], [1.5, 's', { x: 0.24, y: -0.25, z: -0.5, rx: 0.6 }]],
  }),
  point: clip({
    dur: 1.1, abs: true, prop: null, poseR: [[0, 'point'], [0.92, 'relaxed']],
    r: [[0, 'l', { x: 0.17, y: -0.15, z: -0.42, rx: 0.3, ry: 0.55, rz: -0.5 }], [0.17, 'o', { x: 0.14, y: -0.135, z: -0.56, rx: 0.2, ry: 0.55, rz: -0.6, sq: 0.12 }], [0.3, 's', { x: 0.155, y: -0.14, z: -0.5, rx: 0.12, ry: 0.55, rz: -0.6 }], [0.46, 'o', { x: 0.14, y: -0.135, z: -0.56, rx: 0.2, ry: 0.55, rz: -0.6, sq: 0.1 }], [0.8, 's', { x: 0.145, y: -0.14, z: -0.54, rx: 0.1, ry: 0.55, rz: -0.6 }], [1.1, 's', { x: 0.2, y: -0.2, z: -0.5, rx: 0.3, ry: 0.55, rz: -0.4 }]],
  }),
  facepalm: clip({
    dur: 1.5, abs: true, prop: null, poseR: [[0, 'open'], [0.2, 'flat'], [1.2, 'relaxed']],
    r: [[0, 'l', { x: 0.22, y: -0.14, z: -0.45, rx: 1.1, ry: 0.7 }], [0.18, 'o', { x: 0.2, y: -0.02, z: -0.5, rx: 1.5, ry: 2.4, rz: 0.2 }], [0.3, 'i', { x: 0.045, y: -0.045, z: -0.3, rx: 1.5, ry: 3.0, rz: 0.45, sq: -0.12 }], [0.6, 's', { x: 0.045, y: -0.055, z: -0.31, rx: 1.45, ry: 3.0, rz: 0.4 }], [1.05, 's', { x: 0.04, y: -0.12, z: -0.32, rx: 1.45, ry: 3.0, rz: 0.4 }], [1.5, 's', { x: 0.23, y: -0.25, z: -0.48, rx: 0.5, ry: 0.4 }]],
  }),
  dance: clip({
    dur: 2.0, abs: true, prop: null, poseR: [[0, 'thumb'], [1.8, 'relaxed']], poseL: [[0, 'thumb'], [1.8, 'relaxed']],
    r: Array.from({ length: 9 }, (_, i): Key => [i * 0.25, 's', { x: 0.2 + (i % 2) * 0.05, y: i % 2 ? -0.07 : -0.21, z: -0.5, rx: 0.5, ry: 0.35, rz: i % 2 ? -1.0 : -1.9, sq: i % 2 ? 0.1 : -0.12 }]),
    l: Array.from({ length: 9 }, (_, i): Key => [i * 0.25, 's', { x: 0.2 + ((i + 1) % 2) * 0.05, y: i % 2 ? -0.21 : -0.07, z: -0.5, rx: 0.5, ry: 0.35, rz: i % 2 ? -1.9 : -1.0, sq: i % 2 ? -0.12 : 0.1 }]),
  }),
};
