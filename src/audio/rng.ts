export type Rng = () => number;
/** Small seeded generator; audio never touches the sim's RNG. */
export function mulberry(seed: number): Rng {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const mix = (a: number, b: number): number => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x51ed27, 0xc2b2ae35); h ^= h >>> 15; return Math.imul(h, 0x2c1b3c6d) >>> 0; };
export const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
export const range = (r: Rng, lo: number, hi: number): number => lo + r() * (hi - lo);
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
