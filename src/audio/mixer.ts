import type { Settings } from '@/shared/types';
import { clamp } from './rng';
import { impulse } from './synth';

export interface Mixer {
  music: GainNode; sfx: GainNode; ambience: GainNode;
  /** Reverb inputs; each follows the volume of its bus. */
  musicWet: GainNode; sfxWet: GainNode; ambienceWet: GainNode;
  /** Extra gains on top of the settings, for ducking the music and fading everything. */
  duck: GainNode; fade: GainNode;
  set(s: Pick<Settings, 'master' | 'music' | 'sfx'>, now?: boolean): void;
  readonly musicOn: boolean; readonly sfxOn: boolean;
}
/** Slider to gain: ears judge loudness roughly by a power law. */
export const volume = (v: number): number => (Number.isFinite(v) ? clamp(v, 0, 1) ** 1.7 : 0);
/** Straight up to 0.62, then bends and never passes 0.93. The curve spans inputs from -2 to 2. */
export function softClip(): Float32Array<ArrayBuffer> {
  const c = new Float32Array(4097), k = 0.62, top = 0.93; for (let i = 0; i < c.length; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a <= k ? a : k + (top - k) * Math.tanh((a - k) / (top - k))); } return c;
}
export function createMixer(ctx: BaseAudioContext): Mixer {
  const g = (v = 1): GainNode => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const music = g(0), sfx = g(0), ambience = g(0), musicWet = g(0), sfxWet = g(0), ambienceWet = g(0), duck = g(), master = g(0), fade = g(), trim = g(), drive = g(2.4), half = g(0.5);
  const hall = ctx.createConvolver(), back = g(0.9), limit = ctx.createDynamicsCompressor(), clip = ctx.createWaveShaper(), dc = ctx.createBiquadFilter();
  hall.normalize = false; hall.buffer = impulse(ctx, 1.5, 38);
  limit.threshold.value = -9; limit.knee.value = 8; limit.ratio.value = 10; limit.attack.value = 0.004; limit.release.value = 0.2;
  trim.gain.value = 10 ** (-4.4 / 20); // takes back the make-up gain browsers add to the compressor
  clip.curve = softClip(); clip.oversample = '2x'; dc.type = 'highpass'; dc.frequency.value = 24; dc.Q.value = 0.6;
  music.connect(duck); duck.connect(master); sfx.connect(master); ambience.connect(master);
  musicWet.connect(hall); sfxWet.connect(hall); ambienceWet.connect(hall); hall.connect(back); back.connect(master);
  master.connect(fade); fade.connect(drive); drive.connect(dc); dc.connect(limit); limit.connect(trim); trim.connect(half); half.connect(clip); clip.connect(ctx.destination);
  let first = true; const m: Mixer & { musicOn: boolean; sfxOn: boolean } = {
    music, sfx, ambience, musicWet, sfxWet, ambienceWet, duck, fade, musicOn: true, sfxOn: true,
    set(s, now = first) {
      first = false; const a = volume(s.master), b = volume(s.music), c = volume(s.sfx), t = ctx.currentTime; m.musicOn = a * b > 0; m.sfxOn = a * c > 0;
      for (const [n, v] of [[master, a], [music, b], [musicWet, b], [sfx, c], [sfxWet, c], [ambience, c], [ambienceWet, c]] as const) if (now) n.gain.setValueAtTime(v, t); else n.gain.setTargetAtTime(v, t, 0.06);
    },
  };
  return m;
}
