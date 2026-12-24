import { mulberry, range, type Rng } from './rng';

/** Shared raw material, made once per context. Works on live and offline contexts alike. */
export interface Kit {
  ctx: BaseAudioContext; rng: Rng;
  white: AudioBuffer; pink: AudioBuffer; paper: AudioBuffer;
  strings: Map<number, AudioBuffer>;
  /** Everything sounding right now, for limits and clean-up. */
  voices: Voice[];
}
function buffer(ctx: BaseAudioContext, seconds: number, fill: (d: Float32Array, sr: number) => void, ch = 1): AudioBuffer {
  const b = ctx.createBuffer(ch, Math.floor(seconds * ctx.sampleRate), ctx.sampleRate); for (let c = 0; c < ch; c++) fill(b.getChannelData(c), ctx.sampleRate); return b;
}
/** Makes the end run into the start, so a loop has no seam. */
function seamless(d: Float32Array, n: number): void { const L = d.length; for (let i = 0; i < n; i++) { const k = i / n; d[L - n + i] = d[L - n + i]! * Math.sqrt(1 - k) + d[i]! * Math.sqrt(k); } d.copyWithin(0, n); }
function normalise(d: Float32Array, peak: number): void { let m = 0, dc = 0; for (const v of d) dc += v; dc /= d.length; for (let i = 0; i < d.length; i++) { d[i]! -= dc; m = Math.max(m, Math.abs(d[i]!)); } for (let i = 0; i < d.length; i++) d[i]! *= peak / m; }

export function createKit(ctx: BaseAudioContext, seed: number): Kit {
  const r = mulberry(seed);
  const white = buffer(ctx, 2, (d) => { for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; });
  const pink = buffer(ctx, 5, (d) => {
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < d.length; i++) { const w = r() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; d[i] = a + b + c + w * 0.1848; }
    seamless(d, 4000); normalise(d, 0.9);
  });
  // Crackle of a handled sheet: many tiny bursts of unequal size over a faint hiss.
  const paper = buffer(ctx, 2, (d, sr) => {
    let e = 0, lp = 0, slow = 0.5, to = 0.5;
    for (let i = 0; i < d.length; i++) {
      if (r() < 190 / sr) e += r() ** 3; if (i % 900 === 0) to = r(); slow += (to - slow) * 0.0009; e *= Math.exp(-1 / (sr * 0.0035));
      lp += ((r() * 2 - 1) * (0.07 + e) * (0.35 + slow) - lp) * 0.27; d[i] = lp;
    }
    normalise(d, 0.9);
  });
  return { ctx, rng: r, white, pink, paper, strings: new Map(), voices: [] };
}

/** Plucked string (Karplus-Strong), soft finger on nylon. One buffer per pitch, kept. */
export function string(kit: Kit, midi: number): AudioBuffer {
  let b = kit.strings.get(midi); if (b) return b;
  const f = 440 * 2 ** ((midi - 69) / 12);
  b = buffer(kit.ctx, 1.7, (d, sr) => {
    const r = mulberry(midi * 977), per = sr / f - 0.5, n = Math.floor(per), frac = per - n, line = new Float32Array(n + 1); let p = 0, q = 0;
    for (let i = 0; i <= n; i++) { p += ((r() * 2 - 1) - p) * 0.28; q += (p - q) * 0.4; line[i] = q; } // dull noise = fingertip, not plectrum
    let mean = 0; for (const v of line) mean += v; mean /= line.length; for (let i = 0; i <= n; i++) line[i]! -= mean;
    const loss = 0.001 ** (1 / (f * 2.4)); let at = 0, prev = 0;
    for (let i = 0; i < d.length; i++) {
      const x = line[at]!, y = line[(at + 1) % (n + 1)]!, s = x + (y - x) * (1 - frac); d[i] = s;
      line[at] = (s * 0.5 + prev * 0.5) * loss; prev = s; at = (at + 1) % (n + 1);
    }
    normalise(d, 0.8); const L = d.length; for (let i = 0; i < 60; i++) d[i]! *= i / 60; for (let i = 0; i < 6000; i++) d[L - 1 - i]! *= i / 6000;
  });
  kit.strings.set(midi, b); return b;
}

/** Room impulse: short, warm, two uncorrelated channels. */
export function impulse(ctx: BaseAudioContext, seconds: number, seed: number): AudioBuffer {
  const r = mulberry(seed);
  return buffer(ctx, seconds, (d, sr) => {
    let lp = 0; const pre = Math.floor(sr * 0.012); let e = 0;
    for (let i = pre; i < d.length; i++) { const t = (i - pre) / sr, k = 0.55 * Math.exp(-t * 3) + 0.06; lp += ((r() * 2 - 1) - lp) * k; d[i] = lp * Math.exp((-t * 6.9) / seconds) * Math.min(1, t / 0.004); }
    normalise(d, 1); for (const v of d) e += v * v; const g = 1 / Math.sqrt(e); for (let i = 0; i < d.length; i++) d[i]! *= g;
  }, 2);
}

export interface Env { at?: number; a?: number; hold?: number; d: number; g: number }
export interface Tone extends Env { type?: OscillatorType; f: number; /** Glide target and time. */ to?: number; glide?: number; detune?: number; lp?: number }
export interface Hiss extends Env { buf?: 'white' | 'pink' | 'paper'; type?: BiquadFilterType; f: number; to?: number; glide?: number; q?: number; rate?: number }

/** One sounding event: a handful of layers behind one gain. Swept away as a whole when it has died down. */
export class Voice {
  readonly out: GainNode; end: number; prio = 0; id = ''; born: number;
  private nodes: AudioNode[] = []; private src: AudioScheduledSourceNode[] = [];
  constructor(readonly kit: Kit, readonly t: number, dest: AudioNode) { this.out = this.gain(1); this.out.connect(dest); this.end = this.born = t; kit.voices.push(this); }
  keep<T extends AudioNode>(n: T): T { this.nodes.push(n); return n; }
  gain(v: number): GainNode { const g = this.kit.ctx.createGain(); g.gain.value = v; return this.keep(g); }
  filter(type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode { const b = this.kit.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return this.keep(b); }
  run(s: AudioScheduledSourceNode, from: number, to: number, offset?: number): void {
    if (offset !== undefined) (s as AudioBufferSourceNode).start(from, offset); else s.start(from); s.stop(to); this.keep(s); this.src.push(s); if (to > this.end) this.end = to;
  }
  /** Soft attack, optional hold, exponential fall by 60 dB in `d`, and a true zero at the end. Returns the end time. */
  env(p: AudioParam, o: Env): number {
    const t = this.t + (o.at ?? 0), a = Math.max(0.0015, o.a ?? 0.002), h = t + a + (o.hold ?? 0), g = Math.max(1e-5, o.g);
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); if (o.hold) p.setValueAtTime(g, h);
    p.exponentialRampToValueAtTime(g * 0.001, h + o.d); p.linearRampToValueAtTime(0, h + o.d + 0.006); return h + o.d + 0.008;
  }
  tone(o: Tone, dest: AudioNode = this.out): OscillatorNode {
    const s = this.kit.ctx.createOscillator(), g = this.gain(0), t = this.t + (o.at ?? 0); s.type = o.type ?? 'sine';
    s.frequency.setValueAtTime(o.f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? o.d)); if (o.detune) s.detune.value = o.detune;
    let n: AudioNode = s; if (o.lp) { const f = this.filter('lowpass', o.lp); s.connect(f); n = f; }
    n.connect(g); g.connect(dest); this.run(s, t, this.env(g.gain, o)); return s;
  }
  hiss(o: Hiss, dest: AudioNode = this.out): void {
    const s = this.kit.ctx.createBufferSource(), g = this.gain(0), f = this.filter(o.type ?? 'bandpass', o.f, o.q ?? 0.8), t = this.t + (o.at ?? 0), b = this.kit[o.buf ?? 'white'];
    s.buffer = b; s.loop = true; s.playbackRate.value = o.rate ?? 1;
    f.frequency.setValueAtTime(o.f, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? o.d));
    s.connect(f); f.connect(g); g.connect(dest); this.run(s, t, this.env(g.gain, o), this.kit.rng() * (b.duration - 0.1));
  }
  /** Struck metal or wood: sines at fixed ratios, high ones die first. */
  bell(f: number, partials: readonly (readonly [ratio: number, gain: number, decay: number])[], o: { at?: number; g: number; d: number; a?: number }): void {
    for (const [k, g, d] of partials) this.tone({ f: f * k, at: o.at, a: o.a ?? 0.002, g: o.g * g, d: o.d * d });
  }
  /** Speech-like colour: a source through parallel formants. */
  formants(f: readonly (readonly [freq: number, q: number, gain: number])[]): { in: GainNode; bands: BiquadFilterNode[] } {
    const input = this.gain(1); const bands = f.map(([fr, q, g]) => { const b = this.filter('bandpass', fr, q), k = this.gain(g); input.connect(b); b.connect(k); k.connect(this.out); return b; }); return { in: input, bands };
  }
  /** Quick fade, for stealing. */
  cut(now: number): void {
    const g = this.out.gain; g.setTargetAtTime(0, now, 0.012); for (const s of this.src) { try { s.stop(now + 0.09); } catch { /* already over */ } } this.end = Math.min(this.end, now + 0.1);
  }
  free(): void { for (const n of this.nodes) n.disconnect(); this.nodes = []; this.src = []; }
}
export function sweep(kit: Kit): void {
  const now = kit.ctx.currentTime, v = kit.voices; let k = 0;
  for (const x of v) if (x.end + 0.05 < now) x.free(); else v[k++] = x; v.length = k;
}
export const wob = (r: Rng, amount: number): number => 1 + range(r, -amount, amount);
