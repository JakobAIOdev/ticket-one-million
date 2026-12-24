import { MACHINES } from '@/content/machines';
import { centerOf } from '@/shared/grid';
import { clearedFraction, FEEDER, SECTIONS } from '@/shared/queuePath';
import { TOTAL_PEOPLE, type GameState, type MachineCategory } from '@/shared/types';
import type { Mixer } from './mixer';
import { clamp, hz, pick, range } from './rng';
import type { SoundId } from './sfx';
import { place, type Listener } from './space';
import { Voice, type Kit } from './synth';

/** The queue as points every few metres, to know how close the murmur is. */
const POINTS: { x: number; y: number; z: number; s: number; k: number }[] = [];
SECTIONS.forEach((sec, s) => {
  let run = 0, next = 0; const every = Math.max(9, sec.length / 160);
  for (let i = 1; i < sec.points.length; i++) { const a = sec.points[i - 1]!, b = sec.points[i]!, l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); for (; next <= run + l; next += every) { const f = l ? (next - run) / l : 0; POINTS.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, s, k: next / sec.length }); } run += l; }
});
export interface Crowd { near: number; pan: number }
/** How present the queue is at this spot, 0..1, and from which side. */
export function crowdAt(l: Listener, remaining: number): Crowd {
  if (remaining <= 0) return { near: 0, pan: 0 };
  let sum = 0, pan = 0; const add = (x: number, y: number, z: number, w: number): void => { const p = place(l, x, y, z, 5), g = p.gain * w; sum += g; pan += p.pan * g; };
  const done = SECTIONS.map((s) => clearedFraction(s, remaining));
  for (const p of POINTS) if (p.k >= done[p.s]! && done[p.s]! < 1) add(p.x, p.y + 1.6, p.z, 1);
  for (const f of FEEDER) add(f.x, 1.6, f.z, 0.8 * clamp(remaining / 2000, 0.25, 1));
  return { near: 1 - Math.exp(-sum / 5), pan: sum ? pan / sum : 0 };
}
const CATS = ['paper', 'print', 'stamp', 'refine', 'transport', 'counter', 'flow', 'power', 'staff', 'fun'] as const satisfies readonly MachineCategory[];
export interface Works { near: Record<MachineCategory, number>; pan: number; music: number; cats: { x: number; z: number }[]; lofts: { x: number; z: number }[] }
/** Running machines around the listener, weighted by distance. */
export function worksAt(l: Listener, st: Readonly<GameState>, out: Works): Works {
  for (const c of CATS) out.near[c] = 0; out.cats.length = out.lofts.length = 0; let sum = 0, pan = 0;
  for (const m of st.machines.values()) {
    const d = MACHINES[m.def], c = centerOf(d, m.x, m.y, m.dir);
    if (m.def === 'officeCat') out.cats.push(c); else if (m.def === 'pigeonLoft') out.lofts.push(c);
    const p = place(l, c.x, 1, c.z, 5); if (p.gain < 0.01) continue; const g = p.gain * Math.sqrt(d.w * d.h) * (m.status === 'ok' ? 1 : m.status === 'idle' || d.category === 'transport' ? 0.35 : 0.1); out.near[d.category] += g; sum += g; pan += p.pan * g;
  }
  out.pan = sum ? pan / sum : 0; return out;
}
const VOWELS = [[640, 1080], [430, 1750], [480, 880], [340, 780], [560, 1450]] as const;

export interface Ambience { pump(l: Listener, st: Readonly<GameState>): void; bar(start: number, beat: number, swing: number, root: number, key: number): void; enabled: boolean; readonly works: Works; readonly crowd: Crowd }
export function createAmbience(kit: Kit, mix: Mixer, play: (id: SoundId, x: number, y: number, z: number, gain: number) => void): Ambience {
  const { ctx, rng: r } = kit, bus = ctx.createGain(); bus.connect(mix.ambience); bus.gain.value = 1;
  const wet = ctx.createGain(); wet.gain.value = 0.18; bus.connect(wet); wet.connect(mix.ambienceWet);
  /** A looping noise bed: source, filters, level, side. The slow wobble keeps it alive. */
  const bed = (rate: number, wobble: readonly [number, number][], ...f: (readonly [BiquadFilterType, number, number])[]) => {
    const s = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner(), am = ctx.createGain(); s.buffer = kit.pink; s.loop = true; s.playbackRate.value = rate; g.gain.value = 0; let n: AudioNode = s; const fs = f.map(([type, fr, q]) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = fr; b.Q.value = q; n.connect(b); n = b; return b; });
    n.connect(am); for (const [w, d] of wobble) { const o = ctx.createOscillator(), k = ctx.createGain(); o.frequency.value = w; k.gain.value = d; o.connect(k); k.connect(am.gain); o.start(); }
    am.connect(g); g.connect(pan); pan.connect(bus); s.start(0, r() * 4); return { g: g.gain, pan: pan.pan, f: fs };
  };
  const hum = bed(0.6, [[0.13, 0.12]], ['lowpass', 170, 0.8]), belts = bed(1, [[7.3, 0.22], [0.21, 0.12]], ['bandpass', 620, 0.9], ['lowpass', 1500, 0.5]);
  const low = bed(0.9, [[0.31, 0.22], [0.83, 0.16]], ['bandpass', 480, 1.6]), mid = bed(1.13, [[0.43, 0.26], [1.7, 0.18]], ['bandpass', 1120, 2]), wind = bed(0.7, [[0.09, 0.3], [0.23, 0.22]], ['lowpass', 420, 0.9], ['highpass', 110, 0.5]);
  const drone = [0, 7].map((k) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz(36 + k); g.gain.value = 0; o.connect(g); g.connect(bus); o.start(); return { o, g: g.gain, k }; });
  const works: Works = { near: Object.fromEntries(CATS.map((c) => [c, 0])) as Record<MachineCategory, number>, pan: 0, music: 0, cats: [], lofts: [] };
  let crowd: Crowd = { near: 0, pan: 0 }, look = -1, babble = 0, bird = 3, meow = 12, coo = 6, press = 0, birds = 0, volumeOfCrowd = 0; let hits: { t: number; k: number }[] = [];
  const to = (p: AudioParam, v: number, tau = 0.6): void => { p.setTargetAtTime(v, ctx.currentTime, tau); };

  /** Someone in the queue says something nobody can make out. */
  const talk = (t: number): void => {
    const pan = ctx.createStereoPanner(); pan.pan.value = clamp(crowd.pan + range(r, -0.6, 0.6), -0.9, 0.9); pan.connect(bus);
    const v = new Voice(kit, t, pan); v.keep(pan); v.id = 'babble'; const base = range(r, 95, 215), wide = base > 150 ? 1.13 : 1, roof = v.filter('lowpass', 1500), o = ctx.createOscillator(), g = v.gain(0), a = v.filter('bandpass', 500, 4), b = v.filter('bandpass', 1100, 6), ag = v.gain(1), bg = v.gain(0.35);
    o.type = 'sawtooth'; o.connect(g); g.connect(a); g.connect(b); a.connect(ag); b.connect(bg); ag.connect(roof); bg.connect(roof); roof.connect(v.out); v.out.gain.value = volumeOfCrowd * range(r, 0.08, 0.18);
    let at = t; const n = 2 + Math.floor(r() * 5); g.gain.setValueAtTime(0, t); o.frequency.setValueAtTime(base, t);
    for (let i = 0; i < n; i++) { const d = range(r, 0.09, 0.2), [f1, f2] = pick(r, VOWELS); a.frequency.setTargetAtTime(f1 * wide, at, 0.025); b.frequency.setTargetAtTime(f2 * wide, at, 0.025); g.gain.linearRampToValueAtTime(range(r, 0.5, 1), at + 0.03); g.gain.linearRampToValueAtTime(range(r, 0.06, 0.2), at + d); o.frequency.linearRampToValueAtTime(base * range(r, 0.9, 1.18) * (1 - i * 0.025), at + d); at += d + 0.01; }
    g.gain.linearRampToValueAtTime(0, at + 0.05); v.run(o, t, at + 0.07);
  };
  const chirp = (t: number): void => {
    const pan = ctx.createStereoPanner(); pan.pan.value = range(r, -0.85, 0.85); pan.connect(bus); const v = new Voice(kit, t, pan); v.keep(pan); v.id = 'bird'; v.out.gain.value = birds * range(r, 0.012, 0.03);
    const f = range(r, 1750, 2700), n = 2 + Math.floor(r() * 4), up = r() < 0.5; let at = 0; for (let i = 0; i < n; i++) { const d = range(r, 0.05, 0.11); v.tone({ at, f: f * (up ? 0.9 : 1.15) * range(r, 0.96, 1.04), to: f * (up ? 1.2 : 0.92), a: 0.018, d, glide: d, g: 1 }); at += d + range(r, 0.03, 0.09); }
  };
  const a: Ambience = {
    enabled: true, works, get crowd() { return crowd; },
    bar(start, beat, swing, root, key) {
      if (!a.enabled || press < 0.02) { hits.length = 0; return; }
      for (let i = 0; i < 4; i++) { hits.push({ t: start + i * beat, k: i % 2 ? 0.75 : 1 }); if (press > 0.35) hits.push({ t: start + (i + swing) * beat, k: 0.45 }); }
      for (const d of drone) d.o.frequency.setTargetAtTime(hz(24 + ((key + d.k) % 12) + (((key + d.k) % 12) < 5 ? 12 : 0)), start, 0.4); void root;
    },
    pump(l, st) {
      const now = ctx.currentTime; if (!a.enabled) { if (look >= 0) { for (const p of [hum, belts, low, mid, wind]) to(p.g, 0, 0.2); for (const d of drone) to(d.g, 0, 0.2); look = -1; } return; }
      if (now >= look) {
        look = now + 0.35; worksAt(l, st, works); crowd = crowdAt(l, st.remaining); const n = works.near;
        const sat = (x: number, half: number): number => x / (x + half), busy = sat(n.paper + n.print + n.stamp + n.refine + n.counter * 0.5, 9), power = st.rates.powerDemand > 0 ? clamp(st.rates.powerSupply / st.rates.powerDemand, 0.25, 1) : 1;
        const all = Math.log10(1 + st.rates.powerDemand) / 4;
        to(hum.g, (busy * 0.5 + sat(n.power, 5) * 0.4) * (0.35 + all) * 0.5); to(hum.pan, works.pan * 0.5); to(hum.f[0]!.frequency, 110 + 90 * power, 1.2);
        for (const d of drone) to(d.g, busy * all * power * (d.k ? 0.018 : 0.035), 1); to(belts.g, sat(n.transport, 14) * 0.16); to(belts.pan, works.pan * 0.6); press = sat(n.print + n.stamp, 8) * power;
        // Fewer people, thinner murmur; the last few thousand are nearly silent.
        volumeOfCrowd = crowd.near * clamp(0.22 + 0.78 * Math.sqrt(st.remaining / TOTAL_PEOPLE), 0, 1) * clamp(st.remaining / 3000, 0, 1) ** 0.5;
        to(low.g, volumeOfCrowd * 0.21); to(mid.g, volumeOfCrowd * 0.12); to(low.pan, crowd.pan * 0.5); to(mid.pan, crowd.pan * 0.8);
        const height = clamp(l.y / 60, 0, 1), windy = st.event?.id === 'windyDay' && !st.event.done ? 0.35 : 0, open = 1 - busy * 0.6;
        to(wind.g, 0.045 + open * 0.045 + height * 0.26 + windy + (st.chapter >= 6 ? 0.03 : 0), 1.2); to(wind.f[0]!.frequency, 380 + height * 420 + windy * 500, 1.5);
        const park = clamp(1 - Math.hypot(l.x + 44, l.z + 2) / 60, 0, 1); birds = clamp(open * (0.45 + park * 0.55) * (st.chapter >= 6 ? 0.45 : 1) * (1 - windy * 1.5), 0, 1);
        if (now > meow) { meow = now + range(r, 25, 70); const c = works.cats.length ? pick(r, works.cats) : null; if (c && Math.hypot(c.x - l.x, c.z - l.z) < 16) play('meow', c.x, 0.5, c.z, 0.6); }
        if (now > coo) { coo = now + range(r, 8, 22); const c = works.lofts.length ? pick(r, works.lofts) : null; if (c && Math.hypot(c.x - l.x, c.z - l.z) < 22) play('coo', c.x, 2, c.z, 0.7); }
      }
      if (!mix.sfxOn) { hits.length = 0; babble = bird = now + 0.5; return; }
      if (now >= babble) { if (volumeOfCrowd > 0.04) talk(now + 0.03 + r() * 0.1); babble = now + range(r, 0.25, 0.9) / (0.25 + volumeOfCrowd); }
      if (now >= bird) { if (birds > 0.1) chirp(now + 0.05); bird = now + range(r, 1.2, 7) / (0.25 + birds); }
      let k = 0;
      for (const h of hits) if (h.t > now + 0.35) hits[k++] = h; else if (h.t > now) {
        const pan = ctx.createStereoPanner(); pan.pan.value = clamp(works.pan * 0.6 + range(r, -0.25, 0.25), -0.9, 0.9); pan.connect(bus); const v = new Voice(kit, h.t, pan); v.keep(pan); v.id = 'press'; v.out.gain.value = press * h.k * 0.2;
        v.tone({ f: 104, to: 62, a: 0.006, d: 0.13, g: 0.8 }); v.hiss({ buf: 'pink', f: 620, a: 0.006, d: 0.06, g: 0.5 }); if (h.k > 0.9) v.hiss({ at: 0.06, buf: 'pink', f: 1100, to: 700, a: 0.03, d: 0.16, g: 0.2 });
      }
      hits.length = k;
    },
  };
  return a;
}
