import type { Inst } from './composer';
import { hz } from './rng';
import { string, Voice, type Kit } from './synth';

/** The instruments. Static channel strips, one short-lived voice per note. */
export interface Band {
  play(inst: Inst, t: number, dur: number, midi: number, vel: number): void;
  /** 0 = tin speaker in a lift, 1 = open sound. Glides, starting at time t. */
  open(k: number, t: number, glide: number): void;
}
const STRIP: Record<Inst, { g: number; pan: number; wet: number }> = {
  ep: { g: 0.28, pan: -0.12, wet: 0.1 }, nylon: { g: 0.42, pan: 0.32, wet: 0.12 }, bass: { g: 0.27, pan: 0, wet: 0.015 },
  vibes: { g: 0.46, pan: -0.28, wet: 0.24 }, trumpet: { g: 0.22, pan: 0.2, wet: 0.26 }, pad: { g: 0.1, pan: 0, wet: 0.3 },
  kick: { g: 0.3, pan: 0, wet: 0 }, rim: { g: 0.27, pan: 0.22, wet: 0.14 }, shaker: { g: 0.3, pan: 0.4, wet: 0.05 }, brush: { g: 0.4, pan: -0.2, wet: 0.08 }, ride: { g: 0.22, pan: 0.42, wet: 0.08 },
};
export function createBand(kit: Kit, dest: AudioNode, wet: AudioNode): Band {
  const { ctx } = kit, sum = ctx.createGain(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), horn = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.Q.value = 0.6; lp.type = 'lowpass'; lp.Q.value = 0.6; horn.type = 'peaking'; horn.frequency.value = 950; horn.Q.value = 0.9;
  sum.connect(hp); hp.connect(horn); horn.connect(lp); lp.connect(dest);
  const tremolo = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 4.6; depth.gain.value = 0.16; tremolo.gain.value = 0.84; lfo.connect(depth); depth.connect(tremolo.gain); lfo.start();
  const strips = {} as Record<Inst, GainNode>;
  for (const k of Object.keys(STRIP) as Inst[]) {
    const s = STRIP[k], g = ctx.createGain(), p = ctx.createStereoPanner(), w = ctx.createGain(); g.gain.value = s.g; p.pan.value = s.pan; w.gain.value = s.wet;
    if (k === 'vibes') { g.connect(tremolo); tremolo.connect(p); } else g.connect(p); p.connect(sum); p.connect(w); w.connect(wet); strips[k] = g;
  }
  const set = (p: AudioParam, v: number, t: number, glide: number): void => { p.setTargetAtTime(v, t, Math.max(0.01, glide / 3)); };
  return {
    open(k, t, glide) { set(hp.frequency, 330 * (1 - k) ** 2 + 28, t, glide); set(lp.frequency, 2600 * 5.5 ** k, t, glide); set(horn.gain, 7 * (1 - k), t, glide); },
    play(inst, t, dur, midi, vel) {
      const v = new Voice(kit, t, strips[inst]), f = hz(midi), soft = vel * vel * 0.5 + vel * 0.5; v.prio = 9; v.id = 'music';
      switch (inst) {
        case 'ep': { // sine modulated by itself, bright only while struck, plus a short tine
          const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = v.gain(0), g = v.gain(0), body = Math.min(dur, 6.5), ring = dur > 4 ? 0.5 : 0.075;
          c.frequency.value = f; m.frequency.value = f; m.detune.value = 2; const idx = f * (0.5 + vel * 0.9);
          mg.gain.setValueAtTime(idx, t); mg.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.7); m.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(v.out);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(soft, t + 0.006); g.gain.setTargetAtTime(soft * 0.06, t + 0.006, 1.25); g.gain.setTargetAtTime(0, t + body, ring);
          v.run(m, t, t + body + ring * 8); v.run(c, t, t + body + ring * 8); v.tone({ f: f * 6, a: 0.002, d: 0.09, g: soft * 0.045 }); break;
        }
        case 'nylon': { const s = ctx.createBufferSource(), g = v.gain(0), lpf = v.filter('lowpass', 900 + vel * 1700, 0.5); s.buffer = string(kit, midi); s.connect(lpf); lpf.connect(g); g.connect(v.out); const e = Math.min(1.5, dur + 0.1); g.gain.setValueAtTime(soft, t); g.gain.setTargetAtTime(0, t + e, 0.05); v.run(s, t, t + Math.min(1.69, e + 0.35)); break; }
        case 'bass': { // round upright: fundamental, a woody second partial, a fingertip
          const g = v.gain(0); g.connect(v.out); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(soft, t + 0.009); g.gain.setTargetAtTime(soft * 0.35, t + 0.009, 0.32); const ring = dur > 3 ? 0.35 : 0.045; g.gain.setTargetAtTime(0, t + dur, ring);
          const e = t + dur + ring * 8; for (const [type, k, a] of [['sine', 1, 0.85], ['triangle', 1, 0.35], ['sine', 2.003, 0.22]] as const) { const o = ctx.createOscillator(), og = v.gain(a); o.type = type; o.frequency.setValueAtTime(f * k * 1.012, t); o.frequency.exponentialRampToValueAtTime(f * k, t + 0.05); o.connect(og); og.connect(g); if (k > 2) og.gain.setTargetAtTime(0.05, t, 0.18); v.run(o, t, e); }
          v.hiss({ buf: 'pink', f: 620, d: 0.03, a: 0.003, g: soft * 0.3 }); break;
        }
        case 'vibes': { const d = Math.min(2.8, dur * 0.55 + 1); v.tone({ f, a: 0.003, d, g: soft }); v.tone({ f: f * 4, a: 0.002, d: d * 0.28, g: soft * 0.12 }); v.tone({ f: f * 9.9, d: 0.05, g: soft * 0.02 }); break; }
        case 'trumpet': { // stem out, very soft
          const o = ctx.createOscillator(), vib = ctx.createOscillator(), vg = v.gain(0), g = v.gain(0), cup = v.filter('bandpass', 1150, 0.8), roof = v.filter('lowpass', 1500 + vel * 900, 0.5), body = v.gain(0.3);
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.975, t); o.frequency.linearRampToValueAtTime(f, t + 0.06); vib.frequency.value = 5.1; vg.gain.setValueAtTime(0, t); if (dur > 0.5) { vg.gain.setValueAtTime(0, t + 0.28); vg.gain.linearRampToValueAtTime(f * 0.007, t + 0.7); } vib.connect(vg); vg.connect(o.frequency);
          o.connect(cup); o.connect(body); cup.connect(roof); body.connect(roof); roof.connect(g); g.connect(v.out); const e = Math.max(0.12, dur - 0.04);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(soft, t + 0.045); g.gain.setTargetAtTime(soft * 0.72, t + 0.045, 0.2); g.gain.setTargetAtTime(0, t + e, 0.05); v.run(o, t, t + e + 0.4); v.run(vib, t, t + e + 0.4);
          v.hiss({ buf: 'pink', f: 1300, a: 0.03, d: 0.12, g: soft * 0.12 }); break;
        }
        case 'pad': { const lpf = v.filter('lowpass', 850, 0.4), g = v.gain(0); lpf.connect(g); g.connect(v.out); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(soft, t + 0.45); g.gain.setTargetAtTime(0, t + dur * 0.94, 0.16); for (const d of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lpf); v.run(o, t, t + Math.max(0.5, dur) + 1.1); } break; }
        case 'kick': v.tone({ f: 92, to: 50, glide: 0.06, a: 0.004, d: 0.2, g: soft }); v.hiss({ buf: 'pink', type: 'lowpass', f: 300, d: 0.04, g: soft * 0.3 }); break;
        case 'rim': v.tone({ f: 840, to: 780, d: 0.05, a: 0.002, g: soft * 0.6 }); v.tone({ f: 1690, d: 0.022, g: soft * 0.2 }); v.hiss({ buf: 'pink', f: 1400, d: 0.018, g: soft * 0.5 }); break;
        case 'shaker': v.hiss({ f: 5600, q: 0.7, a: 0.018, d: 0.07, g: soft * 0.42 }); v.hiss({ f: 3300, q: 1, a: 0.012, d: 0.04, g: soft * 0.1 }); break;
        case 'brush': if (midi) { v.hiss({ f: 1900, q: 0.5, a: 0.006, d: 0.13, g: soft * 0.5 }); v.tone({ f: 190, to: 165, a: 0.003, d: 0.08, g: soft * 0.18 }); } else v.hiss({ f: 1300, to: 2400, glide: 0.3, q: 0.6, a: 0.12, hold: 0.06, d: 0.26, g: soft * 0.32 }); break;
        case 'ride': v.hiss({ f: 6800, q: 0.9, a: 0.002, d: 0.28, g: soft * 0.35 }); v.tone({ f: 3340, d: 0.24, g: soft * 0.035 }); v.tone({ f: 5170, d: 0.2, g: soft * 0.04 }); break;
      }
    },
  };
}
