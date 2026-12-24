/** Shared helpers of the simulation tests: seeded randomness, sandbox, item census, random players. */
import { expect } from 'vitest';
import { MACHINES } from '@/content/machines';
import { PERMITS } from '@/content/permits';
import { UPGRADES } from '@/content/upgrades';
import { footprint } from '@/shared/grid';
import { CHAPTER_END } from '@/shared/queuePath';
import { MACHINE_IDS, ZONES, type Command, type Dir, type Item, type ItemKind, type Machine, type MachineId, type Sim } from '@/shared/types';
import { createSim, type SimState } from '@/sim';
import { computeMods } from '@/sim/mods';
import { BELT_GAP } from '@/sim/tuning';

export type Rand = () => number;
export const rng = (seed: number): Rand => () => {
  seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const int = (r: Rand, n: number): number => Math.floor(r() * n);
export const pick = <T>(r: Rand, a: readonly T[]): T => a[int(r, a.length)]!;

export const st = (sim: Sim): SimState => sim.state as SimState;
export const run = (sim: Sim, seconds: number): void => { for (let i = 0; i < Math.round(seconds * 20); i++) sim.tick(0.05); };
export const ok = (sim: Sim, c: Command, who = 'local'): number => { const r = sim.apply(c, who); expect(r, JSON.stringify(c)).toMatchObject({ ok: true }); return r.ok ? r.uid ?? 0 : 0; };
export const find = (sim: Sim, def: MachineId): Machine => [...sim.state.machines.values()].find((m) => m.def === def)!;
export const carry = (sim: Sim, who = 'local'): Item[] => sim.state.players.get(who)!.carry;

/** New goods that keep the books straight. */
export function goods(s: SimState, n: number, kind: ItemKind = 'stamped', value = 1): Item[] {
  return Array.from({ length: n }, () => { s.tally.created++; return { id: s.nextId++, kind, value, refinements: [], golden: false }; });
}
/** An empty lot with money, no random events. */
export function sandbox(chapter = 5, seed = 1) {
  const sim = createSim(seed), s = st(sim); s.chapter = chapter; s.money = 1e12; s.nextEvent = 1e9;
  s.remaining = chapter > 1 ? CHAPTER_END[chapter - 2]! : 1_000_000;
  for (const m of [...s.machines.values()]) sim.dispatch({ type: 'demolish', uid: m.uid });
  const build = (def: MachineId, x: number, y: number, dir: Dir = 0) => ok(sim, { type: 'build', def, x, y, dir });
  return { sim, s, build, at: (uid: number) => s.machines.get(uid)! };
}

export function allItems(s: SimState): Item[] {
  const a: Item[] = [];
  for (const p of s.players.values()) a.push(...p.carry);
  for (const m of s.machines.values()) { a.push(...m.input, ...m.output); for (const b of m.belt) a.push(b.item); }
  for (const f of s.flights) a.push(f.item);
  for (const i of s.interns) a.push(...i.carrying);
  return a;
}
const REFINE_IDS: readonly MachineId[] = ['laminator', 'binder', 'goldSealer'];
/** Everything that must be true between any two ticks or commands. Throws with a readable reason. */
export function checkInvariants(s: SimState): void {
  const bad = (why: string): never => { throw new Error(`tick ${s.tick}: ${why}`); };
  const items = allItems(s), ids = new Set(items.map((i) => i.id));
  if (ids.size !== items.length) bad('duplicate item id');
  const books = s.tally.created - s.tally.consumed - s.tally.dropped;
  if (books !== items.length) bad(`books say ${books} items, found ${items.length}`);
  for (const i of items) if (!(i.value > 0) || !Number.isFinite(i.value) || i.id >= s.nextId || new Set(i.refinements).size !== i.refinements.length) bad(`item ${JSON.stringify(i)}`);
  if (s.form27 !== null && !ids.has(s.form27)) bad('27B is gone');
  const mods = computeMods(s);
  for (const m of s.machines.values()) {
    const d = MACHINES[m.def], name = `${m.def} ${m.uid}`;
    if (!(m.progress >= 0 && m.progress <= 1)) bad(`${name} progress ${m.progress}`);
    for (let i = 0; i < m.belt.length; i++) {
      const t = m.belt[i]!.t; if (!(t >= 0 && t <= 1)) bad(`${name} belt t ${t}`);
      if (i > 0 && m.belt[i - 1]!.t - t < BELT_GAP - 1e-9) bad(`${name} gap ${m.belt[i - 1]!.t - t}`);
    }
    const capIn = Math.floor(d.bufferIn * mods.buffer), capOut = Math.floor(d.bufferOut * mods.buffer) * (m.def === 'storage' ? m.level : 1);
    // The last unit of work may yield a double print, or all copies at once.
    const extra = m.def === 'copier' ? mods.copyCount - 1 : d.category === 'print' ? (d.manual ? m.level + mods.handBatch : 1) : 0;
    if (m.input.length > capIn) bad(`${name} input ${m.input.length}/${capIn}`);
    if (m.output.length > capOut + extra) bad(`${name} output ${m.output.length}/${capOut}+${extra}`);
    if (m.link !== null && !s.machines.has(m.link)) bad(`${name} dangling link`);
  }
  for (const [k, v] of Object.entries({ ...s.stats, ...s.rates, money: s.money, remaining: s.remaining, permits: s.permits, mood: s.mood }))
    if (!(v >= 0) || !Number.isFinite(v)) bad(`${k} = ${v}`);
  if (s.mood > 100 || !Number.isFinite(s.crowd)) bad(`mood ${s.mood} crowd ${s.crowd}`);
  for (const p of s.players.values()) if (p.carry.length > s.player.carryMax) bad(`${p.id} carries ${p.carry.length}/${s.player.carryMax}`);
  if (s.interns.length !== s.jobs.length) bad('interns without jobs');
}
/** The promises kept by the engine must equal the flights and hauls they stand for. */
export function checkPromises(sim: Sim): void {
  const s = st(sim), nodes = (sim as unknown as { lay: { nodes: Map<number, { inc: number; claimed: number }> } }).lay.nodes;
  const inc = new Map<number, number>(), claimed = new Map<number, number>(), add = (m: Map<number, number>, k: number, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const f of s.flights) add(inc, f.to, 1);
  for (const j of s.jobs) { if (j.phase > 0) add(inc, j.dst, j.n); if (j.phase === 1) add(claimed, j.src, j.n); }
  for (const [uid, n] of nodes) if (n.inc !== (inc.get(uid) ?? 0) || n.claimed !== (claimed.get(uid) ?? 0)) throw new Error(`tick ${s.tick}: machine ${uid} promised ${n.inc}/${n.claimed}, real ${inc.get(uid) ?? 0}/${claimed.get(uid) ?? 0}`);
}

// ---------- random players ----------
type Part = { def: MachineId; x: number; y: number; dir: Dir };
const mid = (def: MachineId) => Math.floor((MACHINES[def].w - 1) / 2);
/** A production line running north along column x, starting at row y. */
export function planLine(r: Rand, chapter: number, x: number, y: number): Part[] {
  const from = (...ids: MachineId[]) => pick(r, ids.filter((d) => MACHINES[d].chapter <= chapter));
  const parts: Part[] = [], put = (def: MachineId) => { y -= MACHINES[def].h; parts.push({ def, x: x - mid(def), y: y + 1, dir: 0 }); };
  const belts = () => { for (let i = 1 + int(r, 2); i > 0; i--) put(chapter >= 4 && r() < 0.5 ? 'fastBelt' : 'belt'); };
  put(from('paperTree', 'paperTree', 'paperMill', 'pulpPlant')); belts();
  put(from('printer', 'printer', 'rotaryPress')); belts();
  if (chapter >= 4 && r() < 0.3) { put('copier'); belts(); }
  put(from('stampBot', 'stampBot', 'stampHammer', 'stampCarousel')); belts();
  if (chapter >= 3 && r() < 0.6) { put(from(...REFINE_IDS)); belts(); }
  put(from('counter', 'counter', 'doubleCounter', 'driveIn', 'megaCounter'));
  return parts;
}
/** Awkward belt work: loops, splitters into dead ends, three-way mergers, tunnels. */
function planOddity(r: Rand, chapter: number, x: number, y: number): Part[] {
  const p = (def: MachineId, dx: number, dy: number, dir: Dir): Part => ({ def, x: x + dx, y: y + dy, dir });
  const loop = [p('belt', 0, 0, 1), p('belt', 1, 0, 2), p('belt', 1, 1, 3), p('belt', 0, 1, 0), p('storage', -2, 0, 1), p('paperTree', -4, 0, 1)];
  const split = [p('splitter', 0, 0, 0), p('belt', -1, 0, 3), p('belt', 0, -1, 0), p('storage', 1, 0, 1), p('belt', 0, 1, 0), p('paperTree', 0, 2, 0)];
  const merge = [p('merger', 0, 0, 0), p('storage', 0, 1, 0), p('belt', -1, 0, 1), p('belt', 1, 0, 3), p('paperTree', -3, 0, 1), p('paperTree', 2, 0, 3), p('belt', 0, -1, 0)];
  const tunnel = [p('storage', 0, 1, 0), p('tunnel', 0, 0, 0), p('tunnel', 0, -4, 0), p('belt', 0, -5, 1), p('belt', 0, -2, 1)];
  const post = [p('tubeMail', 0, 0, 0), p('paperTree', 0, 1, 0), p('tubeMail', 5, 0, 0), p('storage', 5, -1, 0), p('fileFurnace', 1, 0, 0)];
  const shot = [p('formCannon', 0, 0, 0), p('paperTree', 0, 2, 0), p('storage', 4, 0, 0), p('formCannon', 7, 0, 0)];
  return pick(r, chapter >= 4 ? [loop, split, merge, tunnel, post, shot, post, shot] : chapter >= 3 ? [loop, split, merge, tunnel] : [loop, split, merge]);
}
const JUNK: readonly unknown[] = [undefined, null, NaN, Infinity, -Infinity, -1, 0, 0.5, 1e300, 2 ** 53, '', '1', '__proto__', 'constructor', 'toString', {}, [], true];

/** Decides what a player does next. Looks only at the state and its own random stream. */
export class Player {
  private todo: Command[] = [];
  constructor(private r: Rand, private limit = 220) {}
  next(sim: Sim, who: string): Command {
    const r = this.r, s = st(sim), roll = r(), all = [...s.machines.values()];
    if (this.todo.length && r() < 0.6) return this.todo.shift()!;
    const any = (f: (m: Machine) => boolean): number => { const a = all.filter(f); return a.length ? pick(r, a).uid : -1; };
    const zone = pick(r, ZONES.filter((z) => z.chapter <= s.chapter)), x = zone.x0 + int(r, zone.x1 - zone.x0), y = zone.y0 + int(r, zone.y1 - zone.y0), dir = int(r, 4) as Dir;
    if (s.finale !== 'none' && r() < 0.4) return this.finale(s, who);
    const jam = all.find((m) => m.status === 'jammed'); if (jam && r() < 0.02) return { type: 'fix', uid: jam.uid };
    // Building and tearing down in bursts, quiet work in between, so that lines get to run.
    const calm = s.tick % 1600 > 500;
    if (all.length > this.limit && r() < 0.5) return { type: 'demolish', uid: pick(r, all).uid };
    if (calm && roll < 0.24 && r() < 0.93) return { type: 'shove' };
    const lone = r() < 0.2 ? all.find((m) => m.link === null && (m.def === 'tubeMail' || m.def === 'formCannon')) : undefined;
    if (lone) return { type: 'link', uid: lone.uid, to: any((m) => m !== lone && (lone.def === 'tubeMail' ? m.def === 'tubeMail' : m.def === 'storage' || m.def === 'formCannon' || !!MACHINES[m.def].consumes)) };
    if (roll < 0.07) {
      if (!this.todo.length && s.chapter > 1) {
        const parts = r() < 0.6 ? planLine(r, s.chapter, x, Math.min(17, y + 12)) : planOddity(r, s.chapter, x, y);
        this.todo = parts.map((q) => ({ type: 'build', ...q }));
        const power = pick(r, (['hamsterWheel', 'windmill', 'fileFurnace', 'internOffice', 'rope', 'peopleCannon'] as const).filter((d) => MACHINES[d].chapter <= s.chapter));
        this.todo.push({ type: 'build', def: power, x, y, dir });
      }
      return { type: 'shove' };
    }
    if (roll < 0.09) return { type: 'build', def: pick(r, MACHINE_IDS.filter((d) => MACHINES[d].chapter <= s.chapter + (r() < 0.1 ? 1 : 0))), x, y, dir };
    if (roll < 0.11) return { type: 'build', def: pick(r, ['belt', 'splitter', 'merger', 'fastBelt', 'tunnel'] as const), ...this.over(all, x, y), dir };
    if (roll < 0.12) return { type: 'demolish', uid: any((m) => r() < 0.3 || m.input.length + m.output.length > 0 || m.def === 'internOffice') };
    if (roll < 0.14) { const uid = any(() => true); return { type: 'move', uid, x: r() < 0.5 ? x : (s.machines.get(uid)?.x ?? 0) + int(r, 3) - 1, y: r() < 0.5 ? y : s.machines.get(uid)?.y ?? 0, dir }; }
    if (roll < 0.18) {
      const uid = any((m) => m.def === 'tubeMail' || m.def === 'formCannon' || m.def === 'tunnel'), def = s.machines.get(uid)?.def;
      return { type: 'link', uid, to: r() < 0.1 ? uid : def === 'formCannon' ? any((m) => !!MACHINES[m.def].consumes || m.def === 'storage') : any((m) => m.def === def) };
    }
    if (roll < 0.28) return { type: 'levelUp', uid: any(() => true) };
    if (roll < 0.45) return { type: 'take', uid: any((m) => m.output.length > 0 || m.belt.length > 0), max: 1 + int(r, 12) };
    if (roll < 0.62) {
      const hand = s.players.get(who)?.carry[0]?.kind;
      return { type: 'put', uid: any((m) => MACHINES[m.def].consumes === hand || (r() < 0.2 && MACHINES[m.def].category === 'transport')), max: 1 + int(r, 12) };
    }
    if (roll < 0.76) return { type: 'operate', uid: any((m) => MACHINES[m.def].manual), grade: pick(r, ['miss', 'ok', 'perfect'] as const) };
    if (roll < 0.78) return { type: 'fix', uid: any((m) => m.status === 'jammed') };
    if (roll < 0.82) return { type: 'throwHit', people: 1 };
    if (roll < 0.835) return { type: 'dropCarry' };
    if (roll < 0.855) return { type: 'give', to: pick(r, [...s.players.keys()]), max: 1 + int(r, 9) };
    if (roll < 0.86) return { type: 'leave' };
    if (roll < 0.88) return { type: 'join', name: `Clerk ${int(r, 9)}`, color: int(r, 0xffffff) };
    if (roll < 0.89) return { type: 'eventAction' };
    if (roll < 0.925) return { type: 'buyUpgrade', id: pick(r, UPGRADES).id };
    if (roll < 0.94) return { type: 'buyPermit', id: pick(r, PERMITS).id };
    if (roll < 0.965) return { type: 'finaleAction', grade: pick(r, ['miss', 'ok', 'perfect', undefined] as const) };
    if (roll < 0.97) return { type: 'newShift' };
    return this.garbage(sim);
  }
  /** Carries 27B one step further, wherever it is. */
  private finale(s: SimState, who: string): Command {
    const mine = s.players.get(who)?.carry.find((i) => i.id === s.form27), at = [...s.machines.values()], first = (def: MachineId) => at.find((m) => m.def === def)?.uid ?? -1;
    if (s.finale === 'done') return { type: 'newShift' };
    if (mine) return s.finale === 'need27B' ? { type: 'put', uid: first('handPress'), max: 99 } : { type: 'finaleAction', grade: 'ok' };
    const spot = at.find((m) => m.output.some((i) => i.id === s.form27)); if (spot) return { type: 'take', uid: spot.uid, max: 99 };
    return s.form27 === null || this.r() < 0.3 ? { type: 'finaleAction' } : { type: 'operate', uid: first('handPress'), grade: 'ok' };
  }
  private over(all: Machine[], x: number, y: number): { x: number; y: number } {
    const belts = all.filter((m) => MACHINES[m.def].category === 'transport' && MACHINES[m.def].w === 1); return belts.length && this.r() < 0.7 ? pick(this.r, belts) : { x, y };
  }
  /** A real command with one field ruined, or no command at all. */
  garbage(sim: Sim): Command {
    const r = this.r, c = { ...pick(r, samples(sim)) } as Record<string, unknown>, keys = Object.keys(c);
    if (r() < 0.1) return pick(r, JUNK) as Command;
    c[pick(r, keys)] = pick(r, JUNK); return c as unknown as Command;
  }
}
/** One plausible command of every type. */
export function samples(sim: Sim): Command[] {
  const uid = sim.state.machines.keys().next().value ?? 1;
  return [
    { type: 'build', def: 'wasteBin', x: 0, y: 8, dir: 0 }, { type: 'demolish', uid }, { type: 'move', uid, x: 1, y: 9, dir: 1 }, { type: 'link', uid, to: uid },
    { type: 'levelUp', uid }, { type: 'take', uid, max: 2 }, { type: 'put', uid, max: 2 }, { type: 'operate', uid, grade: 'ok' }, { type: 'fix', uid },
    { type: 'throwHit', people: 1 }, { type: 'dropCarry' }, { type: 'give', to: 'p-anna', max: 1 }, { type: 'join', name: 'X', color: 1 }, { type: 'leave' }, { type: 'shove' },
    { type: 'eventAction' }, { type: 'buyUpgrade', id: 'pockets' }, { type: 'buyPermit', id: 'hallRunning' }, { type: 'finaleAction', grade: 'ok' }, { type: 'newShift' },
  ];
}
export { JUNK, footprint };
/** ok, reason and count; the uid only exists after building. */
export const verdict = (r: { ok: boolean; reason?: string; count?: number }): string => `${r.ok} ${r.reason ?? ''} ${r.count ?? ''}`;
