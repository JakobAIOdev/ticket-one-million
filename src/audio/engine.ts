import { StageClock, type Cue } from './stage';
import type { Settings, Sim } from '@/shared/types';
import { createAmbience, type Ambience } from './ambience';
import { createMixer, type Mixer } from './mixer';
import { createMusic, type Music } from './music';
import type { Mood } from './composer';
import { clamp, mulberry } from './rng';
import { SFX, type SoundId } from './sfx';
import { place, type Listener } from './space';
import { createStorm, type Storm } from './storm';
import { createKit, sweep, Voice, type Kit } from './synth';
import { connectWorld } from './world';

export interface PlayOpt { gain?: number; pitch?: number; delay?: number; /** Metres of full loudness. */ near?: number }
export interface Engine {
  /** Where the staged ending stands. */
  stage: StageClock;
  readonly kit: Kit; readonly mixer: Mixer; readonly music: Music; readonly ambience: Ambience; readonly storm: Storm; readonly listener: Listener;
  play(id: SoundId, at?: { x: number; y: number; z: number }, o?: PlayOpt): boolean;
  served(at?: { x: number; y: number; z: number }): void;
  recently(id: SoundId, seconds: number): boolean;
  cadence(): void;
  onTick: (() => void) | null;
  setSettings(s: Settings): void;
  update(l: Listener): void;
  /** Advances everything that plans ahead. Cheap; call at 10 Hz or faster. */
  pump(): void;
  dispose(): void;
}
export const MAX_VOICES = 30;
const TENDER = new Set(['need27B', 'stamp27B', 'handOver', 'ending']);
/** Counter 1, floating in front of the player during the ending. */
const BOOTH = { x: 0, y: 4.4, z: 6 };

/** The whole sound of the game on any audio context, live or offline. */
export function createEngine(ctx: BaseAudioContext, sim: Sim, settings: Settings, seed: number): Engine {
  const kit = createKit(ctx, seed), mixer = createMixer(ctx), music = createMusic(kit, mixer, seed), storm = createStorm(mulberry(seed + 5)), last = new Map<SoundId, number>();
  const listener: Listener = { x: 0, y: 1.7, z: 30, yaw: 0 }; let pumped = -1, ticked = -1, beat = 0.55, ending = false;
  mixer.set(settings);

  /** Makes room or refuses. Louder things and things that matter push out small ones. */
  const admit = (id: SoundId, prio: number, max: number, now: number): boolean => {
    let all = 0, same = 0, oldest: Voice | null = null, weakest: Voice | null = null;
    for (const v of kit.voices) { if (!v.prio || v.prio > 5 || v.end <= now) continue; all++; if (v.id === id) { same++; if (!oldest || v.t < oldest.t) oldest = v; } if (!weakest || v.prio < weakest.prio || (v.prio === weakest.prio && v.t < weakest.t)) weakest = v; }
    if (same >= max && oldest) { if (prio < 2) return false; oldest.cut(now); all--; }
    if (all >= MAX_VOICES) { if (!weakest || weakest.prio > prio || prio < 2) return false; weakest.cut(now); }
    return true;
  };
  const sound = (id: SoundId, t: number, gain: number, pan: number, pitch: number, dist: number): boolean => {
    const s = SFX[id], now = ctx.currentTime; if (!mixer.sfxOn || !admit(id, s.prio, s.max, now)) return false;
    const pn = ctx.createStereoPanner(); pn.pan.value = pan; pn.connect(mixer.sfx); let dest: AudioNode = pn; const extra: AudioNode[] = [pn];
    if (dist > 9) { const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.Q.value = 0.5; air.frequency.value = clamp(14_000 / (1 + (dist - 9) / 11), 900, 14_000); air.connect(pn); dest = air; extra.push(air); }
    if (s.wet) { const w = ctx.createGain(); w.gain.value = s.wet * (dist > 9 ? 1.5 : 1); pn.connect(w); w.connect(mixer.sfxWet); extra.push(w); }
    const v = new Voice(kit, t, dest); for (const n of extra) v.keep(n); v.id = id; v.prio = s.prio; v.out.gain.value = s.g * gain; s.play(v, { r: kit.rng, tune: music.tuning(t), p: pitch }); return true;
  };
  const cue = (c: Cue): void => {
    switch (c) {
      case 'take': e.play('grab', BOOTH, { near: 14 }); break;
      case 'slam': e.play('stampPerfect', BOOTH, { near: 14, pitch: 0.9 }); e.play('confetti', BOOTH, { near: 14, delay: 0.08, gain: 0.7 }); e.play('applause', undefined, { delay: 0.5 }); break;
      case 'cap': e.play('put', BOOTH, { near: 14 }); break;
      case 'capOn': e.play('put'); break;
      case 'suitcase': e.play('grab', BOOTH, { near: 14 }); break;
      case 'lift': e.play('jump', BOOTH, { near: 14, pitch: 0.8 }); e.play('applause', undefined, { gain: 0.8, delay: 0.6 }); break;
      case 'arrive': e.play('land', { x: 2.75, y: 0, z: 8 }, { near: 12, gain: 0.6 }); break;
      case 'chair': e.play('chair'); break;
      case 'ticket': e.play('till', BOOTH, { near: 14 }); e.play('grab', BOOTH, { near: 14, delay: 0.3, gain: 0.7 });
    }
  };
  const e: Engine = {
    stage: new StageClock(), kit, mixer, music, storm, listener, onTick: null, ambience: null as unknown as Ambience,
    play(id, at, o = {}) {
      const s = SFX[id], now = ctx.currentTime, delay = o.delay ?? 0; if (!s || now + delay - (last.get(id) ?? -9) < s.gap) return false;
      const p = at ? place(listener, at.x, at.y, at.z, o.near) : null, g = (o.gain ?? 1) * (p ? p.gain : 1); if (g < 0.012) return false;
      last.set(id, now + delay); return sound(id, now + 0.004 + delay, g, p ? p.pan : 0, o.pitch ?? 1, p ? p.dist : 0);
    },
    served(at) {
      const now = ctx.currentTime, p = at ? place(listener, at.x, at.y, at.z, 8) : null;
      // Counters far away stay audible as a faint hint of progress.
      const g = p ? Math.max(0.1, p.gain) : 0.85, pan = p ? p.pan : 0; if (storm.hit(now, g, pan) && now - (last.get('served') ?? -9) >= SFX.served.gap) { const d = kit.rng() * 0.035; last.set('served', now + d); sound('served', now + 0.004 + d, g, pan, 1, p ? p.dist : 0); }
    },
    recently: (id, seconds) => ctx.currentTime - (last.get(id) ?? -99) < seconds,
    cadence() { ending = true; },
    setSettings(s) { mixer.set(s); },
    update(l) { listener.x = l.x; listener.y = l.y; listener.z = l.z; listener.yaw = l.yaw; e.pump(); },
    pump() {
      const now = ctx.currentTime; if (now - pumped < 0.03 && pumped >= 0) return; const gone = pumped < 0 ? 0 : Math.min(0.25, now - pumped); pumped = now;
      const before = e.stage.scene, scene = e.stage.step(gone, sim.state.finale, cue); if (scene === 'over' && before !== 'over' && before !== 'off') e.cadence(); sweep(kit);
      if (now - ticked > 0.2) { ticked = now; e.onTick?.(); if (sim.state.finale !== 'done' && sim.state.finale !== 'ending') ending = false; }
      const mood: Mood = ending ? 'cadence' : TENDER.has(sim.state.finale) || scene === 'hand' || scene === 'farewell' ? 'tender' : 'normal';
      music.pump(sim.state.chapter, mood); e.ambience.pump(listener, sim.state);
      for (const g of storm.deal(now, now + 0.15, beat)) sound(g.id, Math.max(now, g.t), g.gain, g.pan, 1, 0);
    },
    dispose() { off(); for (const v of kit.voices) v.cut(ctx.currentTime); },
  };
  (e as { ambience: Ambience }).ambience = createAmbience(kit, mixer, (id, x, y, z, gain) => { e.play(id, { x, y, z }, { gain }); });
  music.onBar = (start, b, swing, bar) => { beat = b; if (bar.section !== 'tender' && bar.section !== 'cadence') e.ambience.bar(start, b, swing, bar.chords[0]?.root ?? bar.key, bar.key); };
  const off = connectWorld(sim, e); return e;
}
