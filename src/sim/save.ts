import { MACHINES } from '@/content/machines';
import { UPGRADE_BY_ID } from '@/content/upgrades';
import { footprint } from '@/shared/grid';
import { TOTAL_PEOPLE, type Item, type Machine } from '@/shared/types';
import { key, linkable, roleOf } from './layout';
import type { SimState } from './state';
import { BELT_GAP, EVENT_CHAPTER, MAX_LEVEL } from './tuning';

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
/** Everything is finite already (see clean); the bounds keep sums from ever overflowing. */
const num = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;
const count = (v: unknown, max = 1e30): v is number => num(v, 0, max);
const isItem = (i: Item): boolean => !!i && int(i.id) && (i.kind === 'paper' || i.kind === 'form' || i.kind === 'stamped')
  && count(i.value, 1e12) && typeof i.golden === 'boolean' && Array.isArray(i.refinements) && i.refinements.every((r) => REFINED.has(r));
const items = (a: Item[]): boolean => Array.isArray(a) && a.length <= 5000 && a.every(isItem);
const texts = (a: unknown): boolean => Array.isArray(a) && a.every((e) => typeof e === 'string');
const counts = (o: unknown): boolean => !!o && typeof o === 'object' && Object.values(o).every((v) => count(v));
const spot = (p: { x: number; z: number }): boolean => num(p.x, -1e4, 1e4) && num(p.z, -1e4, 1e4);
const REFINED: ReadonlySet<unknown> = new Set(['laminated', 'bound', 'sealed']);
const STATUS: ReadonlySet<unknown> = new Set(['ok', 'idle', 'noInput', 'outputBlocked', 'noPower', 'noPeople', 'jammed']);
const FINALE: ReadonlySet<unknown> = new Set(['none', 'need27B', 'stamp27B', 'handOver', 'ending', 'done']);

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
    // fields that came later: older saves simply start counting now
    o.touched ??= [];
    if (o.tally && typeof o.tally === 'object') { const t = o.tally as Record<string, unknown>; t.belted ??= 0; t.handsFree ??= 0; }
    if (!sameShape(o, fresh as unknown as Record<string, unknown>, true)) return null;
    const s = o as unknown as SimState;
    return goodNumbers(s) && goodFactory(s) && goodPeople(s) && goodItems(s) ? s : null;
  } catch { return null; }
}
function goodNumbers(s: SimState): boolean {
  if (![s.tick, s.rng, s.nextId, s.chapter, s.shift, s.permits, s.objectiveIndex, s.milestone, s.inspectorPermits].every(int)) return false;
  if (!count(s.tick, 1e12) || !num(s.nextId, 1, 1e14) || !num(s.chapter, 1, 6) || !count(s.shift, 1000) || !count(s.permits, 1e6)) return false;
  if (!count(s.objectiveIndex) || !count(s.milestone) || !count(s.inspectorPermits) || !count(s.time)) return false;
  if (!num(s.money, -1, 1e30) || !count(s.remaining, TOTAL_PEOPLE) || !count(s.mood, 100) || !num(s.crowd, -1e30, 1e30) || !num(s.nextEvent, -1e12, 1e12)) return false;
  if (!int(s.finaleTicks) || !count(s.finaleTicks) || !count(s.avgValue, 1e12) || !count(s.batch.people, 1e15) || !count(s.batch.money, 1e15)) return false;
  const { operated, servedBy, refined, events, ...plain } = s.tally;
  if (![s.stats, s.rates, s.buffs, operated, servedBy, refined, events, plain].every(counts)) return false;
  if (!(['laminated', 'bound', 'sealed'] as const).every((r) => count(refined[r]))) return false;
  if (s.touched.length > 5000 || !s.touched.every(int)) return false;
  if (!texts(s.ownedPermits) || !texts(s.achievements)) return false;
  for (const id in s.upgrades) {
    if (!int(s.upgrades[id]) || s.upgrades[id]! < 0) return false;
    const max = UPGRADE_BY_ID.get(id)?.maxLevel; if (max !== undefined && s.upgrades[id]! > max) s.upgrades[id] = max;
  }
  const e = s.event, g = s.objective;
  if (e !== null && !(Object.hasOwn(EVENT_CHAPTER, e.id) && num(e.remaining, -1, 1e4) && count(e.duration, 1e4) && spot(e) && typeof e.done === 'boolean')) return false;
  if (g !== null && !(typeof g.id === 'string' && count(g.current) && count(g.target) && (g.marker === null || spot(g.marker)))) return false;
  return s.eventMachine === null || int(s.eventMachine);
}
function goodFactory(s: SimState): boolean {
  const used = new Set<number>();
  if (s.extra.size !== s.machines.size) return false;
  for (const [uid, m] of s.machines) {
    const x = s.extra.get(uid); if (!goodMachine(uid, m) || !x) return false;
    if (!count(x.paid) || !count(x.jam, 1e4) || !count(x.starve, 1e4) || !int(x.rr) || x.rr < 0 || !Array.isArray(x.want) || x.want.length !== 4 || !x.want.every(int)) return false;
    if (!goodLink(m, m.link === null ? null : s.machines.get(m.link))) return false;
    const f = footprint(MACHINES[m.def], m.dir);
    for (let i = 0; i < f.w; i++) for (let j = 0; j < f.h; j++) { const k = key(m.x + i, m.y + j); if (used.has(k)) return false; used.add(k); }
  }
  return true;
}
function goodMachine(uid: number, m: Machine): boolean {
  if (!m || !int(uid) || m.uid !== uid || !Object.hasOwn(MACHINES, m.def) || !int(m.x) || !int(m.y) || Math.abs(m.x) > 200 || Math.abs(m.y) > 200) return false;
  if (![0, 1, 2, 3].includes(m.dir) || !int(m.level) || !num(m.level, 1, MAX_LEVEL) || !num(m.progress, 0, 1) || !STATUS.has(m.status)) return false;
  if (!items(m.input) || !items(m.output) || !Array.isArray(m.belt)) return false;
  const belt = roleOf(MACHINES[m.def]) === 'belt';
  if (belt ? m.input.length + m.output.length > 0 : m.belt.length > 0) return false;
  return m.belt.every((b, i) => !!b && isItem(b.item) && count(b.t, 1) && [0, 1, 2, 3].includes(b.from) && (i === 0 || m.belt[i - 1]!.t - b.t > BELT_GAP - 1e-6));
}
/** `to` is undefined when the partner does not exist. */
function goodLink(m: Machine, to: Machine | null | undefined): boolean {
  if (to === null) return true;
  return !!to && to !== m && linkable(m, to) && (m.def !== 'tunnel' || to.link === m.uid);
}
function goodPeople(s: SimState): boolean {
  if (s.players.size > 64 || s.clocks.size !== s.players.size || s.interns.length !== s.jobs.length || s.interns.length > 5000) return false;
  for (const [id, p] of s.players) {
    if (!p || p.id !== id || typeof id !== 'string' || !id || id.length > 40 || typeof p.name !== 'string' || !int(p.color) || typeof p.online !== 'boolean' || !items(p.carry)) return false;
    const c = s.clocks.get(id); // a clock far ahead would lock the player out
    if (!c || !int(c.op) || !int(c.shove) || c.op > s.tick + 2000 || c.shove > s.tick + 2000) return false;
  }
  for (const i of s.interns) if (!i || !int(i.uid) || !int(i.home) || !items(i.carrying) || !spot(i) || !spot({ x: i.tx, z: i.tz })) return false;
  for (const j of s.jobs) if (!j || !int(j.src) || !int(j.dst) || !int(j.n) || !count(j.n, 5000) || !num(j.wait, -10, 1000) || ![0, 1, 2].includes(j.phase)) return false;
  for (const f of s.flights) {
    const to = f && s.machines.get(f.to), role = to && roleOf(MACHINES[to.def]);
    if (!f || !to || !isItem(f.item) || !int(f.from) || !int(f.at) || f.at > s.tick + 2000) return false;
    if (!MACHINES[to.def].consumes && role !== 'tube' && role !== 'storage' && role !== 'cannon') return false;
  }
  return true;
}
/** Every id exists once and lies below nextId; 27B is where the finale says it is. */
function goodItems(s: SimState): boolean {
  const ids = new Set<number>(); let n = 0;
  const see = (id: number) => { ids.add(id); n++; return id > 0 && id < s.nextId; };
  const all = (a: Item[]) => a.every((i) => see(i.id));
  for (const m of s.machines.values()) if (!see(m.uid) || !all(m.input) || !all(m.output) || !m.belt.every((b) => see(b.item.id))) return false;
  for (const p of s.players.values()) if (!all(p.carry)) return false;
  for (const i of s.interns) if (!see(i.uid) || !all(i.carrying)) return false;
  if (!s.flights.every((f) => see(f.item.id)) || ids.size !== n || !FINALE.has(s.finale)) return false;
  if (s.form27 !== null) return ids.has(s.form27) && !s.machines.has(s.form27) && !s.interns.some((i) => i.uid === s.form27);
  return s.finale !== 'stamp27B';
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
  for (const v of [s.tick, s.remaining, s.money, s.permits, s.chapter, s.mood, s.rng, s.nextId, s.crowd, s.shift, s.nextEvent, s.objectiveIndex, s.finaleTicks, s.stats.served, s.stats.earned, s.flights.length, s.interns.length, s.ownedPermits.length, s.achievements.length, s.event ? s.event.remaining : -1]) h = mix(h, v);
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
