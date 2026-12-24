import { clamp, range, type Rng } from './rng';
import type { SoundId } from './sfx';

export interface Grain { t: number; id: SoundId; gain: number; pan: number }
/**
 * Turns "served" events into sound. A few per second are heard one by one; beyond that the events only
 * feed a density, and small grains (tills, soft stamps, paper) are dealt out over a loose sixteenth grid.
 * The number of grains per second levels off, so 500 forms a second are busier than 20, not 25 times louder.
 */
export interface Storm {
  /** Returns true when this event should be heard on its own. */
  hit(now: number, gain: number, pan: number): boolean;
  /** All grains that start before `until`. */
  deal(now: number, until: number, beat: number): Grain[];
  readonly rate: number;
}
export const SINGLE = 5;
export function createStorm(r: Rng): Storm {
  let rate = 0, last = -1, gain = 0, pan = 0, spread = 0.2, next = 0, slot = 0, swell = 0;
  const settle = (now: number): void => { if (last < 0) last = now; const dt = Math.max(0, now - last); if (dt > 0) { rate *= Math.exp(-dt / 0.7); last = now; } };
  return {
    get rate() { return rate; },
    hit(now, g, p) {
      settle(now); rate += 1 / 0.7; // impulses through a leaky integrator settle at events per second
      const k = Math.min(1, 1.5 / Math.max(1, rate * 0.7)); gain += (g - gain) * k; pan += (p - pan) * k; spread += (Math.abs(p - pan) - spread) * k;
      return rate < SINGLE + 1.5;
    },
    deal(now, until, beat) {
      settle(now); const out: Grain[] = []; if (rate < SINGLE || gain < 0.01) { next = now; return out; }
      if (next < now) next = now; const step = beat / 4, dense = clamp(Math.log2(rate / SINGLE) / 6.6, 0, 1); // 0 at 5/s, 1 at 500/s
      for (; next < until; next += step, slot++) {
        if (slot % 16 === 0) swell = r(); // every bar breathes differently
        const accent = slot % 4 === 0 ? 1 : slot % 2 === 0 ? 0.8 : 0.62, wave = 0.8 + 0.2 * Math.sin((slot / 16 + swell) * Math.PI * 2);
        const level = gain * (2 + dense * 1.3) * wave;
        for (const [id, p, g] of [['till', 0.3 + dense * 0.3, 0.8], ['pat', 0.26 + dense * 0.3, 0.75], ['tick', 0.2 + dense * 0.45, 0.6], ['till', dense * 0.22, 0.45]] as const)
          if (r() < p * accent) out.push({ t: next + r() * step * 0.45, id, gain: level * g * accent * range(r, 0.55, 1.1), pan: clamp(pan * 0.65 + range(r, -1, 1) * (0.25 + spread + dense * 0.2), -0.9, 0.9) });
      }
      return out;
    },
  };
}
