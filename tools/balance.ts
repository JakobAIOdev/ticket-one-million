/**
 * Headless bots play the whole game with human limits and report how it went.
 * Usage: npm run balance [-- players=1 seeds=3 verbose saves=<folder>]
 * With `saves`, the first seed writes a real save at the start of chapters 3 to 6 and one shortly before the finale.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { COUNTER_COVER, MACHINES } from '../src/content/machines';
import { UPGRADES } from '../src/content/upgrades';
import { PERMITS } from '../src/content/permits';
import { centerOf } from '../src/shared/grid';
import { MACHINE_IDS, SIM_DT, ZONES, type Dir, type Command, type CommandResult, type MachineId, type Sim } from '../src/shared/types';
import { createSim, FINALE_POS, type SimState } from '../src/sim';
import { CASE_COVER, caseCover, FLOW_DISTANCE } from '../src/sim/tuning';
import { computeMods } from '../src/sim/mods';
import { estimate, type Estimate, type LinePlan, type Part, type World } from './balance-model';

const arg = (k: string, d: number): number => { const a = process.argv.find((v) => v.startsWith(`${k}=`)); return a ? Number(a.slice(k.length + 1)) : d; };
const VERBOSE = process.argv.includes('verbose');

/** Human limits. All times in seconds. */
export const HUMAN = {
  place: 1.6, belt: 0.45, level: 1.2, menu: 3.5, read: 6, think: 3,
  /** Chance of a perfect stamp, a plain one; the rest misses. */
  perfect: 0.55, okay: 0.4,
  /** Reaction to events, and how many are answered at all. */
  notice: 5, answer: 0.7,
  /** Purchases are ranked with this much random error (+/-). */
  misjudge: 0.45,
  /** Nobody saves up longer than this for one thing. */
  patience: 75,
  /** Share of time spent looking around, jumping, throwing things at people. */
  play: 0.12,
};
/** `uids` holds the machines in the order goods pass them, machines side by side next to each other; `routing` the splitters and mergers. */
type Line = { col: number; south: number; uids: number[]; belts: number[]; routing: number[]; slot: number[]; copySlot: number | null };
/** A big counter fed by tube mail: receiver, shelf, counter. */
type Hub = { tube: number; counter: number; shelf: number };
type Stage = { def: MachineId; n: 1 | 3 };
interface Candidate { key: string; cost: number; gain: number; run: (a: Agent) => Generator<number, void> }
interface Agent { id: string; x: number; z: number; wake: number; co: Generator<number, void> }
export interface Result { chapters: number[]; done: number; first: number; longestGap: number; gapAt: number; gaps: number[]; spend: Record<string, number>; buys: number; upgrades: number; machines: number; peakItems: number; ms: number; stats: SimState['stats']; permits: number; achievements: number; servedBy: Record<string, number>; owned: string[] }

/** `onSave` receives a save at the start of every chapter and just before the last people are served. */
export function play(seed: number, players = 1, limitHours = 6, onSave?: (name: string, json: string) => void): Result {
  const sim: Sim = createSim(seed), s = () => sim.state as SimState, t0 = Date.now();
  let r = seed * 7919 + 13; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  const lines: Line[] = [], hubs: Hub[] = [], spend: Record<string, number> = {}, chapters: number[] = [], buys: number[] = [], busy = new Set<string>(), seen = new Set<string>();
  let peakItems = 0, handWork = 0;
  sim.on('chapter', () => { chapters.push(s().time / 60); buys.push(s().time); });
  const log = (...a: unknown[]) => { if (VERBOSE) { const e = estimate(world()); console.log(`${(s().time / 60).toFixed(1).padStart(6)}m ch${s().chapter} left ${Math.round(s().remaining)} G${Math.round(s().money)} | ${s().rates.peoplePerSec.toFixed(1)}/s (est ${e.people.toFixed(1)}) flow ${e.flow.toFixed(0)} pow ${e.power.toFixed(2)} mood ${s().mood.toFixed(0)} |`, ...a); } };
  const part = (uid: number): Part => { const m = s().machines.get(uid)!; return { def: m.def, level: m.level }; };
  const plan = (l: Line): LinePlan => ({ parts: l.uids.map(part), n: l.belts.length, belt: l.belts.length ? l.belts.map(part).reduce((a, b) => (a.def === 'belt' && b.def === 'fastBelt') || (a.def === b.def && a.level < b.level) ? a : b) : { def: 'belt', level: 1 } });
  const world = (): World => {
    // In co-op somebody else may have pulled down a piece in the meantime.
    const there = (u: number) => s().machines.has(u);
    for (const l of lines) if (!l.uids.every(there) || !l.belts.every(there)) { l.uids = l.uids.filter(there); l.belts = l.belts.filter(there); }
    for (let i = lines.length - 1; i >= 0; i--) if (!lines[i]!.uids.length) lines.splice(i, 1);
    for (let i = hubs.length - 1; i >= 0; i--) if (!there(hubs[i]!.counter)) hubs.splice(i, 1);
    const inLine = new Set([...lines.flatMap((l) => [...l.uids, ...l.belts, ...l.routing]), ...hubs.map((h) => h.counter)]);
    return { mods: computeMods(s()), lines: lines.map(plan), hubs: hubs.map((h) => part(h.counter)), aux: [...s().machines.values()].filter((m) => !inLine.has(m.uid) && !MACHINES[m.def].manual && m.def !== 'foldingTable').map((m) => part(m.uid)), chapter: s().chapter, remaining: s().remaining, hand: handWork > 0 ? handShare() * handRate(computeMods(s())) : 0, interns: s().interns.length };
  };
  const find = (def: MachineId) => { for (const m of s().machines.values()) if (m.def === def) return m; return undefined; };
  /** Once there is a factory to look after, hands are free only part of the time. */
  const handShare = (): number => (s().chapter === 1 ? 1 : 0.35);
  /** People per second one pair of hands manages with the four hand tools. */
  const handRate = (m: ReturnType<typeof computeMods>): number => {
    const lvl = (d: MachineId) => (find(d)?.level ?? 1) + m.handBatch, b = Math.min(m.carryMax, 8 * m.buffer), ops = (c: number, d: MachineId) => (Math.ceil(b / lvl(d)) * c) / m.stampSpeed;
    const time = 26 / m.walkSpeed + 3 + (m.autoBin || find('paperTree') ? 0 : ops(2, 'wasteBin')) + (m.autoPress ? 0 : ops(1.5, 'handPress')) + ops(1.2, 'stampDesk');
    return (b / time) * m.handValue * (0.4 + 0.55 * m.perfectBonus) * m.peoplePerForm * caseCover(s().chapter, s().remaining);
  };

  // ---------- body ----------
  const cmd = (a: Agent, c: Command): CommandResult => sim.apply(c, a.id);
  function* walk(a: Agent, x: number, z: number, reach = 2.6): Generator<number, void> {
    const d = Math.hypot(x - a.x, z - a.z); if (d <= reach) return;
    const k = (d - reach) / d; a.x += (x - a.x) * k; a.z += (z - a.z) * k; yield (d - reach) / (s().player.walkSpeed * 0.9) + 0.2;
  }
  function* walkTo(a: Agent, uid: number): Generator<number, void> { const m = s().machines.get(uid); if (m) { const c = centerOf(MACHINES[m.def], m.x, m.y, m.dir); yield* walk(a, c.x, c.z); } }
  function* read(what: string): Generator<number, void> { if (!seen.has(what)) { seen.add(what); yield HUMAN.read * (0.6 + rnd() * 0.8); } }
  const pay = (key: string, money: number) => { spend[key] = (spend[key] ?? 0) + money; };
  function* place(a: Agent, def: MachineId, x: number, y: number, dir: Dir = 0): Generator<number, number> {
    yield* read(def); const c = centerOf(MACHINES[def], x, y, dir); yield* walk(a, c.x, c.z, 6);
    const old = s().money, res = cmd(a, { type: 'build', def, x, y, dir }); if (!res.ok) { log('cannot build', def, x, y, res.reason); return 0; }
    pay(def, old - s().money); if (def !== 'belt' && def !== 'fastBelt') buys.push(s().time);
    yield def === 'belt' || def === 'fastBelt' ? HUMAN.belt : HUMAN.place * (0.7 + rnd() * 0.6); return res.uid!;
  }

  // ---------- layout ----------
  /** x offset so that the machine's input (or output) port sits on the line's column. */
  const shift = (def: MachineId): number => (MACHINES[def].inputs[0] ?? MACHINES[def].outputs[0])!.dx;
  interface Spot { def: MachineId; dx: number; dy: number; dir: Dir }
  interface Template { parts: Spot[]; belts: Spot[]; routing: Spot[]; slot: number[]; copy: number; h: number; l: number; r: number }
  const REFINERS: readonly MachineId[] = ['laminator', 'binder', 'goldSealer'];
  /** Straight line going north. Three of a kind stand side by side: a splitter shares the goods out, a merger collects them. */
  function template(stages: Stage[]): Template {
    let y = 0, l = 0, rr = 1, copy = 0; const parts: Spot[] = [], belts: Spot[] = [], routing: Spot[] = [], slot: number[] = [], belt: MachineId = s().chapter >= 4 ? 'fastBelt' : 'belt';
    const lay = (def: MachineId, dx: number, dir: Dir = 0) => belts.push({ def, dx, dy: y, dir });
    for (const { def, n } of stages) {
      const d = MACHINES[def], port = shift(def), cols = n === 3 ? [-d.w, 0, d.w] : [0];
      if (n === 3 && d.inputs.length) { y--; routing.push({ def: 'splitter', dx: 0, dy: y, dir: 0 }); for (let i = 1; i <= d.w; i++) { lay(belt, -i, i === d.w ? 0 : 3); lay(belt, i, i === d.w ? 0 : 1); } }
      y -= d.h; for (const c of cols) { parts.push({ def, dx: c - port, dy: y, dir: 0 }); l = Math.max(l, port - c); rr = Math.max(rr, c + d.w - port); }
      if (n === 3) { y--; routing.push({ def: 'merger', dx: 0, dy: y, dir: 0 }); for (let i = 1; i <= d.w; i++) { lay(belt, -i, 1); lay(belt, i, 3); } }
      const gap = d.category === 'paper' || d.category === 'print' ? 1 : d.id === 'stampDesk' ? 1 : d.category === 'stamp' ? 6 - stages.filter((p) => REFINERS.includes(p.def)).length * 2 : 0;
      for (let i = 0; i < gap; i++) { y--; lay(belt, 0); if (d.category === 'stamp') slot.push(y); if (d.category === 'print') copy = y; }
    }
    return { parts, belts, routing, slot, copy, h: -y, l, r: Math.max(rr, 2) };
  }
  const free = (x0: number, y0: number, x1: number, y1: number): boolean => { for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) if (sim.machineAt(x, y) || reserved.has(x * 1000 + y)) return false; return true; };
  const reserved = new Set<number>(); let nextClear = 0, nextShot = 0;
  /** The best new line, thought through again only every few seconds. */
  let idea: { best: { score: number; stages: Stage[] } | null; until: number; chapter: number; goal: MachineId | undefined } = { best: null, until: 0, chapter: 0, goal: undefined };
  function lineSpot(tp: Template): { col: number; south: number } | null {
    const zones = ZONES.filter((z) => z.chapter <= s().chapter), x0 = Math.min(...zones.map((z) => z.x0)), x1 = Math.max(...zones.map((z) => z.x1)), y0 = Math.min(...zones.map((z) => z.y0));
    for (let south = 18; south - tp.h >= y0; south -= 2) for (let k = 0; k < x1 - x0; k++) {
      const col = k % 2 ? -((k + 1) >> 1) : k >> 1; if (!free(col - tp.l, south - tp.h, col + tp.r + 1, south)) continue;
      if ([...tp.parts, ...tp.belts].every((q) => sim.canBuild(q.def, col + q.dx, south + q.dy, 0).ok)) return { col, south };
    }
    return null;
  }
  /** Where a new line would cost the least old production, if whole old lines are cleared away for it. */
  function clearSpot(tp: Template): { col: number; south: number; old: Line[] } | null {
    const owner = new Map<number, Line>(), output = new Map<Line, number>(), w = world();
    for (const l of lines) { for (const u of [...l.uids, ...l.belts, ...l.routing]) owner.set(u, l); output.set(l, estimate({ ...w, lines: [plan(l)], hand: 0 }).goods); }
    let best: { col: number; south: number; old: Line[] } | null = null, least = Infinity;
    const zones = ZONES.filter((z) => z.chapter <= s().chapter), z = zones[zones.length - 1]!;
    for (let south = 18; south - tp.h >= z.y0; south -= 2) scan: for (let col = z.x0 + tp.l; col + tp.r < z.x1; col++) {
      const old = new Set<Line>(); let sum = 0;
      for (let x = col - tp.l; x <= col + tp.r; x++) for (let y = south - tp.h; y < south; y++) {
        if (reserved.has(x * 1000 + y) || !zones.some((q) => x >= q.x0 && x < q.x1 && y >= q.y0 && y < q.y1)) continue scan;
        const m = sim.machineAt(x, y); if (!m) continue; const l = owner.get(m.uid); if (!l) continue scan;
        if (!old.has(l)) { old.add(l); sum += output.get(l)!; if (sum >= least) continue scan; }
      }
      least = sum; best = { col, south, old: [...old] };
    }
    return best;
  }
  /** Room for a free-standing block. */
  function blockSpot(w: number, h: number): { x: number; y: number } | null {
    const z = ZONES.filter((q) => q.chapter <= s().chapter).pop()!;
    for (let y = z.y0; y + h <= 18; y++) for (let x = z.x0; x + w <= z.x1; x++) if (free(x, y, x + w, y + h) && sim.canBuild('belt', x, y, 0).ok && sim.canBuild('belt', x + w - 1, y + h - 1, 0).ok && sim.canBuild('belt', x, y + h - 1, 0).ok) return { x, y };
    return null;
  }
  function auxSpot(def: MachineId): { x: number; y: number } | null {
    const d = MACHINES[def], zones = ZONES.filter((z) => z.chapter <= s().chapter), x0 = Math.min(...zones.map((z) => z.x0)), x1 = Math.max(...zones.map((z) => z.x1)), y0 = Math.min(...zones.map((z) => z.y0));
    for (let y = y0; y + d.h <= 18; y++) for (let k = 0; k < x1 - x0; k++) { const x = k % 2 ? x1 - d.w - (k >> 1) : x0 + (k >> 1); if (sim.canBuild(def, x, y, 0).ok && free(x, y, x + d.w, y + d.h)) return { x, y }; }
    return null;
  }

  // ---------- ideas ----------
  const refundOf = (uid: number): number => (s().extra.get(uid)?.paid ?? 0) * Math.min(1, computeMods(s()).refund);
  /** Links the tube at the end of a line to the hub with the fewest lines. */
  function connect(a: Agent, l: Line): void {
    const load = (h: Hub) => { let n = 0; for (const m of s().machines.values()) if (m.link === h.tube) n++; return n / (1 / MACHINES[part(h.counter).def].cycle); };
    const h = [...hubs].sort((p, q) => load(p) - load(q))[0], uid = l.uids[l.uids.length - 1]!; if (h) cmd(a, { type: 'link', uid, to: h.tube });
  }
  function* tearDown(a: Agent, l: Line): Generator<number, void> {
    if (!lines.includes(l)) return;
    lines.splice(lines.indexOf(l), 1); for (const uid of [...l.uids, ...l.routing, ...l.belts]) { yield* walkTo(a, uid); cmd(a, { type: 'demolish', uid }); yield 0.4; } cmd(a, { type: 'dropCarry' });
  }
  function* buildLine(a: Agent, stages: Stage[], tp: Template, at: { col: number; south: number }): Generator<number, void> {
    const cells: number[] = []; for (let x = at.col - tp.l; x <= at.col + tp.r; x++) for (let y = at.south - tp.h; y < at.south; y++) { reserved.add(x * 1000 + y); cells.push(x * 1000 + y); }
    const l: Line = { col: at.col, south: at.south, uids: [], belts: [], routing: [], slot: tp.slot.map((q) => at.south + q), copySlot: stages.some((q) => q.def === 'copier') ? null : at.south + tp.copy };
    for (const [kind, q] of [...tp.parts.map((q) => ['uids', q] as const), ...tp.belts.map((q) => ['belts', q] as const), ...tp.routing.map((q) => ['routing', q] as const)].sort((p, o) => o[1].dy - p[1].dy)) {
      let uid = 0;
      for (let tries = 0; tries < 60 && !uid; tries++) { if (sim.costOf(q.def) <= s().money) uid = yield* place(a, q.def, at.col + q.dx, at.south + q.dy, q.dir); if (!uid) yield 3; }
      if (uid) l[kind].push(uid);
    }
    for (const c of cells) reserved.delete(c);
    if (part(l.uids[l.uids.length - 1]!).def === 'tubeMail') { connect(a, l); yield 2; }
    lines.push(l); log('LINE', stages.map((q) => (q.n > 1 ? `${q.n}x ${q.def}` : q.def)).join(' > '), `at ${at.col},${at.south}`);
  }
  /** Replaces the counter at the end of a line with a tube station that feeds the hubs. */
  function* tubeEnd(a: Agent, l: Line): Generator<number, void> {
    const old = s().machines.get(l.uids[l.uids.length - 1]!); if (!old || !hubs.length) return;
    yield* walkTo(a, old.uid); cmd(a, { type: 'demolish', uid: old.uid }); cmd(a, { type: 'dropCarry' }); l.uids.pop(); yield 0.4;
    let uid = 0; for (let i = 0; i < 60 && !uid; i++) { uid = yield* place(a, 'tubeMail', l.col, old.y + MACHINES[old.def].h - 1); if (!uid) yield 3; }
    if (uid) { l.uids.push(uid); connect(a, l); } yield 2; log('TUBE END');
  }
  function* buildHub(a: Agent, def: MachineId, at: { x: number; y: number }, feed: Line[]): Generator<number, void> {
    const d = MACHINES[def], port = d.inputs[Math.floor((d.inputs.length - 1) / 2)]!.dx, cells: number[] = [];
    for (let x = at.x; x < at.x + d.w; x++) for (let y = at.y; y < at.y + d.h + 2; y++) { reserved.add(x * 1000 + y); cells.push(x * 1000 + y); }
    const put = function* (id: MachineId, x: number, y: number): Generator<number, number> { let uid = 0; for (let i = 0; i < 60 && !uid; i++) { uid = yield* place(a, id, x, y); if (!uid) yield 3; } return uid; };
    const counter = yield* put(def, at.x, at.y), shelf = yield* put('storage', at.x + port, at.y + d.h), tube = yield* put('tubeMail', at.x + port, at.y + d.h + 1);
    for (const c of cells) reserved.delete(c);
    if (counter && shelf && tube) { hubs.push({ tube, counter, shelf }); log('HUB', def); for (const l of feed) if (lines.includes(l)) yield* tubeEnd(a, l); }
  }
  function* insert(a: Agent, l: Line, def: MachineId): Generator<number, void> {
    const d = MACHINES[def], ys = def === 'copier' ? [l.copySlot!] : l.slot.slice(0, d.h), top = Math.min(...ys);
    yield* walk(a, l.col * 2, top * 2, 5); yield* read(def);
    for (const y of ys) { const m = sim.machineAt(l.col, y); if (m) { cmd(a, { type: 'demolish', uid: m.uid }); l.belts = l.belts.filter((b) => b !== m.uid); yield HUMAN.belt; } }
    const uid = yield* place(a, def, l.col - shift(def), top); if (!uid) return;
    if (def === 'copier') { l.copySlot = null; l.uids.splice(l.uids.findIndex((u) => MACHINES[part(u).def].category === 'stamp'), 0, uid); } else { l.slot = l.slot.slice(d.h); l.uids.splice(l.uids.length - 1, 0, uid); }
    log('INSERT', def);
  }
  /** The guided goal: link the cannon to a counter and feed it by hand. */
  function* firstShot(a: Agent): Generator<number, void> {
    const gun = find('formCannon')!, end = (q: Line) => s().machines.get(q.uids[q.uids.length - 1]!)!, room = (q: Line) => (MACHINES[end(q).def].category === 'counter' ? end(q).input.length / MACHINES[end(q).def].bufferIn : 99), l = [...lines].sort((p, q) => room(p) - room(q))[0]!, from = l.uids[l.uids.findIndex((u) => MACHINES[part(u).def].category === 'stamp')]!; cmd(a, { type: 'dropCarry' });
    yield* walkTo(a, gun.uid); cmd(a, { type: 'link', uid: gun.uid, to: l.uids[l.uids.length - 1]! }); yield 3;
    yield* walkTo(a, l.uids[0]!); for (let i = 0; i < 20 && !cmd(a, { type: 'take', uid: from, max: 4 }).ok && !cmd(a, { type: 'take', uid: l.belts[l.belts.length - 1]!, max: 4 }).ok; i++) yield 0.5;
    yield* walkTo(a, gun.uid); cmd(a, { type: 'put', uid: gun.uid, max: 9 }); yield 2;
  }
  const inherit = (stages: Stage[]): LinePlan => ({ parts: stages.flatMap(({ def, n }) => Array.from({ length: n }, () => ({ def, level: 1 }))), belt: { def: s().chapter >= 4 ? 'fastBelt' : 'belt', level: 1 }, n: 6 });
  const WANTED: Record<string, MachineId> = { hamster: 'hamsterWheel', paperTree: 'paperTree', printer: 'printer', stampBot: 'stampBot', realCounter: 'counter', internOffice: 'internOffice', paperMill: 'paperMill', windmill: 'windmill', stampHammer: 'stampHammer', laminate: 'laminator', doubleCounter: 'doubleCounter', rotaryPress: 'rotaryPress', tubeOrCannon: 'formCannon', copyForms: 'copier', furnace: 'fileFurnace', driveIn: 'driveIn', bindForms: 'binder', peopleCannon: 'peopleCannon', pulpPlant: 'pulpPlant', stampCarousel: 'stampCarousel', goldSeal: 'goldSealer', megaCounter: 'megaCounter', callPeople: 'rope' };

  function ideas(): Candidate[] {
    const w = world(), now = estimate(w), out: Candidate[] = [], goal = WANTED[s().objective?.id ?? ''], chapter = s().chapter;
    const worth = (e: Estimate) => Math.log((e.money + 0.02) / (now.money + 0.02)) * 0.6 + Math.log((e.people + 0.02) / (now.people + 0.02)) * 0.4;
    const add = (key: string, cost: number, e: Estimate, run: Candidate['run'], bonus = 1, base = 0) => { const gain = (Math.max(0, worth(e)) + base) * bonus; if (gain > 0.0004 && !busy.has(key)) out.push({ key, cost, gain: gain * (1 - HUMAN.misjudge + rnd() * 2 * HUMAN.misjudge), run }); };
    // research
    for (const u of UPGRADES) {
      const lv = s().upgrades[u.id] ?? 0; if (lv >= u.maxLevel || u.chapter > chapter || u.requires.some((q) => !s().upgrades[q])) continue;
      const mods = computeMods({ ...s(), upgrades: { ...s().upgrades, [u.id]: lv + 1 } }), cost = sim.upgradeCost(u.id);
      add(`up:${u.id}`, cost, estimate({ ...w, mods, hand: handWork > 0 ? handShare() * handRate(mods) : 0 }), function* () {
        yield* read(u.id); yield HUMAN.menu * (0.6 + rnd() * 0.8); if (sim.dispatch({ type: 'buyUpgrade', id: u.id }).ok) { pay(`up:${u.id}`, cost); buys.push(s().time); log('UP', u.id, lv + 1, cost); }
      }, 1, s().objective?.id === 'selfWork' && (u.id === 'autoPress' || u.id === 'autoDesk') ? 0.3 : u.id === 'directMail' && now.flow < now.goods * 1.2 ? 0.06 : lv === 0 ? 0.01 : 0.003); // curiosity also buys what the estimate cannot see
    }
    // hand tools
    if (handWork > 0 && chapter <= 2) for (const def of ['wasteBin', 'handPress', 'stampDesk'] as const) {
      const m = find(def); if (!m || m.level >= 5) continue; const cost = sim.levelCost(m.uid), before = m.level;
      m.level++; const hand = handShare() * handRate(w.mods); m.level = before;
      add(`lv:${m.uid}`, cost, estimate({ ...w, hand }), function* (a) { yield* walkTo(a, m.uid); if (cmd(a, { type: 'levelUp', uid: m.uid }).ok) { pay(`lv:${def}`, cost); buys.push(s().time); log('LEVEL', def, before + 1); } yield HUMAN.level; });
    }
    // the first line: a tree feeding hand tools that have learned to work alone
    const first: Stage[] = (['paperTree', 'handPress', 'stampDesk', 'foldingTable'] as const).map((def) => ({ def, n: 1 }));
    if (chapter === 1) {
      const tp = template(first), at = lineSpot(tp);
      if (at && !lines.length && w.mods.autoPress && w.mods.autoDesk) add('line', first.reduce((n, q) => n + sim.costOf(q.def), 15), estimate({ ...w, lines: [inherit(first)] }), (a) => buildLine(a, first, tp, at), 1, 0.6);
      else if (!find('paperTree') && now.people > 0) add('aux:paperTree', sim.costOf('paperTree'), now, function* (a) { yield* place(a, 'paperTree', -6, 12); log('AUX paperTree'); }, 1, 0.25);
      return out;
    }
    // whole lines
    const have = (c: string) => MACHINE_IDS.filter((id) => MACHINES[id].category === c && MACHINES[id].chapter <= chapter && !MACHINES[id].manual);
    const top = <T,>(v: T[]) => v.slice(-2);
    const sets = [[], ['laminator'], ['laminator', 'binder'], ['laminator', 'binder', 'goldSealer']].filter((v) => v.every((id) => MACHINES[id as MachineId].chapter <= chapter)) as MachineId[][];
    const ends: MachineId[] = [...top(have('counter')), ...(now.hubLoad < 0.8 && hubs.length ? ['tubeMail' as const] : []), ...(w.mods.cannonQueue > 0 ? ['formCannon' as const] : []), ...(chapter >= 4 ? ['pigeonLoft' as const] : [])];
    const favour = (stages: Stage[]) => (goal && stages.some((c) => c.def === goal) ? 3 : 1);
    const priceOf = (stages: Stage[]) => stages.reduce((n, c) => { let k = sim.costOf(c.def), sum = 0; for (let i = 0; i < c.n; i++) { sum += k; k *= MACHINES[c.def].costGrowth; } return n + sum; }, (chapter >= 4 ? 1200 : 40) * (stages.some((c) => c.n > 1) ? 2 : 1));
    const single = (def: MachineId): Stage => ({ def, n: 1 }), speed = (id: MachineId) => 1 / MACHINES[id].cycle;
    let best: { score: number; stages: Stage[] } | null = null;
    if (!busy.has('line') && s().time < idea.until && idea.chapter === chapter && idea.goal === goal) best = idea.best;
    else if (!busy.has('line')) for (const p of top(have('paper'))) for (const q of top(have('print'))) for (const st of top(have('stamp'))) for (const wide of [0, 1, 2]) {
      // whatever is much slower than the fastest step stands there three times
      const peak = Math.max(speed(p), speed(q), speed(st)), row = (def: MachineId): Stage => ({ def, n: wide && speed(def) < peak * 0.6 ? 3 : 1 }), core = [row(p), row(q), wide === 2 ? { def: st, n: 3 as const } : row(st)];
      if (wide && core.every((c) => c.n === 1)) continue;
      for (const copy of chapter >= 3 ? [false, true] : [false]) for (const end of ends) for (const ref of top(sets)) {
        const stages = [core[0]!, core[1]!, ...(copy ? [single('copier')] : []), core[2]!, ...ref.map(single), single(end)], e = estimate({ ...w, lines: [...w.lines, inherit(stages)] });
        const score = (worth(e) * favour(stages)) / priceOf(stages); if (!best || score > best.score) best = { score, stages };
      }
    }
    if (best) {
      if (best !== idea.best) idea = { best, until: s().time + 12, chapter, goal };
      const { stages } = best, cost = priceOf(stages), e = estimate({ ...w, lines: [...w.lines, inherit(stages)] }), bonus = favour(stages), tp = template(stages), at = lineSpot(tp);
      if (at) add('line', cost, e, (a) => buildLine(a, stages, tp, at), bonus);
      else if (lines.length > 2 && s().time >= nextClear) { // no room: clear away old lines, which refund part of their price
        const spot = clearSpot(tp); if (!spot) nextClear = s().time + 20;
        else {
          const refund = spot.old.reduce((n, l) => n + [...l.uids, ...l.belts, ...l.routing].reduce((k, u) => k + refundOf(u), 0), 0);
          add('line', Math.max(cost * 0.05, cost - refund), estimate({ ...w, lines: [...w.lines.filter((_, i) => !spot.old.includes(lines[i]!)), inherit(stages)] }), function* (a) {
            for (const l of spot.old) if (lines.includes(l)) { log('TEAR DOWN', l.uids.map((u) => part(u).def).join(' > ')); yield* tearDown(a, l); }
            const room = lineSpot(tp); if (room) yield* buildLine(a, stages, tp, room);
          }, bonus);
        }
      }
    }
    // hubs: one big counter for many lines
    if (chapter >= 4 && lines.length && !busy.has('hub') && !busy.has('line')) {
      const loose = lines.filter((l) => MACHINES[part(l.uids[l.uids.length - 1]!).def].category === 'counter').sort((p, q) => estimate({ ...w, lines: [plan(q)], hand: 0 }).goods - estimate({ ...w, lines: [plan(p)], hand: 0 }).goods);
      const tubed = (feed: Line[]) => lines.map((l, i) => { const p = w.lines[i]!; return feed.includes(l) ? { ...p, parts: [...p.parts.slice(0, -1), { def: 'tubeMail' as const, level: 1 }] } : p; }), tube = sim.costOf('tubeMail');
      for (const def of ['driveIn', 'megaCounter'] as const) if (MACHINES[def].chapter <= chapter) for (const n of [2, 5]) {
        const feed = loose.slice(0, n), at = feed.length < Math.min(n, 2) ? null : blockSpot(MACHINES[def].w, MACHINES[def].h + 2); if (!at) continue;
        add('hub', sim.costOf(def) + tube * (feed.length + 1) * 1.2 + 100, estimate({ ...w, hubs: [...w.hubs, { def, level: 1 }], lines: tubed(feed) }), (a) => buildHub(a, def, at, feed), goal === def || s().objective?.id === 'tubeHub' ? 3 : 1);
      }
      if (hubs.length && now.hubLoad < 0.8) for (const l of loose.slice(0, 4)) add('hub', tube, estimate({ ...w, lines: tubed([l]) }), (a) => tubeEnd(a, l), s().objective?.id === 'tubeHub' ? 3 : 1);
    }
    for (const h of hubs) { const p = part(h.counter); if (p.level < 5) { const cost = sim.levelCost(h.counter);
      add(`lv:${h.counter}`, cost, estimate({ ...w, hubs: hubs.map((o) => (o === h ? { ...p, level: p.level + 1 } : part(o.counter))) }), function* (a) { yield* walkTo(a, h.counter); if (cmd(a, { type: 'levelUp', uid: h.counter }).ok) { pay(`lv:${p.def}`, cost); buys.push(s().time); log('LEVEL', p.def, p.level + 1, cost); } yield HUMAN.level; }); } }
    // existing lines
    lines.forEach((l, i) => {
      const lp = w.lines[i]!, swap = (n: LinePlan) => estimate({ ...w, lines: w.lines.map((o, k) => (k === i ? n : o)) });
      l.uids.forEach((uid, k) => {
        const p = lp.parts[k]!; if (p.level >= 5) return; const cost = sim.levelCost(uid);
        // people level the whole line in passes, so a level counts even if a neighbour is the limit for now
        const e = swap({ ...lp, parts: lp.parts.map((o, j) => (j === k ? { ...o, level: o.level + 1 } : o)) });
        add(`lv:${uid}`, cost, e, function* (a) { yield* walkTo(a, uid); if (cmd(a, { type: 'levelUp', uid }).ok) { pay(`lv:${p.def}`, cost); buys.push(s().time); log('LEVEL', p.def, p.level + 1, cost); } yield HUMAN.level; });
      });
      const pass = Math.min(...lp.parts.map((p) => p.level));
      if (pass < 5 && !l.uids.some((u) => busy.has(`lv:${u}`))) {
        const low = l.uids.filter((u) => part(u).level === pass), cost = low.reduce((n, u) => n + sim.levelCost(u), 0);
        add(`pass:${l.col},${l.south}`, cost, swap({ ...lp, parts: lp.parts.map((o) => (o.level === pass ? { ...o, level: pass + 1 } : o)) }), function* (a) {
          for (const uid of low) { yield* walkTo(a, uid); const c = sim.levelCost(uid), def = part(uid).def; if (cmd(a, { type: 'levelUp', uid }).ok) { pay(`lv:${def}`, c); buys.push(s().time); } yield HUMAN.level; } log('PASS', pass + 1, cost);
        });
      }
      if (l.belts.length) {
        const slow = lp.belt, fast = chapter >= 4 && slow.def === 'belt', next: Part = fast ? { def: 'fastBelt', level: 1 } : { def: slow.def, level: slow.level + 1 };
        const todo = l.belts.filter((u) => { const p = part(u); return p.def === slow.def && p.level === slow.level; });
        if (fast || slow.level < 5) add(`belts:${l.col},${l.south}`, todo.length * (fast ? 150 : sim.levelCost(todo[0]!)), swap({ ...lp, belt: next }), function* (a) {
          for (const uid of todo) {
            const m = s().machines.get(uid); if (!m) continue; const c = sim.levelCost(uid);
            if (fast) { const n = yield* place(a, 'fastBelt', m.x, m.y, m.dir); if (n) l.belts[l.belts.indexOf(uid)] = n; } else { yield* walkTo(a, uid); if (cmd(a, { type: 'levelUp', uid }).ok) pay(`lv:${m.def}`, c); yield HUMAN.belt; }
          } buys.push(s().time); log('BELTS', next.def, next.level);
        });
      }
      for (const def of ['laminator', 'binder', 'goldSealer', 'copier'] as const) {
        const d = MACHINES[def]; if (d.chapter > chapter || lp.parts.some((p) => p.def === def) || (def === 'copier' ? l.copySlot === null : l.slot.length < d.h)) continue;
        const parts = [...lp.parts]; parts.splice(def === 'copier' ? parts.findIndex((p) => MACHINES[p.def].category === 'stamp') : parts.length - 1, 0, { def, level: 1 });
        add(`ins:${def}:${l.col},${l.south}`, sim.costOf(def), swap({ ...lp, parts }), (a) => insert(a, l, def), goal === def ? 4 : 1, goal === def ? 0.05 : 0);
      }
    });
    // everything around the lines
    for (const id of MACHINE_IDS) {
      const d = MACHINES[id]; if (d.chapter > chapter || !['power', 'flow', 'staff', 'fun', 'transport'].includes(d.category) || id.toLowerCase().includes('belt')) continue;
      if (id === 'formCannon' && goal === id && find(id)) { if (lines.length && s().time > nextShot) add('cannon', 0, now, function* (a) { nextShot = s().time + 60; yield* firstShot(a); }, 1, 0.1); continue; }
      const want = goal === id, fresh = !seen.has(id), cost = sim.costOf(id); if (d.category === 'transport' && !want) continue;
      const e = estimate({ ...w, aux: [...w.aux, { def: id, level: 1 }] }), toy = fresh && (d.category === 'fun' || d.category === 'staff') ? 0.02 : 0;
      if (worth(e) <= 0.0004 && !want && !toy) continue;
      add(`aux:${id}`, cost, e, function* (a) { const at = auxSpot(id); if (at) { yield* place(a, id, at.x, at.y); log('AUX', id, cost); } else log('no room', id); }, want ? 3 : 1, (want ? 0.08 : 0) + toy);
    }
    for (const m of s().machines.values()) {
      const d = MACHINES[m.def]; if (!(d.power > 0 || d.flow > 0 || d.mood > 0) || m.level >= 5) continue;
      const i = w.aux.findIndex((p) => p.def === m.def && p.level === m.level); if (i < 0) continue; const cost = sim.levelCost(m.uid);
      add(`lv:${m.uid}`, cost, estimate({ ...w, aux: w.aux.map((p, k) => (k === i ? { ...p, level: p.level + 1 } : p)) }), function* (a) { yield* walkTo(a, m.uid); if (cmd(a, { type: 'levelUp', uid: m.uid }).ok) { pay(`lv:${m.def}`, cost); buys.push(s().time); log('LEVEL', m.def, m.level, cost); } yield HUMAN.level; });
    }
    return out;
  }

  // ---------- mind ----------
  function* handLoop(a: Agent): Generator<number, void> {
    const tool = (d: MachineId) => find(d)!, op = function* (def: MachineId, cycle: number): Generator<number, boolean> {
      const g = rnd(), grade = g < HUMAN.perfect ? 'perfect' : g < HUMAN.perfect + HUMAN.okay ? 'ok' : 'miss';
      const res = cmd(a, { type: 'operate', uid: tool(def).uid, grade: def === 'stampDesk' ? grade : 'ok' }); yield cycle / s().player.stampSpeed + 0.05; return res.ok;
    };
    const carry = () => s().players.get(a.id)!.carry, max = s().player.carryMax;
    if (carry().some((i) => i.kind !== 'paper')) cmd(a, { type: 'dropCarry' });
    const tree = find('paperTree'); if (tree && tree.output.length >= Math.min(8, max)) { yield* walkTo(a, tree.uid); cmd(a, { type: 'take', uid: tree.uid, max: 99 }); }
    if (carry().length < Math.min(8, max)) yield* walkTo(a, tool('wasteBin').uid);
    for (let i = 0; i < 30 && carry().length < Math.min(8, max) && carry().length < max; i++) { cmd(a, { type: 'take', uid: tool('wasteBin').uid, max: 99 }); if (carry().length < max) yield* op('wasteBin', 2); }
    yield 0.4; yield* walkTo(a, tool('handPress').uid); cmd(a, { type: 'put', uid: tool('handPress').uid, max: 99 }); yield 0.4;
    for (let i = 0; i < 30 && tool('handPress').input.length; i++) if (!(yield* op('handPress', 1.5))) break;
    cmd(a, { type: 'take', uid: tool('handPress').uid, max: 99 }); yield 0.4;
    yield* walkTo(a, tool('stampDesk').uid); cmd(a, { type: 'put', uid: tool('stampDesk').uid, max: 99 }); yield 0.4;
    for (let i = 0; i < 40 && tool('stampDesk').input.length; i++) yield* op('stampDesk', 1.2);
    cmd(a, { type: 'take', uid: tool('stampDesk').uid, max: 99 }); yield 0.4;
    if (s().objective?.id === 'throwForms' || (s().upgrades['paperPlanes'] ?? 0) > 0) { yield* walk(a, 2, 33); while (carry().some((i) => i.kind === 'stamped')) { if (rnd() < 0.85) cmd(a, { type: 'throwHit', people: 1 }); yield 0.7; } }
    yield* walkTo(a, tool('foldingTable').uid); cmd(a, { type: 'put', uid: tool('foldingTable').uid, max: 99 }); yield 0.5;
  }
  function* event(a: Agent): Generator<number, void> {
    const e = s().event!, id = e.id; busy.add('event'); yield* read(id); yield HUMAN.notice * (0.5 + rnd()); yield* walk(a, e.x, e.z, 2); yield 1;
    if (s().event?.id === id) { if (id === 'paperJam') cmd(a, { type: 'fix', uid: s().eventMachine ?? 0 }); else cmd(a, { type: 'eventAction' }); } busy.delete('event');
  }
  function* finale(a: Agent): Generator<number, void> {
    yield* walk(a, FINALE_POS.x, FINALE_POS.z, 3); yield 25; cmd(a, { type: 'dropCarry' }); cmd(a, { type: 'finaleAction' });
    const press = find('handPress')!; yield* walkTo(a, press.uid); cmd(a, { type: 'take', uid: press.uid, max: 99 }); cmd(a, { type: 'put', uid: press.uid, max: 99 });
    const other = () => { if (!s().players.get(a.id)!.carry.some((i) => i.id === s().form27)) cmd(a, { type: 'dropCarry' }); };
    for (let i = 0; i < 60 && s().finale === 'need27B'; i++) { cmd(a, { type: 'put', uid: press.uid, max: 99 }); cmd(a, { type: 'take', uid: press.uid, max: 99 }); other(); cmd(a, { type: 'operate', uid: press.uid, grade: 'ok' }); yield 1.5; }
    for (let i = 0; i < 9 && !s().players.get(a.id)!.carry.some((q) => q.id === s().form27); i++) { other(); cmd(a, { type: 'take', uid: press.uid, max: 99 }); yield 1; }
    yield* walk(a, FINALE_POS.x, FINALE_POS.z, 3); yield 10; cmd(a, { type: 'finaleAction', grade: 'ok' });
  }
  let answered: unknown = null;
  function* live(a: Agent): Generator<number, void> {
    for (;;) {
      const st = s();
      if (st.finale !== 'none') { if (a.id === 'local' && st.finale !== 'ending' && st.finale !== 'handOver') yield* finale(a); yield 1; continue; }
      if (st.event && !st.event.done && st.event !== answered && !busy.has('event')) { answered = st.event; if (rnd() < HUMAN.answer) { yield* event(a); continue; } }
      if (rnd() < HUMAN.play) yield 2 + rnd() * 10;
      if (st.permits > 0) {
        const pick = PERMITS.filter((p) => p.cost <= st.permits && !st.ownedPermits.includes(p.id) && p.requires.every((q) => st.ownedPermits.includes(q)) && !p.excludes.some((q) => st.ownedPermits.includes(q)));
        if (pick.length && rnd() < 0.5) { const w = world(), sc = (id: string) => estimate({ ...w, mods: computeMods({ ...st, ownedPermits: [...st.ownedPermits, id] }) }).money * (0.9 + rnd() * 0.2); const b = pick.map((p) => [sc(p.id), p.id] as const).sort((x, y) => y[0] - x[0])[0]!; yield HUMAN.menu * 2; if (sim.dispatch({ type: 'buyPermit', id: b[1] }).ok) { buys.push(st.time); log('PERMIT', b[1]); } }
      }
      const e = estimate(world()), income = Math.max(st.rates.moneyPerSec, e.money * 0.5, 0.05);
      const reach = ideas().filter((c) => c.cost <= st.money + income * HUMAN.patience).sort((x, y) => y.gain / (y.cost + income * 8) - x.gain / (x.cost + income * 8));
      const c = reach[0];
      if (c && c.cost <= st.money) { busy.add(c.key); yield HUMAN.think * (0.4 + rnd() * 0.8); yield* c.run(a); busy.delete(c.key); continue; }
      // waiting for money: work by hand while that still matters
      if (handShare() * handRate(computeMods(st)) > e.people * 0.08 && ['wasteBin', 'handPress', 'stampDesk', 'foldingTable'].every((d) => find(d as MachineId))) { handWork = players; yield* handLoop(a); } else { handWork = 0; yield 2; }
    }
  }

  const agents: Agent[] = [];
  for (let i = 0; i < players; i++) { const id = i ? `p-${i}` : 'local'; if (i) sim.apply({ type: 'join', name: `Bot ${i}`, color: 0x808080 }, id); const a = { id, x: i, z: 30, wake: i * 2 } as Agent; a.co = live(a); agents.push(a); }
  let ticks = 0, savedChapter = 1, savedLate = false;
  while (s().finale !== 'done' && s().time < limitHours * 3600) {
    for (const a of agents) while (a.wake <= s().time) { const n = a.co.next(); a.wake += Math.max(0.05, n.value ?? 1); }
    sim.tick(SIM_DT);
    if (onSave && s().chapter > savedChapter) { savedChapter = s().chapter; onSave(`chapter${savedChapter}`, sim.save()); }
    if (onSave && !savedLate && s().chapter === 6 && s().remaining < 5000) { savedLate = true; onSave('prefinale', sim.save()); }
    if (++ticks % 1200 === 0) { let n = 0; for (const m of s().machines.values()) n += m.belt.length + m.input.length + m.output.length; peakItems = Math.max(peakItems, n); if (VERBOSE) log(`.. ${s().finale} ${s().form27} ${s().players.get('local')!.carry.length}/${s().player.carryMax} hoard ${(s().money / Math.max(1, s().rates.moneyPerSec)).toFixed(0)}s`); }
  }
  buys.sort((x, y) => x - y); let longestGap = 0, gapAt = 0; const gaps: number[] = [];
  for (let i = 1; i < buys.length; i++) { const g = buys[i]! - buys[i - 1]!; if (g > 180) gaps.push(Math.round(buys[i - 1]! / 60)); if (g > longestGap && buys[i]! < s().time) { longestGap = g; gapAt = buys[i - 1]! / 60; } }
  return { chapters, done: s().time / 60, first: buys[0]! / 60, longestGap, gapAt, gaps, spend, buys: buys.length, upgrades: Object.values(s().upgrades).reduce((x, y) => x + y, 0), machines: s().machines.size, peakItems, ms: Date.now() - t0, stats: s().stats, permits: s().ownedPermits.length, achievements: s().achievements.length, servedBy: { ...s().tally.servedBy }, owned: [...s().ownedPermits] };
}

if (!process.env.VITEST) {
  // experiments: m3=2 doubles machine costs of chapter 3, u3=2 the research costs
  for (let c = 1; c <= 5; c++) { for (const d of Object.values(MACHINES)) if (d.chapter === c) d.baseCost *= arg(`m${c}`, 1); for (const u of UPGRADES) if (u.chapter === c) u.baseCost *= arg(`u${c}`, 1); }
  const cover = process.argv.find((v) => v.startsWith('cover='))?.slice(6).split(',').map(Number); // cover=1.25,2,3,6: people per form at counter to mega counter
  if (cover) (['counter', 'doubleCounter', 'driveIn', 'megaCounter'] as const).forEach((id, i) => { COUNTER_COVER[id] = cover[i]!; });
  for (let c = 3; c <= 6; c++) { CASE_COVER[c - 1] = arg(`case${c}`, CASE_COVER[c - 1]!); FLOW_DISTANCE[c - 1] = arg(`flow${c}`, FLOW_DISTANCE[c - 1]!); } // case5=0.4 flow5=0.06: people per form and reach of flow at the end of chapter 5
  const n = arg('players', 1), k = arg('seeds', 3), folder = process.argv.find((v) => v.startsWith('saves='))?.slice(6);
  if (folder) mkdirSync(folder, { recursive: true });
  for (let seed = arg('from', 1); seed < arg('from', 1) + k; seed++) {
    const r = play(seed, n, arg('hours', 6), folder && seed === 1 ? (name, json) => { if (name !== 'chapter2') writeFileSync(`${folder}/${name}.json`, json); } : undefined), total = Object.values(r.spend).reduce((x, y) => x + y, 0);
    const top = Object.entries(r.spend).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([id, v]) => `${id} ${((v / total) * 100).toFixed(0)}%`).join(', ');
    console.log(`players ${n} seed ${seed}: chapters end at ${r.chapters.map((c) => c.toFixed(0)).join(' / ')} min, finished ${r.done.toFixed(0)} min | first buy ${r.first.toFixed(1)} min, longest gap ${r.longestGap.toFixed(0)} s at ${r.gapAt.toFixed(0)} min | ${r.buys} buys, ${r.upgrades} research, ${r.permits} permits, ${r.achievements} achievements, ${r.machines} machines, ${r.peakItems} items | ${r.ms} ms\n   spend: ${top}\n   served by: ${Object.entries(r.servedBy).sort((x, y) => y[1] - x[1]).map(([id, v]) => `${id} ${(v / 10_000).toFixed(0)}%`).join(', ')}\n   permits: ${r.owned.join(', ')}\n   never bought: ${[...MACHINE_IDS.filter((id) => !MACHINES[id].manual && !r.spend[id] && !(id === 'foldingTable')), ...UPGRADES.map((u) => `up:${u.id}`).filter((id) => !r.spend[id])].join(' ')}`);
  }
}
