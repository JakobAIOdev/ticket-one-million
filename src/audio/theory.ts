/** Chord vocabulary of the lift music. Everything in semitones above the chord root. */
export type Quality = 'M9' | '69' | 'm9' | 'm7' | 'm6' | '13' | 's13' | '7b9' | 'h7' | 'o7' | '9l';
interface Q {
  /** Rootless four-note voicing. */
  v: readonly number[];
  /** Notes a melody may rest on. */
  strong: readonly number[];
  /** Notes a melody may pass through. */
  pool: readonly number[];
  /** Chord tones for the walking bass. */
  bass: readonly number[];
  /** Five (or four) notes that always sound friendly on top; the tills play these. */
  pent: readonly number[];
}
export const QUALITIES: Record<Quality, Q> = {
  M9: { v: [4, 7, 11, 2], strong: [4, 7, 9, 11, 2], pool: [0, 2, 4, 7, 9, 11], bass: [0, 4, 7], pent: [2, 4, 7, 9, 11] },
  '69': { v: [4, 7, 9, 2], strong: [0, 2, 4, 7, 9], pool: [0, 2, 4, 7, 9, 11], bass: [0, 4, 7], pent: [0, 2, 4, 7, 9] },
  m9: { v: [3, 7, 10, 2], strong: [0, 2, 3, 7, 10], pool: [0, 2, 3, 5, 7, 10], bass: [0, 3, 7], pent: [0, 3, 5, 7, 10] },
  m7: { v: [3, 7, 10, 0], strong: [0, 3, 7, 10], pool: [0, 3, 5, 7, 10], bass: [0, 3, 7], pent: [0, 3, 5, 7, 10] },
  m6: { v: [3, 7, 9, 2], strong: [0, 2, 3, 7, 9], pool: [0, 2, 3, 5, 7, 9], bass: [0, 3, 7], pent: [0, 2, 3, 7, 9] },
  '13': { v: [4, 10, 2, 9], strong: [2, 4, 7, 9], pool: [0, 2, 4, 7, 9, 10], bass: [0, 4, 7], pent: [0, 2, 4, 7, 9] },
  s13: { v: [5, 10, 2, 9], strong: [0, 2, 5, 7], pool: [0, 2, 5, 7, 9, 10], bass: [0, 5, 7], pent: [0, 2, 5, 7, 9] },
  '7b9': { v: [4, 10, 1, 7], strong: [1, 4, 7, 10], pool: [0, 1, 4, 7, 10], bass: [0, 4, 7], pent: [1, 4, 7, 10] },
  h7: { v: [3, 6, 10, 0], strong: [0, 3, 6, 10], pool: [0, 3, 5, 6, 10], bass: [0, 3, 6], pent: [0, 3, 6, 10] },
  o7: { v: [0, 3, 6, 9], strong: [0, 3, 6, 9], pool: [0, 2, 3, 6, 9], bass: [0, 3, 6], pent: [0, 3, 6, 9] },
  '9l': { v: [4, 10, 2, 6], strong: [2, 4, 6, 9], pool: [0, 2, 4, 6, 7, 9, 10], bass: [0, 4, 7], pent: [0, 2, 4, 6, 9] },
};
const DEG = [0, 2, 4, 5, 7, 9, 11];
export interface Sym { root: number; q: Quality }
/** "b713" = flat seventh degree, quality 13. */
export function symbol(s: string, key: number): Sym {
  const m = /^([b#]?)([1-7])(.+)$/.exec(s); const q = m?.[3] as Quality;
  if (!m || !(q in QUALITIES)) throw new Error(`bad chord ${s}`);
  return { root: (key + DEG[Number(m[2]) - 1]! + (m[1] === 'b' ? 11 : m[1] === '#' ? 1 : 0)) % 12, q };
}
export const parse = (line: string): string[][] => line.split('|').map((b) => b.trim().split(/\s+/));

export const A_MAJOR = [
  '1M9 | 6m9 | 2m9 | 513 | 3m7 | 67b9 | 2m9 | 513',
  '169 | 49l | 3m7 | 67b9 | 2m9 | 5s13 513 | 169 | 2m9 513',
  '1M9 | 7h7 37b9 | 6m9 | 213 | 2m9 | 513 | 3m7 67b9 | 2m9 513',
  '2m9 | 513 | 1M9 | 6m9 | 2m9 | 5s13 | 169 | 6m7',
  '1M9 | 4M9 | 3m7 | 6m9 | 2m9 | b713 | 169 | 5s13',
];
export const B_MAJOR = [
  '5m9 | 113 | 4M9 | 4M9 | 4m9 | b713 | 3m7 67b9 | 2m9 513',
  '4M9 | #4o7 | 3m7 | 67b9 | 2m9 | 213 | 2m9 | 5s13 513',
  '6m9 | 213 | 6m9 | 213 | 2m9 | 2m9 | 5s13 | 513',
  'b6M9 | b6M9 | b3M9 | b3M9 | 2m9 | 513 | 3m7 67b9 | 2m9 513',
];
export const A_MINOR = [
  '1m9 | 1m6 | 4m9 | 4m9 | 2h7 | 57b9 | 1m9 | 2h7 57b9',
  '1m9 | b6M9 | 2h7 | 57b9 | 1m9 | 4m9 | 2h7 57b9 | 1m6',
  '1m9 | 413 | 1m9 | 413 | b6M9 | 57b9 | 1m6 | 57b9',
];
export const B_MINOR = [
  '4m9 | b713 | b3M9 | b6M9 | 2h7 | 2h7 | 57b9 | 57b9',
  'b6M9 | b6M9 | b3M9 | b3M9 | 4m9 | 4m9 | 2h7 | 57b9',
];
export const END_MAJOR = '2m9 513 | 169 | 169', END_MINOR = '2h7 57b9 | 1m6 | 1m6';

const LO = 51, HI = 76;
/** All close and drop-2 placements of a chord in the comping register. */
export function voicings(c: Sym): number[][] {
  const pcs = QUALITIES[c.q].v.map((n) => (n + c.root) % 12).sort((a, b) => a - b); const out: number[][] = [];
  for (let rot = 0; rot < 4; rot++) for (let oct = 3; oct <= 6; oct++) {
    const v: number[] = []; let last = -1;
    for (let i = 0; i < 4; i++) { let n = pcs[(rot + i) % 4]! + oct * 12; while (n <= last) n += 12; v.push(n); last = n; }
    const drop = [v[2]! - 12, v[0]!, v[1]!, v[3]!].sort((a, b) => a - b);
    for (const w of [v, drop]) if (w[0]! >= LO && w[3]! <= HI) out.push(w);
  }
  return out;
}
/** The voicing with the least hand movement that still sounds open. */
export function lead(prev: readonly number[] | null, c: Sym): number[] {
  let best: number[] = [], cost = Infinity;
  for (const v of voicings(c)) {
    let k = Math.abs((v[0]! + v[3]!) / 2 - 64) * 0.45;
    for (let i = 0; i < 4; i++) {
      if (prev) k += Math.abs(v[i]! - prev[i]!);
      if (i && v[i]! - v[i - 1]! === 1) k += i === 3 ? 14 : 4;
    }
    if (v[0]! < 55 && v[1]! - v[0]! < 3) k += 6;
    if (k < cost) { cost = k; best = v; }
  }
  return best;
}
