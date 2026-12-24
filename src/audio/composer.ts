import { clamp, mix, mulberry, pick, range, type Rng } from './rng';
import { A_MAJOR, A_MINOR, B_MAJOR, B_MINOR, END_MAJOR, END_MINOR, lead, parse, QUALITIES, symbol, type Quality } from './theory';

/**
 * Writes endless small lift tunes: intro, A A B A twice, a last chord, a pause, next tune in another key.
 * Pure and deterministic: the same seed gives the same tunes; the chapter only decides who plays along.
 * Beats are straight here, swing and human timing are added when a bar is played.
 */
export type Inst = 'ep' | 'nylon' | 'bass' | 'vibes' | 'trumpet' | 'pad' | 'kick' | 'rim' | 'shaker' | 'brush' | 'ride';
export interface Note { inst: Inst; beat: number; dur: number; midi: number; vel: number }
export interface ChordAt { beat: number; len: number; root: number; q: Quality; voicing: number[] }
export type Mood = 'normal' | 'tender' | 'cadence';
export interface Bar { piece: number; index: number; section: string; key: number; bpm: number; swing: number; chords: ChordAt[]; notes: Note[] }
export interface Composer { next(o: { chapter: number; mood: Mood }): Bar }

export const MELODY_LO = 62, MELODY_HI = 81;
type Hit = readonly [beat: number, dur: number];
/** Two-bar rhythm cells for the tunes: a gesture, then air. */
const CELLS: readonly (readonly Hit[])[] = [
  [[0.5, 0.5], [1, 0.5], [1.5, 1.5], [4, 1], [5, 2]],
  [[0, 1.5], [1.5, 0.5], [2, 1], [3.5, 2.5]],
  [[1, 0.5], [1.5, 0.5], [2.5, 0.5], [3, 1], [4.5, 0.5], [5, 1.5]],
  [[0, 0.5], [0.5, 1], [2, 0.5], [2.5, 1.5], [4.5, 2]],
  [[1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 0.5], [3.5, 2.5]],
  [[0, 2], [2.5, 0.5], [3, 0.5], [3.5, 0.5], [4, 2.5]],
  [[0.5, 1], [2, 1], [3.5, 1], [5, 0.5], [5.5, 1.5]],
  [[0, 1], [1, 0.5], [1.5, 1], [3, 0.5], [3.5, 1], [5, 2]],
];
const CADENCE: readonly (readonly Hit[])[] = [[[0, 1], [1.5, 0.5], [2, 1], [4, 3]], [[0.5, 1], [2, 1.5], [4, 2.5]], [[1, 0.5], [1.5, 0.5], [2.5, 1], [4, 3]]];
/** Comping rhythms per bar. 3.5 already belongs to the next chord. */
const COMP_SWING: readonly (readonly Hit[])[] = [[[0, 1.2], [1.5, 0.6]], [[0, 0.5], [2.5, 1.2]], [[0.5, 0.6], [2, 1.6]], [[0, 1.5], [2, 0.4], [3.5, 0.5]], [[0, 3.4]], [[1, 0.4], [2.5, 0.9]]];
const COMP_BOSSA: readonly (readonly Hit[])[] = [[[0, 0.9], [1.5, 0.9], [3, 0.8]], [[0.5, 0.9], [2, 0.9], [3.5, 0.5]], [[0, 0.9], [1, 0.4], [2.5, 1.2]], [[0, 1.4], [1.5, 0.9], [2.5, 0.4], [3.5, 0.5]]];
const RIM: readonly (readonly number[])[] = [[0, 1.5, 3], [1, 2.5]];

interface Tune { inst: 'vibes' | 'trumpet'; beat: number; dur: number; midi: number; vel: number }
interface PlanBar { section: string; chords: ChordAt[]; bass: Note[]; tune: Tune[]; comp: readonly Hit[]; comp2: readonly Hit[]; level: number; drums: boolean; rest: boolean; fill: boolean }
interface Piece { bars: PlanBar[]; key: number; bpm: number; swing: number; feel: 'bossa' | 'swing' | 'tender'; bright: number }

const chordAt = (cs: readonly ChordAt[], beat: number): ChordAt => { let c = cs[0]!; for (const k of cs) if (k.beat <= beat) c = k; return c; };
const inBar = (b: PlanBar | undefined, beat: number): ChordAt | null => (b?.chords.length ? chordAt(b.chords, beat) : null);

interface Motif { hits: readonly Hit[]; steps: number[] }
function motif(r: Rng, cells: readonly (readonly Hit[])[]): Motif {
  const hits = pick(r, cells), shape = Math.floor(r() * 4);
  const steps = hits.map((_, i) => {
    const k = i / (hits.length - 1), dir = [1, -1, k < 0.55 ? 1 : -1, k < 0.45 ? -1 : 1][shape]!;
    return i === 0 ? 0 : dir * pick(r, [1, 1, 1, 2, 2, 3]) * (r() < 0.16 ? -1 : 1);
  });
  return { hits, steps };
}

/** Places a motif on the harmony. Long and stressed notes land on chord colours and never rub against the comping hand. */
function sing(r: Rng, bars: PlanBar[], at: number, m: Motif, start: number, inst: Tune['inst'], vel: number, resolve: boolean): number {
  let prev = start;
  m.hits.forEach(([on, d], i) => {
    const bar = bars[at + Math.floor(on / 4)]; if (!bar?.chords.length) return;
    const beat = on % 4, abs = (at + Math.floor(on / 4)) * 4 + beat; let dur = d;
    const c = inBar(bar, beat)!, last = i === m.hits.length - 1, q = QUALITIES[c.q];
    const strong = d >= 1 || beat % 2 === 0;
    let want = prev + (m.steps[i] ?? 0) * 1.8;
    want += clamp(71 - want, -3, 3) * 0.3; // drift back to the middle of the register
    let best = -1, cost = Infinity;
    for (let n = MELODY_LO; n <= MELODY_HI; n++) {
      const pc = (n - c.root + 120) % 12;
      if (!(strong ? q.strong : q.pool).includes(pc)) continue;
      if (strong && c.voicing.some((v) => Math.abs(v - n) === 1 || Math.abs(v - n) === 13)) continue;
      let k = Math.abs(n - want) + Math.max(0, Math.abs(n - prev) - 7) * 2;
      if (n === prev && m.steps[i] !== 0) k += 2.5;
      if (last && resolve) k += pc === 7 || pc === 0 ? 0 : pc === 4 || pc === 3 || pc === 2 ? 1 : 4;
      if (k < cost) { cost = k; best = n; }
    }
    if (best < 0) return;
    // A held note that would rub against the following chord makes room for it.
    for (let b = Math.floor(beat / 2) * 2 + 2; b < beat + dur; b += 2) {
      const nx = inBar(bars[at + Math.floor((Math.floor(on / 4) * 4 + b) / 4)], b % 4);
      if (!nx) { dur = Math.max(0.4, b - beat); break; }
      if (nx !== c && (!QUALITIES[nx.q].pool.includes((best - nx.root + 120) % 12) || nx.voicing.some((v) => Math.abs(v - best) === 1 || Math.abs(v - best) === 13))) { dur = Math.max(0.4, b - beat - 0.05); break; }
    }
    const target = bars[Math.floor(abs / 4)]!;
    target.tune.push({ inst, beat, dur, midi: best, vel: vel * (beat % 1 ? 0.86 : 1) * range(r, 0.92, 1.05) }); prev = best;
  });
  return prev;
}

const BASS_LO = 31, BASS_HI = 52;
const near = (pc: number, ref: number, lo: number, hi: number): number => { let best = lo, d = Infinity; for (let n = lo; n <= hi; n++) if (n % 12 === pc && Math.abs(n - ref) < d) { d = Math.abs(n - ref); best = n; } return best; };
function writeBass(r: Rng, bars: PlanBar[], feel: Piece['feel']): void {
  let prev = 40;
  bars.forEach((b, i) => {
    if (!b.chords.length) return;
    const add = (beat: number, dur: number, midi: number, vel: number): void => { b.bass.push({ inst: 'bass', beat, dur, midi, vel }); prev = midi; };
    const root = (c: ChordAt): number => near(c.root, prev + (prev > 42 ? -2 : prev < 34 ? 2 : 0), BASS_LO, BASS_HI);
    const tone = (c: ChordAt, k: number): number => near((c.root + QUALITIES[c.q].bass[k]!) % 12, prev, BASS_LO, BASS_HI);
    const next = inBar(bars[i + 1], 0);
    const approach = (c: ChordAt): number => {
      if (!next || next.root === c.root) return tone(c, 2);
      const t = near(next.root, prev, BASS_LO + 1, BASS_HI - 1), up = prev < t;
      const n = r() < 0.6 ? t + (up ? -1 : 1) : near((next.root + 7) % 12, prev, BASS_LO, BASS_HI);
      return n === prev ? t + (up ? 1 : -1) : n; // never the same key twice in a row
    };
    if (feel === 'tender') { for (const c of b.chords) add(c.beat, c.len * 0.95, root(c), 0.7); return; }
    if (b.section === 'end') { add(0, 3.8, root(b.chords[0]!), 0.8); return; }
    if (b.chords.length === 2) {
      const [c, d] = b.chords as [ChordAt, ChordAt];
      add(0, feel === 'bossa' ? 1.4 : 0.9, root(c), 0.95);
      if (feel === 'bossa') add(1.5, 0.45, tone(c, 2), 0.6); else add(1, 0.9, r() < 0.5 ? tone(c, 1) : near((d.root + 1) % 12, prev, BASS_LO, BASS_HI), 0.75);
      add(2, feel === 'bossa' ? 1.4 : 0.9, root(d), 0.9);
      add(feel === 'bossa' ? 3.5 : 3, feel === 'bossa' ? 0.45 : 0.9, approach(d), 0.7);
    } else {
      const c = b.chords[0]!; add(0, feel === 'bossa' ? 1.4 : 0.9, root(c), 0.95);
      if (feel === 'bossa') { add(1.5, 0.45, r() < 0.7 ? prev : tone(c, 2), 0.6); add(2, 1.4, tone(c, 2), 0.85); if (r() < 0.75) add(3.5, 0.45, r() < 0.5 ? tone(c, 2) : approach(c), 0.65); }
      else { const a = r() < 0.5 ? 1 : 2; add(1, 0.9, tone(c, a), 0.78); add(2, 0.9, r() < 0.2 ? near(c.root, prev + 5, BASS_LO, BASS_HI) : tone(c, 3 - a), 0.86); add(3, 0.9, approach(c), 0.78); }
    }
  });
}

function harmony(line: string, key: number, section: string, prev: { v: number[] | null }): PlanBar[] {
  return parse(line).map((syms) => {
    const chords = syms.map((s, i) => { const c = symbol(s, key), voicing = lead(prev.v, c); prev.v = voicing; return { beat: i * 2, len: 4 / syms.length, root: c.root, q: c.q, voicing }; });
    return { section, chords, bass: [], tune: [], comp: [], comp2: [], level: 1, drums: true, rest: false, fill: false };
  });
}
const silence = (n: number): PlanBar[] => Array.from({ length: n }, () => ({ section: 'pause', chords: [], bass: [], tune: [], comp: [], comp2: [], level: 1, drums: false, rest: true, fill: false }));

function writePiece(seed: number, no: number, lastKey: number): Piece {
  const r = mulberry(mix(seed, no)), minor = r() < 0.26, feel = (no + seed) % 3 === 2 ? 'swing' : r() < 0.62 ? 'bossa' : 'swing';
  const key = no === 0 ? pick(r, [0, 5, 7, 10]) : (lastKey + pick(r, [5, 5, 7, 3, 9, 2])) % 12;
  const a = pick(r, minor ? A_MINOR : A_MAJOR), b = pick(r, minor ? B_MINOR : B_MAJOR), end = minor ? END_MINOR : END_MAJOR;
  const aEnd = [...a.split('|').slice(0, 5), end].join('|'), v = { v: null as number[] | null };
  const m1 = motif(r, CELLS), m2 = motif(r, CELLS), c1 = motif(r, CADENCE), c2 = motif(r, CADENCE), answer = r() < 0.5, first = pick(r, [67, 69, 71, 72]);
  const compA = pick(r, feel === 'bossa' ? COMP_BOSSA : COMP_SWING), compB = pick(r, feel === 'bossa' ? COMP_BOSSA : COMP_SWING);
  const bars: PlanBar[] = [];
  const intro = harmony(a.split('|').slice(0, 2).concat(a.split('|').slice(6, 8)).join('|'), key, 'intro', v); intro.forEach((x, i) => { x.level = 0.7 + i * 0.06; x.drums = i > 1; }); bars.push(...intro);
  const leadOf = (chorus: number, s: number): Tune['inst'] | null => (chorus === 0 ? (s === 2 ? 'trumpet' : 'vibes') : ([null, 'trumpet', 'vibes', 'trumpet'] as const)[s]!);
  for (let chorus = 0; chorus < 2; chorus++) ['A1', 'A2', 'B', 'A3'].forEach((name, s) => {
    const at = bars.length, sec = harmony(s === 2 ? b : s === 3 ? aEnd : a, key, name, v);
    // Second time round starts thin: bass and rim only, then builds again.
    const level = chorus ? [0.72, 0.9, 1, 0.95][s]! : [0.88, 0.94, 1, 0.92][s]!; sec.forEach((x, i) => { x.level = level; x.drums = !(chorus && s === 0 && i < 4); x.fill = i === 7; }); bars.push(...sec);
    const inst = leadOf(chorus, s); if (!inst) return;
    const m = s === 2 ? m2 : m1, c = s === 3 ? c2 : c1, up = s === 2 ? 4 : 0;
    let p = sing(r, bars, at, m, first + up, inst, 0.85, false);
    if (s !== 1 || answer) p = sing(r, bars, at + 2, m, first + up + (answer ? 2 : -2), inst, 0.8, false);
    if (s === 0 ? r() < 0.75 : r() < 0.6) p = sing(r, bars, at + 4, { hits: s === 3 ? m.hits.filter(([h]) => h < 3.5).map(([h, d]) => [h, Math.min(d, 4 - h)] as Hit) : m.hits.slice(0, Math.max(3, m.hits.length - 2)), steps: m.steps }, first + up - 1, inst, 0.78, false);
    if (s === 3 || r() < 0.8) sing(r, bars, at + 6 - (s === 3 ? 1 : 0), c, p, inst, 0.82, s === 3);
  });
  const last = harmony(minor ? '1m6' : '169', key, 'end', v); last[0]!.drums = false; last[0]!.level = 0.85; bars.push(...last, ...silence(3 + Math.floor(r() * 3)));
  bars.forEach((x, i) => { x.comp = x.section === 'end' ? [[0, 3.9]] : i % 8 === 7 ? pick(r, feel === 'bossa' ? COMP_BOSSA : COMP_SWING) : i % 2 ? compB : compA; x.comp2 = i % 2 ? COMP_BOSSA[1]! : COMP_BOSSA[0]!; });
  writeBass(r, bars, feel);
  return { bars, key, bpm: Math.round(feel === 'bossa' ? range(r, 104, 116) : range(r, 106, 119)), swing: feel === 'bossa' ? 0.515 : 0.6, feel, bright: r() };
}

/** The quiet version for Counter 1: broken chords, long bass notes, a few bells. */
function writeTender(seed: number, no: number, key: number): Piece {
  const r = mulberry(mix(seed, no + 7777)), v = { v: null as number[] | null };
  const bars = [pick(r, A_MAJOR.slice(2)), B_MAJOR[1]!, '1M9 | 4M9 | 3m7 | 6m9 | 2m9 | 5s13 | 169 | 169'].flatMap((l) => harmony(l, key, 'tender', v));
  const m = motif(r, [CELLS[1]!, CELLS[5]!]);
  for (let i = 0; i < bars.length; i += 4) sing(r, bars, i, m, 72, 'vibes', 0.62, i + 4 >= bars.length);
  writeBass(r, bars, 'tender'); return { bars, key, bpm: 74, swing: 0.5, feel: 'tender', bright: 0 };
}
function writeCadence(key: number): Piece {
  const v = { v: null as number[] | null }, bars = harmony('2m9 | 5s13 513 | 169 | 169', key, 'cadence', v);
  writeBass(mulberry(1), bars, 'tender'); bars[3]!.bass = []; bars[2]!.bass[0]!.dur = 7;
  const top = (b: number, pcs: number[], ref: number[]): void => pcs.forEach((pc, i) => bars[b]!.tune.push({ inst: 'vibes', beat: i, dur: b === 2 ? 5 : 1.4, midi: near((key + pc) % 12, ref[i]!, MELODY_LO, MELODY_HI), vel: 0.7 }));
  top(0, [9, 5, 2], [74, 71, 67]); top(1, [7], [67]); top(2, [4, 7, 0], [71, 74, 79]);
  bars.push(...silence(6)); return { bars, key, bpm: 70, swing: 0.5, feel: 'tender', bright: 0 };
}

/** Who plays: chapter 1 is a tin speaker with chords and bass, chapter 6 a small ensemble. */
export const PLAYS: Record<Inst, number> = { ep: 1, bass: 1, shaker: 2, rim: 2, brush: 2, kick: 3, nylon: 3, vibes: 3, trumpet: 5, pad: 6, ride: 5 };

export function createComposer(seed: number): Composer {
  let no = -1, i = 0, piece: Piece | null = null, mood: Mood = 'normal', key = 0, resolved = false;
  return {
    next({ chapter, mood: ask }) {
      if (ask !== 'cadence') resolved = false; const want = ask === 'cadence' && resolved ? 'normal' : ask; // the final cadence comes once
      if (!piece || i >= piece.bars.length || (want !== mood && mood !== 'cadence')) {
        mood = want; if (mood === 'cadence') resolved = true; no++; i = 0;
        piece = mood === 'tender' ? writeTender(seed, no, key) : mood === 'cadence' ? writeCadence(key) : writePiece(seed, no, key); key = piece.key;
      }
      const p = piece, b = p.bars[i]!, r = mulberry(mix(mix(seed, no), i + 1)), notes: Note[] = [];
      const add = (inst: Inst, beat: number, dur: number, midi: number, vel: number): void => { if (chapter >= PLAYS[inst]) notes.push({ inst, beat, dur, midi, vel: vel * b.level }); };
      if (!b.rest) {
        for (const n of b.bass) add('bass', n.beat, n.dur, n.midi, n.vel);
        const next = p.bars[i + 1];
        const strike = (inst: 'ep' | 'nylon', hits: readonly Hit[], vel: number): void => {
          const cover = b.chords.length > 1 && !hits.some(([h]) => h >= 2 && h < 3.5) ? [...hits.filter(([h]) => h < 2), [2, 1.3] as Hit] : hits;
          for (const [h, d] of cover) {
            const early = h >= 3.5, c = early ? inBar(next, 0) : chordAt(b.chords, h); if (!c) continue;
            const room = early ? 0.5 : c.beat + c.len - h, k = vel * (h % 1 ? 0.88 : 1) * range(r, 0.9, 1.06);
            c.voicing.forEach((n, x) => { if (inst === 'ep' || x > 0) add(inst, h + (inst === 'nylon' ? x * 0.018 : x * 0.006), Math.min(d, room), n, k * (x === 3 ? 1 : 0.86)); });
          }
        };
        if (p.feel === 'tender') {
          for (const c of b.chords) {
            if (b.section === 'cadence' && b !== p.bars[3]) c.voicing.forEach((n, x) => add('ep', c.beat + x * 0.12, b === p.bars[2] ? 7 : c.len, n, 0.62));
            else if (b.section === 'tender') { const o = [0, 2, 1, 3, 2, 1]; for (let x = 0; x < c.len * 1.5; x++) add('ep', c.beat + x * (2 / 3), 1.8, c.voicing[o[x % 6]!]!, x ? 0.4 : 0.55); }
          }
        } else {
          const guitar = chapter >= PLAYS.nylon;
          if (guitar && b.section !== 'end') { strike('ep', b.chords.length > 1 ? [[0, 1.9], [2, 1.8]] : p.bright > 0.4 || i % 4 === 3 ? b.comp : [[0, 2.9]], 0.55); strike('nylon', p.feel === 'bossa' ? b.comp : b.comp2, 0.72); }
          else strike('ep', b.comp, 0.72);
        }
        // The vibraphone covers for the trumpet until chapter 5, and only looks in now and then in chapter 3.
        for (const n of b.tune) {
          if (chapter === 3 && !(b.section === 'A1' || b.section === 'A3' || b.section === 'tender' || b.section === 'cadence')) continue;
          add(n.inst === 'trumpet' && chapter < PLAYS.trumpet ? 'vibes' : n.inst, n.beat, n.dur, n.midi, n.vel);
        }
        if (p.feel !== 'tender' && b.section !== 'end') for (const c of b.chords) for (const n of [c.voicing[1]!, c.voicing[3]!]) add('pad', c.beat, c.len, n, 0.5);
        if (b.drums && p.feel === 'bossa') {
          for (let x = 0; x < 8; x++) add('shaker', x / 2, 0.2, 0, (x % 2 ? 0.55 : x % 4 ? 0.95 : 0.72) * range(r, 0.85, 1.08));
          for (const h of RIM[i % 2]!) if (r() > 0.06) add('rim', h, 0.1, 0, range(r, 0.6, 0.8));
          for (const h of [0, 1.5, 2, 3.5]) add('kick', h, 0.2, 0, h % 1 ? 0.45 : 0.7);
        } else if (b.drums && p.feel === 'swing') {
          for (const h of [0, 1, 2, 3]) add('brush', h, h % 2 ? 0.35 : 0.8, h % 2, (h % 2 ? 0.85 : 0.55) * range(r, 0.88, 1.08));
          for (const h of [0, 1, 1.5, 2, 3, 3.5]) add('ride', h, 0.4, 0, (h % 1 ? 0.45 : h % 2 ? 0.8 : 0.62) * range(r, 0.85, 1.08));
          for (const h of [0, 2]) add('kick', h, 0.2, 0, 0.42);
          if (b.fill) for (const h of [2.5, 3, 3.5]) add('rim', h, 0.1, 0, 0.4 + h * 0.08);
        }
      }
      const out: Bar = { piece: no, index: i, section: b.section, key: p.key, bpm: p.bpm, swing: p.swing, chords: b.chords, notes: notes.sort((x, y) => x.beat - y.beat) };
      i++; return out;
    },
  };
}
/** Straight beat to swung beat. */
export const swung = (beat: number, swing: number): number => { const e = Math.floor(beat * 2 + 1e-6), f = beat - e / 2; return e % 2 ? Math.floor(beat + 1e-6) + swing + f * (1 - swing) * 2 : Math.floor(beat + 1e-6) + f * swing * 2; };
