import { describe, expect, test } from 'vitest';
import { createComposer, MELODY_HI, MELODY_LO, swung, type Bar, type Mood } from '@/audio/composer';
import { A_MAJOR, A_MINOR, B_MAJOR, B_MINOR, parse, QUALITIES, symbol, voicings } from '@/audio/theory';

const write = (seed: number, n: number, chapter = 6, mood: Mood = 'normal'): Bar[] => { const c = createComposer(seed); return Array.from({ length: n }, () => c.next({ chapter, mood })); };
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const all = SEEDS.flatMap((s) => write(s, 260));
const chordOf = (b: Bar, beat: number) => [...b.chords].reverse().find((c) => c.beat <= beat)!;
const lead = (b: Bar) => b.notes.filter((n) => n.inst === 'vibes' || n.inst === 'trumpet');

describe('composer', () => {
  test('same seed, same music; other seed, other music', () => {
    expect(write(5, 150)).toEqual(write(5, 150)); expect(write(5, 40)).not.toEqual(write(6, 40));
  });
  test('the chapter changes who plays, never what is written', () => {
    const a = write(3, 80, 1), b = write(3, 80, 6);
    expect(a.map((x) => x.chords)).toEqual(b.map((x) => x.chords));
    expect(new Set(a.flatMap((x) => x.notes.map((n) => n.inst)))).toEqual(new Set(['ep', 'bass']));
    expect(new Set(all.flatMap((x) => x.notes.map((n) => n.inst))).size).toBe(11);
    expect(a.map((x) => x.notes.filter((n) => n.inst === 'bass'))).toEqual(b.map((x) => x.notes.filter((n) => n.inst === 'bass')));
  });
  test('all chord symbols parse and have playable voicings', () => {
    for (const l of [...A_MAJOR, ...B_MAJOR, ...A_MINOR, ...B_MINOR]) { expect(parse(l)).toHaveLength(8); for (const s of parse(l).flat()) for (let k = 0; k < 12; k++) expect(voicings(symbol(s, k)).length).toBeGreaterThan(1); }
  });
  test('melody stays in range, fits the chord and does not rub against the voicing', () => {
    let n = 0;
    for (const b of all) for (const m of lead(b)) {
      n++; expect(m.midi).toBeGreaterThanOrEqual(MELODY_LO); expect(m.midi).toBeLessThanOrEqual(MELODY_HI);
      const c = chordOf(b, m.beat); expect(QUALITIES[c.q].pool).toContain((m.midi - c.root + 120) % 12);
      if (m.dur >= 1) for (const v of c.voicing) expect([1, 13]).not.toContain(Math.abs(v - m.midi));
    }
    expect(n).toBeGreaterThan(2000);
  });
  test('melody is one voice, breathes, and moves mostly in small steps', () => {
    let small = 0, total = 0, sounding = 0, beats = 0;
    for (const s of SEEDS) {
      let end = -1, last = 0; write(s, 200).forEach((b, i) => { if (b.chords.length) beats += 4; for (const m of lead(b)) { const t = i * 4 + m.beat; expect(t).toBeGreaterThanOrEqual(end - 0.01); if (last && t - end < 1) { total++; if (Math.abs(m.midi - last) <= 5) small++; } end = t + m.dur; last = m.midi; sounding += m.dur; } });
    }
    expect(small / total).toBeGreaterThan(0.8); expect(sounding / beats).toBeGreaterThan(0.25); expect(sounding / beats).toBeLessThan(0.7);
  });
  test('the comping hand moves little', () => {
    let sum = 0, n = 0, max = 0;
    for (const s of SEEDS) { let prev: number[] | null = null, piece = -1; for (const b of write(s, 200)) for (const c of b.chords) { if (prev && piece === b.piece) { const d = c.voicing.reduce((a, v, i) => a + Math.abs(v - prev![i]!), 0) / 4; sum += d; n++; max = Math.max(max, d); } prev = c.voicing; piece = b.piece; } }
    expect(sum / n).toBeLessThan(2.6); expect(max).toBeLessThan(7);
  });
  test('bass plays the root on one, in range, without wild leaps', () => {
    let last = 0, piece = -1;
    for (const b of all) for (const m of b.notes.filter((x) => x.inst === 'bass')) {
      expect(m.midi).toBeGreaterThanOrEqual(28); expect(m.midi).toBeLessThanOrEqual(52);
      if (m.beat === 0) expect(m.midi % 12).toBe(b.chords[0]!.root);
      if (last && piece === b.piece) expect(Math.abs(m.midi - last)).toBeLessThanOrEqual(14); last = m.midi; piece = b.piece;
    }
  });
  test('A returns with the same chords, tunes end on the tonic and are followed by a pause', () => {
    const b = write(4, 75); const sec = (n: string) => b.filter((x) => x.piece === 0 && x.section === n).slice(0, 8).map((x) => x.chords.map((c) => c.root + c.q));
    expect(sec('A1')).toEqual(sec('A2')); expect(sec('A1')).not.toEqual(sec('B'));
    const end = b.find((x) => x.section === 'end')!; expect(end.chords[0]!.root).toBe(end.key); expect(b[b.indexOf(end) + 1]!.notes).toHaveLength(0);
  });
  test('finale: tender version without drums, cadence resolves and then rests', () => {
    const c = createComposer(9); c.next({ chapter: 6, mood: 'normal' });
    const t = Array.from({ length: 20 }, () => c.next({ chapter: 6, mood: 'tender' })); expect(t.every((x) => x.section === 'tender')).toBe(true);
    expect(new Set(t.flatMap((x) => x.notes.map((n) => n.inst)))).toEqual(new Set(['ep', 'bass', 'vibes']));
    const e = Array.from({ length: 10 }, () => c.next({ chapter: 6, mood: 'cadence' }));
    expect(e[2]!.chords[0]).toMatchObject({ root: e[2]!.key, q: '69' }); expect(e.slice(4, 10).every((x) => !x.notes.length)).toBe(true);
    expect([1, 2, 3, 4, 5].map(() => c.next({ chapter: 6, mood: 'cadence' }).section)).toEqual(['intro', 'intro', 'intro', 'intro', 'A1']);
  });
  test('swing only delays the off-beats', () => { expect(swung(1, 0.6)).toBeCloseTo(1); expect(swung(1.5, 0.6)).toBeCloseTo(1.6); expect(swung(3.75, 0.6)).toBeCloseTo(3.8); expect(swung(2.25, 0.5)).toBeCloseTo(2.25); });
});
