import { createBand } from './band';
import { createComposer, swung, type Bar, type Mood, type Note } from './composer';
import type { Mixer } from './mixer';
import { range } from './rng';
import type { Tuning } from './sfx';
import type { Kit } from './synth';
import { QUALITIES } from './theory';

const AHEAD = 0.4;
export interface Music {
  pump(chapter: number, mood: Mood): void;
  tuning(at?: number): Tuning;
  /** Makes room for a fanfare. */
  duck(seconds: number): void;
  /** Called for every bar as it is planned: start time and seconds per beat. */
  onBar: ((start: number, beat: number, swing: number, bar: Bar) => void) | null;
  enabled: boolean;
}
/** Sound of the speaker per chapter: tin in the corner, open by chapter 4. */
const OPEN = [0, 0.05, 0.45, 0.75, 1, 1, 1];

export function createMusic(kit: Kit, mix: Mixer, seed: number): Music {
  const { ctx } = kit, band = createBand(kit, mix.music, mix.musicWet), composer = createComposer(seed);
  let barAt = -1, queue: { t: number; dur: number; n: Note }[] = [], opened = -1;
  let spans: { t: number; tune: Tuning }[] = [{ t: -1, tune: { key: 0, root: 0, third: 4, fifth: 7, pent: [0, 2, 4, 7, 9] } }];
  const m: Music = {
    onBar: null, enabled: true,
    pump(chapter, mood) {
      const now = ctx.currentTime;
      if (barAt < now - 0.02) barAt = now + 0.12; // first bar, or the clock ran on without us: start afresh, never catch up
      while (barAt < now + AHEAD) {
        const b = composer.next({ chapter, mood }), beat = 60 / b.bpm, k = b.section === 'tender' || b.section === 'cadence' ? 1 : OPEN[Math.min(6, Math.max(1, chapter))]!;
        if (k !== opened) { band.open(k, barAt, opened < 0 ? 0.01 : 1.2); opened = k; }
        for (const c of b.chords) { const q = QUALITIES[c.q], at = (n: number): number => (c.root + n) % 12; spans.push({ t: barAt + c.beat * beat, tune: { key: b.key, root: c.root, third: at(q.bass[1]!), fifth: at(q.bass[2]!), pent: q.pent.map(at) } }); }
        for (const n of b.notes) {
          const drum = n.inst === 'shaker' || n.inst === 'ride' || n.inst === 'brush', loose = drum ? 0.004 : n.inst === 'vibes' || n.inst === 'trumpet' ? 0.014 : 0.008;
          const s = swung(n.beat, b.swing), late = n.inst === 'vibes' || n.inst === 'trumpet' ? 0.012 : n.inst === 'bass' ? -0.004 : 0.003;
          queue.push({ t: barAt + s * beat + late + range(kit.rng, -loose, loose), dur: (swung(n.beat + n.dur, b.swing) - s) * beat, n });
        }
        m.onBar?.(barAt, beat, b.swing, b); barAt += beat * 4;
      }
      let k = 0;
      for (const e of queue) if (e.t >= now + AHEAD) queue[k++] = e; else if (m.enabled && mix.musicOn && e.t > now - 0.03) band.play(e.n.inst, Math.max(now, e.t), e.dur, e.n.midi, e.n.vel);
      queue.length = k; while (spans.length > 1 && spans[1]!.t < now - 0.5) spans.shift();
    },
    tuning(at = ctx.currentTime) { let t = spans[0]!.tune; for (const s of spans) if (s.t <= at + 0.03) t = s.tune; return t; },
    duck(seconds) { const g = mix.duck.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0.18, t, 0.12); g.setTargetAtTime(1, t + seconds, 0.7); },
  };
  return m;
}
