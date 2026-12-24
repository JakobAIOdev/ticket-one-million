import type { SfxId } from '@/shared/types';
import { hz, pick, range, type Rng } from './rng';
import { wob, type Voice } from './synth';

/** Sounds the module plays on its own, on top of the contract's list. */
export type ExtraId = 'eventLost' | 'permit' | 'move' | 'mPaper' | 'mPrint' | 'mStamp' | 'mRefine' | 'till' | 'tick' | 'pat' | 'finale' | 'applause' | 'chair' | 'coo';
export type SoundId = SfxId | ExtraId;
/** Notes of the music at this moment, so that bells agree with it. */
export interface Tuning { key: number; root: number; third: number; fifth: number; pent: readonly number[] }
export interface SfxCtx { r: Rng; tune: Tuning; /** Relative pitch, 1 = as designed. */ p: number }
export interface Recipe {
  /** Final level trim; levels are balanced with dev/audio-check. */
  g: number;
  /** 1 = first to go when it gets crowded, 5 = always heard. */
  prio: number;
  /** Seconds before the same sound may start again. */
  gap: number; max: number;
  /** Reverb share. */
  wet: number;
  play(v: Voice, c: SfxCtx): void;
}
/** Pitch class as a note at or above `from`. */
const up = (pc: number, from: number): number => from + ((((pc - from) % 12) + 12) % 12);
const DESK = [[1, 1, 1], [2.71, 0.2, 0.4], [5.1, 0.05, 0.16]] as const;
const VIBE = [[1, 1, 1], [4, 0.13, 0.35], [10.2, 0.015, 0.08]] as const;
const WOOD = [[1, 1, 1], [2.57, 0.4, 0.6], [4.6, 0.12, 0.4]] as const;

const rubber = (v: Voice, c: SfxCtx, g: number, at = 0): void => { // the hollow "tock" of a stamp leaving the pad
  const w = c.p * wob(c.r, 0.04);
  v.tone({ at, f: 330 * w, to: 176 * w, glide: 0.05, a: 0.002, d: 0.13, g: g * 0.75 });
  v.tone({ at, type: 'triangle', f: 690 * w, to: 520 * w, glide: 0.03, d: 0.045, g: g * 0.24 });
  v.hiss({ at, buf: 'pink', type: 'lowpass', f: 1300, d: 0.05, g: g * 0.5 });
};
const thump = (v: Voice, c: SfxCtx, g: number, f = 120, at = 0): void => { const w = c.p * wob(c.r, 0.05); v.tone({ at, f: f * w, to: f * 0.52 * w, glide: 0.09, a: 0.003, d: 0.24, g }); };
const wood = (v: Voice, c: SfxCtx, f: number, g: number, at = 0): void => { v.bell(f * c.p * wob(c.r, 0.03), WOOD, { at, g, d: 0.12 }); v.hiss({ at, buf: 'pink', f: 900, d: 0.03, g: g * 0.5 }); };
const rustle = (v: Voice, c: SfxCtx, g: number, f: number, to: number, d: number, at = 0): void => v.hiss({ at, buf: 'paper', f: f * wob(c.r, 0.1), to, q: 0.55, a: 0.018, hold: d * 0.4, d: d * 0.6, g, rate: range(c.r, 0.75, 1.05) });
const coin = (v: Voice, f: number, g: number, at = 0, d = 0.5): void => v.bell(f, DESK, { at, g, d, a: 0.003 });
const puff = (v: Voice, c: SfxCtx, g: number, f: number, to: number, d: number, at = 0, a = 0.01): void => v.hiss({ at, buf: 'pink', type: 'lowpass', f: f * wob(c.r, 0.08), to, a, d, g });

export const SFX: Record<SoundId, Recipe> = {
  uiHover: { g: 0.9, prio: 1, gap: 0.045, max: 2, wet: 0, play(v, c) { v.hiss({ buf: 'paper', f: 1500 * wob(c.r, 0.12), d: 0.04, a: 0.004, g: 0.6 }); v.tone({ f: 620 * wob(c.r, 0.06), d: 0.03, a: 0.003, g: 0.1 }); } },
  uiClick: { g: 0.6, prio: 3, gap: 0.03, max: 3, wet: 0, play(v, c) { const w = wob(c.r, 0.05); v.tone({ f: 410 * w, to: 250 * w, glide: 0.03, d: 0.07, g: 0.6 }); v.hiss({ buf: 'pink', f: 1400 * w, d: 0.025, g: 0.6 }); v.tone({ at: 0.05, f: 560 * w, d: 0.035, g: 0.12 }); } },
  uiOpen: { g: 0.55, prio: 3, gap: 0.08, max: 2, wet: 0.05, play(v, c) { rustle(v, c, 0.9, 700, 1700, 0.17); wood(v, c, 300, 0.35, 0.1); v.tone({ at: 0.1, f: 150, to: 95, d: 0.1, g: 0.3 }); } },
  uiClose: { g: 0.55, prio: 3, gap: 0.08, max: 2, wet: 0.05, play(v, c) { rustle(v, c, 0.8, 1500, 550, 0.13); wood(v, c, 235, 0.4, 0.075); v.tone({ at: 0.075, f: 130, to: 80, d: 0.12, g: 0.4 }); } },
  buy: { g: 0.36, prio: 4, gap: 0.06, max: 3, wet: 0.14, play(v, c) {
    v.hiss({ buf: 'pink', f: 1100, d: 0.03, g: 0.5 }); v.tone({ f: 190, to: 120, d: 0.07, g: 0.4 });
    const a = hz(up(c.tune.root, 79)), b = hz(up(c.tune.fifth, up(c.tune.root, 79))); coin(v, a, 0.42, 0.05, 0.55); coin(v, b, 0.36, 0.12 + c.r() * 0.015, 0.8); v.hiss({ at: 0.11, buf: 'paper', f: 1900, d: 0.09, g: 0.16 });
  } },
  deny: { g: 0.5, prio: 4, gap: 0.16, max: 1, wet: 0.02, play(v, c) { const w = wob(c.r, 0.03); for (const [at, f] of [[0, 196], [0.12, 156]] as const) { v.tone({ at, type: 'triangle', f: f * w, to: f * 0.93 * w, a: 0.006, hold: 0.03, d: 0.11, g: 0.5, lp: 900 }); v.hiss({ at, buf: 'pink', type: 'lowpass', f: 600, d: 0.05, g: 0.3 }); } } },
  grab: { g: 1.2, prio: 3, gap: 0.06, max: 3, wet: 0.03, play(v, c) { rustle(v, c, 0.9, 620 * c.p, 1250 * c.p, 0.15); puff(v, c, 0.25, 420, 300, 0.06); } },
  put: { g: 0.65, prio: 3, gap: 0.06, max: 3, wet: 0.03, play(v, c) { rustle(v, c, 0.65, 1500 * c.p, 700 * c.p, 0.09); thump(v, c, 0.4, 185, 0.03); puff(v, c, 0.4, 800, 350, 0.06, 0.03, 0.003); } },
  throw: { g: 1.25, prio: 3, gap: 0.08, max: 3, wet: 0.05, play(v, c) { v.hiss({ buf: 'pink', f: 380 * c.p, to: 1300 * c.p, glide: 0.13, q: 1.1, a: 0.07, d: 0.2, g: 0.9 }); rustle(v, c, 0.4, 1600, 900, 0.26, 0.04); } },
  step: { g: 0.34, prio: 1, gap: 0.12, max: 3, wet: 0.03, play(v, c) { const w = wob(c.r, 0.12); v.tone({ f: 118 * w, to: 72 * w, a: 0.004, d: 0.09, g: 0.5 }); v.hiss({ buf: 'pink', type: 'lowpass', f: range(c.r, 480, 820), a: 0.004, d: 0.07, g: 0.6 }); v.hiss({ at: 0.035, buf: 'paper', f: 1200 * w, a: 0.01, d: 0.05, g: 0.16 }); } },
  jump: { g: 0.45, prio: 2, gap: 0.1, max: 2, wet: 0.03, play(v, c) { const w = wob(c.r, 0.06); v.tone({ f: 190 * w, to: 330 * w, glide: 0.11, a: 0.012, d: 0.16, g: 0.35 }); v.hiss({ buf: 'pink', f: 500, to: 1100, a: 0.03, d: 0.13, g: 0.6 }); } },
  land: { g: 0.62, prio: 2, gap: 0.12, max: 2, wet: 0.05, play(v, c) { thump(v, c, 0.8, 105); puff(v, c, 0.6, 520, 220, 0.12, 0, 0.004); rustle(v, c, 0.15, 1100, 700, 0.09, 0.03); } },
  shove: { g: 0.6, prio: 3, gap: 0.15, max: 2, wet: 0.05, play(v, c) { // cloth, a soft bump and a small, not very offended "oh"
    puff(v, c, 0.7, 700, 260, 0.11, 0, 0.012); thump(v, c, 0.5, 135, 0.02);
    const w = range(c.r, 0.8, 1.35), f = v.formants([[430 * w ** 0.3, 5, 1], [820 * w ** 0.3, 7, 0.5], [2300, 9, 0.05]]); v.tone({ at: 0.06, type: 'sawtooth', f: 165 * w, to: 118 * w, glide: 0.18, a: 0.025, hold: 0.04, d: 0.16, g: 0.85 }, f.in);
  } },
  stampOk: { g: 0.72, prio: 4, gap: 0.05, max: 3, wet: 0.06, play(v, c) { thump(v, c, 0.55, 128); rubber(v, c, 0.95, 0.004); rustle(v, c, 0.2, 1300, 800, 0.06, 0.03); } },
  stampPerfect: { g: 0.72, prio: 4, gap: 0.05, max: 3, wet: 0.16, play(v, c) {
    thump(v, c, 0.55, 124); rubber(v, c, 0.95, 0.004); const a = up(c.tune.root, 69), b = up(c.tune.third, a);
    v.bell(hz(a), VIBE, { at: 0.02, g: 0.17, d: 0.7, a: 0.004 }); v.bell(hz(b), VIBE, { at: 0.055, g: 0.2, d: 0.95, a: 0.004 });
  } },
  stampMiss: { g: 0.7, prio: 4, gap: 0.12, max: 2, wet: 0.03, play(v, c) { thump(v, c, 0.6, 96); const w = wob(c.r, 0.06); v.tone({ at: 0.03, type: 'triangle', f: 300 * w, to: 150 * w, glide: 0.17, a: 0.015, d: 0.2, g: 0.32, lp: 1000 }); v.hiss({ at: 0.02, buf: 'pink', f: 700, to: 320, a: 0.01, d: 0.13, g: 0.5 }); } },
  build: { g: 0.6, prio: 3, gap: 0.07, max: 3, wet: 0.08, play(v, c) { thump(v, c, 0.6, 110); wood(v, c, 260, 0.5); wood(v, c, 345, 0.42, 0.085 + c.r() * 0.01); coin(v, hz(up(c.tune.fifth, 74)), 0.09, 0.09, 0.35); } },
  demolish: { g: 0.6, prio: 3, gap: 0.09, max: 3, wet: 0.08, play(v, c) { let at = 0; for (const f of [330, 262, 196]) { wood(v, c, f * wob(c.r, 0.06), 0.42, at); at += range(c.r, 0.06, 0.1); } thump(v, c, 0.6, 92, at); puff(v, c, 0.55, 900, 300, 0.24, at, 0.01); } },
  move: { g: 0.6, prio: 2, gap: 0.09, max: 2, wet: 0.05, play(v, c) { puff(v, c, 0.4, 700, 400, 0.13, 0, 0.03); wood(v, c, 250, 0.4, 0.1); } },
  levelUp: { g: 0.48, prio: 4, gap: 0.12, max: 2, wet: 0.2, play(v, c) { thump(v, c, 0.5, 120); const a = up(c.tune.root, 67); [a, up(c.tune.third, a), up(c.tune.fifth, a)].forEach((n, i) => v.bell(hz(n), VIBE, { at: 0.03 + i * 0.075, g: 0.3, d: 0.5 + i * 0.22, a: 0.004 })); v.hiss({ buf: 'pink', f: 500, to: 1500, a: 0.1, d: 0.2, g: 0.2 }); } },
  served: { g: 0.68, prio: 2, gap: 0.045, max: 6, wet: 0.1, play(v, c) { // soft stamp and one till tine
    v.tone({ f: 215 * wob(c.r, 0.05), to: 130, a: 0.003, d: 0.08, g: 0.32 }); v.hiss({ buf: 'pink', f: 850, d: 0.03, g: 0.28 }); coin(v, hz(up(pick(c.r, c.tune.pent), 74)), 0.26, 0.03, 0.42);
  } },
  golden: { g: 0.4, prio: 5, gap: 0.35, max: 2, wet: 0.35, play(v, c) { [0, 2, 4, 1, 3].forEach((k, i) => v.bell(hz(up(c.tune.pent[k % c.tune.pent.length]!, 72 + i * 2)), VIBE, { at: i * 0.07, g: 0.26, d: 0.9 + i * 0.14, a: 0.005 })); v.hiss({ buf: 'paper', f: 1800, a: 0.08, hold: 0.1, d: 0.4, g: 0.14 }); v.tone({ f: hz(up(c.tune.root, 48)), a: 0.03, d: 0.7, g: 0.28 }); } },
  cannon: { g: 0.8, prio: 3, gap: 0.07, max: 3, wet: 0.16, play(v, c) { const w = c.p * wob(c.r, 0.05); v.tone({ f: 172 * w, to: 54 * w, glide: 0.13, a: 0.005, d: 0.38, g: 0.9 }); v.tone({ type: 'triangle', f: 330 * w, to: 120 * w, glide: 0.06, a: 0.003, d: 0.09, g: 0.3 }); puff(v, c, 0.6, 900, 180, 0.3, 0.004, 0.008); } },
  tube: { g: 1.35, prio: 3, gap: 0.08, max: 3, wet: 0.1, play(v, c) { const w = c.p * wob(c.r, 0.08); v.hiss({ buf: 'pink', f: 320 * w, to: 1150 * w, glide: 0.24, q: 3.2, a: 0.05, hold: 0.08, d: 0.2, g: 1.1 }); v.hiss({ buf: 'pink', type: 'lowpass', f: 500, a: 0.04, d: 0.22, g: 0.35 }); v.tone({ at: 0.27, f: 300 * w, to: 640 * w, glide: 0.035, a: 0.003, d: 0.07, g: 0.5 }); } },
  chapter: { g: 0.5, prio: 5, gap: 2, max: 1, wet: 0.3, play(v, c) { // two bars of ceremony: 2 - 5 - 1 in the key of the music
    const k = up(c.tune.key, 48), brass = (at: number, n: number, d: number, g: number): void => { const lp = v.filter('lowpass', 500, 0.6); lp.frequency.setValueAtTime(420, v.t + at); lp.frequency.linearRampToValueAtTime(1500, v.t + at + 0.09); lp.frequency.exponentialRampToValueAtTime(650, v.t + at + d + 0.2); lp.connect(v.out); for (const det of [-5, 5]) v.tone({ at, type: 'sawtooth', f: hz(n), detune: det, a: 0.05, hold: d, d: 0.4, g }, lp); };
    for (const [at, d, ns, low] of [[0, 0.3, [5, 12, 14], 2], [0.42, 0.3, [5, 11, 16], -5], [0.84, 1.1, [4, 11, 14], 0]] as const) { ns.forEach((n) => brass(at, k + n, d, 0.13)); v.tone({ at, f: hz(k - 12 + low + (low < 0 ? 12 : 0)), a: 0.012, hold: d * 0.7, d: 0.5, g: 0.42 }); puff(v, c, 0.22, 700, 200, 0.12, at, 0.005); }
    [9, 12, 11, 14, 16, 19].forEach((n, i) => v.bell(hz(k + 12 + n), VIBE, { at: [0, 0.21, 0.42, 0.63, 0.84, 1.05][i]!, g: 0.19, d: i > 3 ? 1.6 : 0.5, a: 0.005 }));
  } },
  achievement: { g: 0.42, prio: 5, gap: 0.5, max: 2, wet: 0.25, play(v, c) { const a = up(c.tune.key + 7, 74), b = up(c.tune.key + 4, a); v.tone({ f: 260, to: 170, d: 0.05, g: 0.25 }); coin(v, hz(a), 0.5, 0, 0.9); coin(v, hz(b), 0.5, 0.17, 1.5); v.tone({ at: 0.17, f: hz(b) * 1.003, a: 0.01, d: 1.3, g: 0.2 }); } },
  permit: { g: 0.55, prio: 5, gap: 0.3, max: 2, wet: 0.22, play(v, c) { thump(v, c, 0.9, 100); rubber(v, c, 0.6, 0.004); [0, 7, 12].forEach((n, i) => v.bell(hz(up(c.tune.key, 60) + n), VIBE, { at: 0.16 + i * 0.09, g: 0.26, d: 0.9, a: 0.005 })); } },
  eventStart: { g: 0.45, prio: 5, gap: 0.5, max: 1, wet: 0.35, play(v, c) { // public address: a click and three soft tones, middle one highest
    v.hiss({ buf: 'pink', f: 800, a: 0.01, hold: 0.5, d: 0.5, g: 0.05 }); v.hiss({ buf: 'pink', f: 1200, d: 0.03, g: 0.25 }); const k = up(c.tune.key, 64); [k + 0, k + 9, k + 4].forEach((n, i) => { v.bell(hz(n), VIBE, { at: 0.07 + i * 0.24, g: 0.42, d: 1, a: 0.008 }); v.tone({ at: 0.07 + i * 0.24, f: hz(n - 12), a: 0.01, d: 0.6, g: 0.14 }); });
  } },
  eventWin: { g: 0.46, prio: 5, gap: 0.4, max: 1, wet: 0.2, play(v, c) { const k = up(c.tune.key, 60); [0, 7, 12, 16].forEach((n, i) => { const at = [0, 0.11, 0.22, 0.4][i]!; v.bell(hz(k + n), VIBE, { at, g: 0.4, d: i === 3 ? 1.2 : 0.35 }); v.tone({ at, type: 'triangle', f: hz(k + n - 12), d: 0.2, g: 0.24, lp: 900 }); }); for (let i = 0; i < 7; i++) v.hiss({ at: 0.42 + i * 0.05 + c.r() * 0.03, buf: 'pink', f: range(c.r, 750, 1350), q: 1.4, d: 0.035, g: 0.3 }); } },
  eventLost: { g: 0.5, prio: 4, gap: 0.4, max: 1, wet: 0.15, play(v, c) { const k = up(c.tune.key, 60); [7, 4, 0].forEach((n, i) => { v.tone({ at: i * 0.17, type: 'triangle', f: hz(k + n), a: 0.012, hold: 0.04, d: 0.3, g: 0.34, lp: 850 }); }); puff(v, c, 0.3, 500, 250, 0.3, 0.34, 0.03); } },
  gong: { g: 0.6, prio: 5, gap: 0.6, max: 2, wet: 0.35, play(v, c) {
    const f = 98 * wob(c.r, 0.01); v.hiss({ buf: 'pink', type: 'lowpass', f: 500, a: 0.006, d: 0.14, g: 0.5 }); v.tone({ f: 70, to: 52, a: 0.004, d: 0.3, g: 0.45 });
    // [ratio, level, seconds to die, bloom]: the upper ones swell in after the strike, close pairs beat slowly
    for (const [k, g, d, a] of [[1, 0.5, 5.2, 0.012], [1.007, 0.3, 4.8, 0.02], [1.483, 0.3, 4.2, 0.02], [1.932, 0.22, 3.6, 0.05], [2.546, 0.2, 3.1, 0.09], [2.562, 0.14, 3, 0.12], [3.19, 0.12, 2.4, 0.16], [4.11, 0.08, 1.9, 0.2], [5.07, 0.05, 1.5, 0.22], [6.66, 0.025, 1.1, 0.25]] as const) v.tone({ f: f * k, a, d, g: g * 0.6 });
  } },
  confetti: { g: 0.75, prio: 4, gap: 0.12, max: 2, wet: 0.14, play(v, c) { v.tone({ f: 420, to: 130, glide: 0.05, d: 0.12, g: 0.7 }); puff(v, c, 0.7, 1500, 400, 0.12, 0, 0.003); rustle(v, c, 0.42, 1800, 1100, 0.75, 0.08); for (let i = 0; i < 5; i++) v.bell(hz(up(pick(c.r, c.tune.pent), 76)), VIBE, { at: 0.1 + i * 0.075 + c.r() * 0.05, g: 0.08, d: 0.4, a: 0.004 }); } },
  meow: { g: 0.42, prio: 3, gap: 0.8, max: 1, wet: 0.1, play(v, c) { // m - i - a - u: pitch arches, mouth opens and closes
    const w = c.p * range(c.r, 0.9, 1.15), len = range(c.r, 0.45, 0.68), t = v.t, f = v.formants([[430, 4.5, 1], [1500, 6, 0.42], [2700, 8, 0.07]]);
    const [a, b, d] = f.bands as [BiquadFilterNode, BiquadFilterNode, BiquadFilterNode];
    const path = (p: AudioParam, vs: readonly number[]): void => { p.setValueAtTime(vs[0]!, t); vs.slice(1).forEach((x, i) => p.linearRampToValueAtTime(x, t + (len * (i + 1)) / (vs.length - 1))); };
    path(a.frequency, [330, 480, 860, 900, 620, 420]); path(b.frequency, [1100, 1950, 1700, 1400, 1050, 820]); path(d.frequency, [2500, 2900, 2700, 2600, 2500, 2400]);
    for (const [type, g] of [['sawtooth', 0.5], ['triangle', 0.5]] as const) { const o = v.tone({ type, f: 430 * w, a: 0.07, hold: len * 0.5, d: len * 0.62, g }, f.in); path(o.frequency, [430 * w, 560 * w, 640 * w, 610 * w, 520 * w, 400 * w]); }
    v.hiss({ buf: 'pink', f: 1500, a: 0.08, d: len, g: 0.05 });
  } },
  // ---- machines at work, small and near only ----
  mPaper: { g: 0.45, prio: 1, gap: 0.09, max: 3, wet: 0.03, play(v, c) { rustle(v, c, 0.7, 1100, 1700, 0.12); wood(v, c, 200, 0.18, 0.05); } },
  mPrint: { g: 0.4, prio: 1, gap: 0.09, max: 3, wet: 0.03, play(v, c) { puff(v, c, 0.5, 600, 1200, 0.08, 0, 0.02); v.tone({ f: 165 * wob(c.r, 0.05), to: 120, d: 0.07, g: 0.4 }); rustle(v, c, 0.4, 900, 1500, 0.1, 0.05); } },
  mStamp: { g: 0.32, prio: 1, gap: 0.07, max: 4, wet: 0.05, play(v, c) { thump(v, c, 0.4, 135); rubber(v, c, 0.65, 0.003); } },
  mRefine: { g: 0.45, prio: 1, gap: 0.12, max: 3, wet: 0.05, play(v, c) { v.hiss({ buf: 'pink', f: 700, to: 1300, a: 0.05, d: 0.14, g: 0.4 }); coin(v, hz(up(c.tune.fifth, 72)), 0.14, 0.08, 0.3); } },
  // ---- grains of the busy-office texture ----
  till: { g: 0.42, prio: 1, gap: 0, max: 10, wet: 0.16, play(v, c) { coin(v, hz(up(pick(c.r, c.tune.pent), pick(c.r, [67, 72, 72, 77]))), 0.26, 0, range(c.r, 0.25, 0.55)); v.hiss({ buf: 'pink', f: 900, d: 0.02, g: 0.12 }); } },
  tick: { g: 0.6, prio: 1, gap: 0, max: 8, wet: 0.06, play(v, c) { v.hiss({ buf: 'paper', f: range(c.r, 800, 1700), a: 0.008, d: range(c.r, 0.05, 0.12), g: 0.7 }); v.tone({ f: range(c.r, 380, 560), d: 0.03, g: 0.1 }); } },
  pat: { g: 0.4, prio: 1, gap: 0, max: 8, wet: 0.06, play(v, c) { v.tone({ f: range(c.r, 170, 260), to: 120, a: 0.004, d: 0.09, g: 0.5 }); v.hiss({ buf: 'pink', type: 'lowpass', f: 900, a: 0.003, d: 0.045, g: 0.35 }); } },
  applause: { g: 1.7, prio: 5, gap: 1, max: 2, wet: 0.3, play(v, c) { // a dozen people, politely
    for (let i = 0; i < 34; i++) { const at = 0.05 + 2.6 * (i / 34) ** 0.9 + c.r() * 0.07, swell = Math.sin(Math.PI * Math.min(1, 0.12 + i / 38)); v.hiss({ at, buf: 'pink', f: range(c.r, 750, 1500), q: 1.3, a: 0.003, d: range(c.r, 0.035, 0.07), g: 0.75 * swell }); }
  } },
  chair: { g: 0.42, prio: 5, gap: 1, max: 1, wet: 0.12, play(v, c) { // sits down, then the famous squeak to the left
    puff(v, c, 0.8, 480, 200, 0.22, 0, 0.02); thump(v, c, 0.5, 92, 0.03); wood(v, c, 210, 0.25, 0.08);
    v.tone({ at: 0.55, type: 'triangle', f: 480, to: 690, glide: 0.16, a: 0.04, hold: 0.04, d: 0.16, g: 0.2, lp: 1500 }); v.tone({ at: 0.86, type: 'triangle', f: 640, to: 505, glide: 0.14, a: 0.03, d: 0.18, g: 0.14, lp: 1500 });
  } },
  finale: { g: 0.75, prio: 5, gap: 0.5, max: 1, wet: 0.45, play(v, c) { thump(v, c, 1, 84); rubber(v, { ...c, p: 0.8 }, 0.5, 0.004); const k = up(c.tune.key, 48); [0, 7, 16, 23, 26].forEach((n, i) => v.bell(hz(k + n), VIBE, { at: 0.05 + i * 0.055, g: 0.2, d: 2.6 - i * 0.2, a: 0.008 })); } },
  coo: { g: 0.26, prio: 1, gap: 1, max: 1, wet: 0.15, play(v, c) { const w = wob(c.r, 0.08); [0, 0.2, 0.52].forEach((at, i) => { v.tone({ at, f: [360, 430, 385][i]! * w, to: [410, 400, 350][i]! * w, a: 0.04, hold: 0.05, d: 0.2, g: 0.4 }); v.hiss({ at, buf: 'pink', f: 420, q: 3, a: 0.05, d: 0.18, g: 0.3 }); }); } },
};
