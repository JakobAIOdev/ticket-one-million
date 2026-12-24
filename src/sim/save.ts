import { MACHINES } from '@/content/machines';
import { footprint } from '@/shared/grid';
import type { Item, Machine } from '@/shared/types';
import { key } from './layout';
import type { SimState } from './state';

export const SAVE_VERSION = 1;
const MAPS = ['machines', 'players', 'extra', 'clocks'] as const;

export function serialize(s: SimState): string {
  const o: Record<string, unknown> = { ...s };
  for (const k of MAPS) o[k] = [...s[k].entries()];
  return JSON.stringify(o);
}

/** Only plain JSON without prototype tricks, absurd nesting or non-finite numbers. */
function clean(v: unknown, depth = 0): boolean {
  if (depth > 12) return false;
  if (typeof v === 'number') return Number.isFinite(v);
  if (v === null || typeof v !== 'object') return typeof v !== 'string' || v.length < 200;
  if (Array.isArray(v)) return v.every((e) => clean(e, depth + 1));
  for (const k of Object.keys(v)) if (k === '__proto__' || k === 'constructor' || k === 'prototype' || !clean((v as Record<string, unknown>)[k], depth + 1)) return false;
  return true;
}
const int = (v: unknown): v is number => Number.isSafeInteger(v);
const isItem = (i: Item): boolean => !!i && int(i.id) && (i.kind === 'paper' || i.kind === 'form' || i.kind === 'stamped')
  && typeof i.value === 'number' && typeof i.golden === 'boolean' && Array.isArray(i.refinements);
const items = (a: Item[]): boolean => Array.isArray(a) && a.every(isItem);

/** Same shape as a fresh state: every key present, same primitive types, one level into plain objects. */
function sameShape(a: Record<string, unknown>, ref: Record<string, unknown>, deep: boolean): boolean {
  for (const k of Object.keys(ref)) {
    const x = a[k], r = ref[k];
    if (r === null || k === 'event' || k === 'objective' || k === 'eventMachine' || k === 'form27') { if (x === undefined) return false; continue; }
    if (typeof x !== typeof r || Array.isArray(x) !== Array.isArray(r) || (x === null)) return false;
    if (deep && typeof r === 'object' && !Array.isArray(r) && !(r instanceof Map) && !sameShape(x as Record<string, unknown>, r as Record<string, unknown>, false)) return false;
  }
  return true;
}

/** Returns null for anything that is not a complete, consistent save. `fresh` provides the expected shape. */
export function deserialize(json: string, fresh: SimState): SimState | null {
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    if (!o || typeof o !== 'object' || o.version !== SAVE_VERSION || !clean(o)) return null;
    for (const k of MAPS) {
      if (!Array.isArray(o[k]) || !(o[k] as unknown[]).every((e) => Array.isArray(e) && e.length === 2)) return null;
      o[k] = new Map(o[k] as [number, unknown][]);
    }
    if (!sameShape(o, fresh as unknown as Record<string, unknown>, true)) return null;
    const s = o as unknown as SimState, used = new Set<number>();
    if (!int(s.tick) || !int(s.rng) || !int(s.nextId) || s.chapter < 1 || s.chapter > 6 || !int(s.chapter) || !int(s.shift)) return null;
    for (const [uid, m] of s.machines) {
      if (!goodMachine(uid, m) || !s.extra.has(uid)) return null;
      const x = s.extra.get(uid)!;
      if (typeof x.paid !== 'number' || typeof x.jam !== 'number' || typeof x.starve !== 'number' || !int(x.rr) || !Array.isArray(x.want) || x.want.length !== 4) return null;
      const f = footprint(MACHINES[m.def], m.dir);
      for (let i = 0; i < f.w; i++) for (let j = 0; j < f.h; j++) { const k = key(m.x + i, m.y + j); if (used.has(k)) return null; used.add(k); }
    }
    if (s.extra.size !== s.machines.size || s.interns.length !== s.jobs.length || s.players.size > 64) return null;
    for (const p of s.players.values()) if (typeof p.id !== 'string' || typeof p.name !== 'string' || !int(p.color) || typeof p.online !== 'boolean' || !items(p.carry)) return null;
    for (const id of s.players.keys()) if (!s.clocks.has(id)) return null;
    for (const i of s.interns) if (!int(i.uid) || !int(i.home) || !items(i.carrying) || ![i.x, i.z, i.tx, i.tz].every((v) => typeof v === 'number')) return null;
    for (const j of s.jobs) if (!int(j.src) || !int(j.dst) || !int(j.n) || typeof j.wait !== 'number' || ![0, 1, 2].includes(j.phase)) return null;
    for (const f of s.flights) if (!isItem(f.item) || !int(f.from) || !int(f.to) || typeof f.at !== 'number') return null;
    for (const k in s.upgrades) if (!int(s.upgrades[k]) || s.upgrades[k]! < 0 || s.upgrades[k]! > 100) return null;
    return s;
  } catch { return null; }
}
function goodMachine(uid: number, m: Machine): boolean {
  return !!m && int(uid) && m.uid === uid && Object.hasOwn(MACHINES, m.def) && int(m.x) && int(m.y) && Math.abs(m.x) < 200 && Math.abs(m.y) < 200
    && [0, 1, 2, 3].includes(m.dir) && int(m.level) && m.level >= 1 && m.level <= 5 && typeof m.progress === 'number'
    && items(m.input) && items(m.output) && Array.isArray(m.belt) && m.belt.every((b) => isItem(b.item) && typeof b.t === 'number' && [0, 1, 2, 3].includes(b.from))
    && typeof m.status === 'string' && (m.link === null || int(m.link));
}

const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
const mix = (h: number, v: number): number => {
  f64[0] = v + 0; // -0 and 0 are the same
  h = Math.imul(h ^ u32[0]!, 0x01000193); h = Math.imul(h ^ (h >>> 15) ^ u32[1]!, 0x5bd1e995);
  return h ^ (h >>> 13);
};
const mixItem = (h: number, i: Item): number =>
  mix(mix(mix(h, i.id), i.value), (i.kind === 'paper' ? 1 : i.kind === 'form' ? 2 : 3) + i.refinements.length * 4 + (i.golden ? 64 : 0));
const mixText = (h: number, t: string): number => { for (let i = 0; i < t.length; i++) h = mix(h, t.charCodeAt(i)); return h; };

export function hashState(s: SimState): number {
  let h = 0x811c9dc5;
  for (const v of [s.tick, s.remaining, s.money, s.permits, s.chapter, s.mood, s.rng, s.nextId, s.crowd, s.shift, s.nextEvent, s.objectiveIndex, s.stats.served, s.stats.earned, s.flights.length, s.interns.length, s.ownedPermits.length, s.achievements.length, s.event ? s.event.remaining : -1]) h = mix(h, v);
  h = mixText(h, s.finale);
  let sum = 0;
  for (const k in s.upgrades) sum = (sum + mix(mixText(3, k), s.upgrades[k]!)) | 0;
  for (const m of s.machines.values()) {
    let g = mixText(mix(mix(mix(mix(mix(mix(7, m.uid), m.x), m.y), m.dir), m.level), m.progress), m.def);
    g = mix(g, m.link ?? -1);
    for (const i of m.input) g = mixItem(g, i);
    g = mix(g, 101);
    for (const i of m.output) g = mixItem(g, i);
    for (const b of m.belt) g = mix(mixItem(g, b.item), b.t);
    sum = (sum + g) | 0;
  }
  for (const p of s.players.values()) { let g = mix(mixText(11, p.id), p.online ? 1 : 0); for (const i of p.carry) g = mixItem(g, i); sum = (sum + g) | 0; }
  for (const n of s.interns) { let g = mix(mix(mix(13, n.uid), n.x), n.z); for (const i of n.carrying) g = mixItem(g, i); sum = (sum + g) | 0; }
  for (const f of s.flights) sum = (sum + mix(mixItem(17, f.item), f.at)) | 0;
  return mix(h, sum) >>> 0;
}
