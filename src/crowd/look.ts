/** Looks packed into two 32-bit words, and the palette both shaders read. */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import { rng } from '@/world/kit';
import { BAGS, BAG_COLORS, GLASSES, HAIRS, HAIR_COLORS, HATS, HAT_COLORS, OUTFITS } from './person';

/** Palette offsets inside uPal. */
export const PAL_AT = { skin: 0, cloth: 5, hair: 14, hat: 22, bag: 30 } as const;
export const PALETTE: readonly THREE.Color[] = [...PAL.skin, ...PAL.cloth, ...HAIR_COLORS, ...HAT_COLORS, ...BAG_COLORS].map((c) => new THREE.Color(c));

/** Bits of word B above the look itself. */
export const FLAG = { gold: 1 << 24, dense: 1 << 25, ramp: 1 << 26 } as const;

const r01 = { f: () => 0 };
const int = (n: number) => Math.min(n - 1, Math.floor(r01.f() * n));
/** Writes words A and B for a seed. Cloth colours lean on the coherent half of the palette; hats and bags add accents. */
export function packLook(seed: number, out: Uint32Array, at: number): void {
  const r = (r01.f = rng(seed * 7919 + 13));
  const skin = int(5), cloth = int(9); let trim = int(9); if (trim === cloth) trim = cloth === 8 ? 1 : 8;
  // hats people queue in: visor and propeller stay rare treats
  const u = r(), hat = u < 0.52 ? 0 : u < 0.62 ? 1 : u < 0.72 ? 2 : u < 0.82 ? 3 : u < 0.91 ? 4 : u < 0.95 ? 7 : u < 0.975 ? 6 : 5;
  let hatC = int(8); if (HAT_COLORS[hatC] === PAL.cloth[cloth]) hatC = (hatC + 3) % 8;
  const hair = r() < 0.09 ? 0 : 1 + int(6), hairC = int(8), glasses = r() < 0.3 ? 1 + int(2) : 0, bag = r() < 0.34 ? 1 + int(3) : 0, bagC = int(6), outfit = int(5);
  const tall = Math.floor((r() * 0.6 + r() * 0.4) * 63.99), girth = Math.floor(r() * r() * 31.99), phase = int(1024);
  out[at] = (skin | (cloth << 3) | (trim << 7) | (hairC << 11) | (hatC << 14) | (bagC << 17) | (hat << 20) | (hair << 23) | (glasses << 26) | (bag << 28)) >>> 0;
  out[at + 1] = (outfit | (tall << 3) | (girth << 9) | (phase << 14)) >>> 0;
}
export const heightOf = (b: number): number => 0.84 + (((b >>> 3) & 63) / 63) * 0.32;
export const hatOf = (a: number): number => (a >>> 20) & 7;
export const hairOf = (a: number): number => (a >>> 23) & 7;
export const glassesOf = (a: number): number => (a >>> 26) & 3;
export const bagOf = (a: number): number => (a >>> 28) & 3;
export const outfitOf = (b: number): number => b & 7;
/** The same visibility rules as partVisible() in person.ts, on indices. */
export function accessoryVisible(group: 'hat' | 'hair' | 'glasses' | 'bag' | 'outfit', variant: number, a: number, b: number): boolean {
  if (group === 'hat') return variant !== 0 && hatOf(a) === variant;
  if (group === 'glasses') return variant !== 0 && glassesOf(a) === variant;
  if (group === 'bag') return variant !== 0 && bagOf(a) === variant;
  if (group === 'outfit') return outfitOf(b) === variant;
  const hair = hairOf(a), hat = hatOf(a), long = hair === 2 || hair === 5; // bob, curls
  if (hat !== 0 && hat !== 5) return variant === 2 ? long : variant === 1 && hair !== 0 && !long;
  return variant !== 0 && hair === variant;
}
export const VARIANTS = { hat: HATS, hair: HAIRS, glasses: GLASSES, bag: BAGS, outfit: OUTFITS } as const;
