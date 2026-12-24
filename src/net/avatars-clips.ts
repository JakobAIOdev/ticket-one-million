import { clip, FP_CLIPS, type Clip } from '@/player/kit/clips';
import type { HandAction } from '@/player/kit/types';

const UP = 1.4;
/** Third-person emotes in avatar space (feet at 0, looking to -Z). Everything else reuses the first-person clips, enlarged. */
export const TP_CLIPS: Record<HandAction, Clip> = {
  ...FP_CLIPS,
  wave: clip({
    dur: 1.7, abs: true, prop: null, poseR: [[0, 'open'], [1.5, 'relaxed']],
    r: [[0, 'l', { x: 0.45, y: 1.1, z: -0.12, rx: UP }], [0.2, 's', { x: 0.44, y: 1.5, z: -0.12, rx: UP, rz: -0.55 }], ...[0, 1, 2, 3, 4].map((i) => [0.42 + i * 0.22, 's', { x: i % 2 ? 0.42 : 0.62, y: i % 2 ? 1.52 : 1.47, z: -0.12, rx: UP, rz: i % 2 ? -0.5 : 0.65 }] as const), [1.7, 's', { x: 0.48, y: 0.95, z: -0.1, rx: 0.4 }]],
  }),
  cheer: clip({
    dur: 1.6, abs: true, prop: null, l: 'same', poseR: [[0, 'fist'], [1.4, 'relaxed']],
    r: [[0, 'l', { x: 0.42, y: 0.8, z: -0.1, rx: UP }], ...[0, 1, 2, 3, 4, 5].map((i) => [0.18 + i * 0.2, i % 2 ? 's' : 'o', { x: i % 2 ? 0.5 : 0.4, y: i % 2 ? 1.4 : 1.82, z: -0.06, rx: UP, rz: i % 2 ? 0.25 : -0.15, sq: i % 2 ? -0.15 : 0.2 }] as const), [1.6, 's', { x: 0.45, y: 0.8, z: -0.1, rx: 0.2 }]],
  }),
  point: clip({
    dur: 1.4, abs: true, prop: null, poseR: [[0, 'point'], [1.2, 'relaxed']],
    r: [[0, 'l', { x: 0.36, y: 1.0, z: -0.15, rx: 0.4, rz: -0.6 }], [0.2, 'o', { x: 0.28, y: 1.05, z: -0.74, rx: 0.05, rz: -0.6, sq: 0.15 }], [0.36, 's', { x: 0.3, y: 1.04, z: -0.58, rx: 0.08, rz: -0.6 }], [0.54, 'o', { x: 0.28, y: 1.06, z: -0.76, rx: 0.05, rz: -0.6, sq: 0.12 }], [1.05, 's', { x: 0.28, y: 1.05, z: -0.7, rx: 0.05, rz: -0.6 }], [1.4, 's', { x: 0.4, y: 0.75, z: -0.15, rx: -0.4, rz: -0.8 }]],
  }),
  facepalm: clip({
    dur: 1.9, abs: true, prop: null, poseR: [[0, 'open'], [0.2, 'flat'], [1.65, 'relaxed']],
    r: [[0, 'l', { x: 0.42, y: 1.0, z: -0.3, rx: 1.2, ry: 1.2 }], [0.2, 'o', { x: 0.28, y: 1.15, z: -0.74, rx: 1.45, ry: 2.7, rz: 0.2 }], [0.32, 'i', { x: 0.04, y: 1.1, z: -0.52, rx: 1.45, ry: 3.1, rz: 0.4, sq: -0.2 }], [0.7, 's', { x: 0.04, y: 1.06, z: -0.54, rx: 1.4, ry: 3.1, rz: 0.4 }], [1.4, 's', { x: 0.04, y: 1.02, z: -0.55, rx: 1.4, ry: 3.1, rz: 0.4 }], [1.9, 's', { x: 0.42, y: 0.7, z: -0.1, rx: -0.4, ry: 0.4, rz: -0.8 }]],
  }),
  dance: clip({
    dur: 2.0, abs: true, prop: null, poseR: [[0, 'thumb']], poseL: [[0, 'thumb']],
    r: Array.from({ length: 9 }, (_, i) => [i * 0.25, 's', { x: i % 2 ? 0.5 : 0.36, y: i % 2 ? 1.32 : 0.74, z: i % 2 ? -0.16 : -0.34, rx: 0.4, ry: 0.3, rz: i % 2 ? -1.1 : -1.7, sq: i % 2 ? 0.12 : -0.12 }] as const),
    l: Array.from({ length: 9 }, (_, i) => [i * 0.25, 's', { x: i % 2 ? 0.36 : 0.5, y: i % 2 ? 0.74 : 1.32, z: i % 2 ? -0.34 : -0.16, rx: 0.4, ry: 0.3, rz: i % 2 ? -1.7 : -1.1, sq: i % 2 ? -0.12 : 0.12 }] as const),
  }),
};
