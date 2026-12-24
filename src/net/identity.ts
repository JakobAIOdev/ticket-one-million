/**
 * Player identity. Each browser keeps one random secret that never leaves it. What it shows to a host is a key
 * derived from the secret and the room code, and the public id is a hash of that key. Whoever wants to be
 * "p-abcd2345" has to show the matching key, so the host can check a claim without storing anything, and the same
 * browser gets the same seat back after a reload. The key goes only to the host, never to other guests, and it is
 * worthless outside this one room: a dishonest host can neither reuse it nor recognise the player in another room.
 */
import type { PlayerId } from '../shared/types';
import { isHex } from './protocol';

export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }
const STORAGE_KEY = 'ticket.net.key';

export function randomHex(bytes: number): string {
  let s = '';
  for (const b of crypto.getRandomValues(new Uint8Array(bytes))) s += b.toString(16).padStart(2, '0');
  return s;
}

/** Storage may be missing or blocked (private mode); then the identity lasts as long as the page. */
export function loadKey(storage: StorageLike | null): string {
  try {
    const old = storage?.getItem(STORAGE_KEY);
    if (isHex(old, 32)) return old;
  } catch { /* blocked */ }
  const key = randomHex(16);
  try { storage?.setItem(STORAGE_KEY, key); } catch { /* blocked */ }
  return key;
}

/** The only thing a host ever sees of the secret. */
export function roomKey(secret: string, room: string): string {
  let s = '';
  for (const b of sha256(`ticket-room:${room}:${secret}`).subarray(0, 16)) s += b.toString(16).padStart(2, '0');
  return s;
}

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
export function idFromKey(key: string): PlayerId {
  const h = sha256(`ticket:${key}`);
  let s = 'p-';
  for (let i = 0; i < 8; i++) s += ALPHABET[(h[i] ?? 0) & 31];
  return s;
}

/** First 32 fractional bits of the square (SEED) and cube (ROUND) roots of the first primes, computed exactly. */
const [SEED, ROUND] = ((): [number[], number[]] => {
  const primes: number[] = [];
  for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p !== 0)) primes.push(n);
  const root = (p: number, k: bigint): number => {
    const target = BigInt(p) << (32n * k);
    let lo = 0n, hi = 1n << 40n;
    while (hi - lo > 1n) {
      const mid = (lo + hi) >> 1n;
      if ((k === 2n ? mid * mid : mid * mid * mid) <= target) lo = mid; else hi = mid;
    }
    return Number(lo & 0xffffffffn) | 0;
  };
  return [primes.slice(0, 8).map((p) => root(p, 2n)), primes.map((p) => root(p, 3n))];
})();

/** SHA-256 of an ASCII string. Own code because crypto.subtle is missing on plain http pages in the LAN. */
export function sha256(text: string): Uint8Array {
  const len = text.length;
  const data = new Uint8Array((((len + 8) >> 6) + 1) * 64);
  for (let i = 0; i < len; i++) data[i] = text.charCodeAt(i) & 0x7f;
  data[len] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(data.length - 4, len * 8);
  const h = [...SEED];
  const w = new Array<number>(64).fill(0);
  const at = (a: readonly number[], i: number): number => a[i] as number;
  const rot = (x: number, n: number): number => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < data.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = at(w, i - 15), b = at(w, i - 2);
      w[i] = (at(w, i - 16) + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + at(w, i - 7) + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) | 0;
    }
    const s = [...h];
    for (let i = 0; i < 64; i++) {
      const a = at(s, 0), b = at(s, 1), c = at(s, 2), e = at(s, 4);
      const t1 = (at(s, 7) + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & at(s, 5)) ^ (~e & at(s, 6))) + at(ROUND, i) + at(w, i)) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      s.pop();
      s.unshift((t1 + t2) | 0);
      s[4] = (at(s, 4) + t1) | 0;
    }
    for (let i = 0; i < 8; i++) h[i] = (at(h, i) + at(s, i)) | 0;
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  h.forEach((v, i) => outView.setInt32(i * 4, v));
  return out;
}
