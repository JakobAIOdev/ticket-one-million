/**
 * Headless bots play the whole game with human limits and report how it went.
 * Usage: npm run balance [-- players=1 seeds=3 verbose skill=1]
 */
import { MACHINES } from '../src/content/machines';
import { UPGRADES } from '../src/content/upgrades';
import { PERMITS } from '../src/content/permits';
import { centerOf } from '../src/shared/grid';
import { MACHINE_IDS, SIM_DT, ZONES, type Command, type CommandResult, type MachineId, type Sim } from '../src/shared/types';
import { createSim, FINALE_POS, type SimState } from '../src/sim';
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
type Line = { col: number; south: number; uids: number[]; belts: number[]; slot: number[]; copySlot: number | null };
interface Candidate { key: string; cost: number; gain: number; run: (a: Agent) => Generator<number, void> }
interface Agent { id: string; x: number; z: number; wake: number; co: Generator<number, void> }
export interface Result { chapters: number[]; done: number; first: number; longestGap: number; gapAt: number; gaps: number[]; spend: Record<string, number>; buys: number; upgrades: number; machines: number; peakItems: number; ms: number; stats: SimState['stats']; permits: number; achievements: number; servedBy: Record<string, number>; owned: string[] }

export function play(seed: number, players = 1, limitHours = 6): Result {
  const sim: Sim = createSim(seed), s = () => sim.state as SimState, t0 = Date.now();
  let r = seed * 7919 + 13; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  const lines: Line[] = [], spend: Record<string, number> = {}, chapters: number[] = [], buys: number[] = [], busy = new Set<string>(), seen = new Set<string>();
  let peakItems = 0, handWork = 0;
  sim.on('chapter', () => { chapters.push(s().time / 60); buys.push(s().time); });
  const log = (...a: unknown[]) => { if (VERBOSE) { const e = estimate(world()); console.log(`${(s().time / 60).toFixed(1).padStart(6)}m ch${s().chapter} left ${Math.round(s().remaining)} G${Math.round(s().money)} | ${s().rates.peoplePerSec.toFixed(1)}/s (est ${e.people.toFixed(1)}) flow ${e.flow.toFixed(0)} pow ${e.power.toFixed(2)} mood ${s().mood.toFixed(0)} |`, ...a); } };
  const part = (uid: number): Part => { const m = s().machines.get(uid)!; return { def: m.def, level: m.level }; };
  const plan = (l: Line): LinePlan => ({ parts: l.uids.map(part), n: l.belts.length, belt: l.belts.length ? l.belts.map(part).reduce((a, b) => (a.def === 'belt' && b.def === 'fastBelt') || (a.def === b.def && a.level < b.level) ? a : b) : { def: 'belt', level: 1 } });
  const world = (): World => {
    const inLine = new Set(lines.flatMap((l) => [...l.uids, ...l.belts]));
    return { mods: computeMods(s()), lines: lines.map(plan), aux: [...s().machines.values()].filter((m) => !inLine.has(m.uid) && !MACHINES[m.def].manual && m.def !== 'foldingTable').map((m) => part(m.uid)), chapter: s().chapter, remaining: s().remaining, hand: handWork > 0 ? handShare() * handRate(computeMods(s())) : 0, interns: s().interns.length };
  };
  const find = (def: MachineId) => { for (const m of s().machines.values()) if (m.def === def) return m; return undefined; };
  /** Once there is a factory to look after, hands are free only part of the time. */
  const handShare = (): number => (s().chapter === 1 ? 1 : 0.35);
  /** People per second one pair of hands manages with the four hand tools. */
  const handRate = (m: ReturnType<typeof computeMods>): number => {
    const lvl = (d: MachineId) => (find(d)?.level ?? 1) + m.handBatch, b = Math.min(m.carryMax, 8 * m.buffer), ops = (c: number, d: MachineId) => (Math.ceil(b / lvl(d)) * c) / m.stampSpeed;
    const time = 26 / m.walkSpeed + 3 + (m.autoBin ? 0 : ops(2, 'wasteBin')) + (m.autoPress ? 0 : ops(1.5, 'handPress')) + ops(1.2, 'stampDesk');
    return (b / time) * m.handValue * (0.4 + 0.55 * m.perfectBonus) * m.peoplePerForm;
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
  function* place(a: Agent, def: MachineId, x: number, y: number): Generator<number, number> {
    yield* read(def); const c = centerOf(MACHINES[def], x, y, 0); yield* walk(a, c.x, c.z, 6);
    const old = s().money, res = cmd(a, { type: 'build', def, x, y, dir: 0 }); if (!res.ok) { log('cannot build', def, x, y, res.reason); return 0; }
    pay(def, old - s().money); if (def !== 'belt' && def !== 'fastBelt') buys.push(s().time);
    yield def === 'belt' || def === 'fastBelt' ? HUMAN.belt : HUMAN.place * (0.7 + rnd() * 0.6); return res.uid!;
  }

  // ---------- layout ----------
  /** x offset so that the machine's input (or output) port sits on the line's column. */
  const shift = (def: MachineId): number => (MACHINES[def].inputs[0] ?? MACHINES[def].outputs[0])!.dx;
  interface Spot { def: MachineId; dx: number; dy: number }
  function template(parts: MachineId[]): { spots: Spot[]; belts: Spot[]; slot: number[]; copy: number; h: number; l: number; r: number } {
    let y = 0, l = 0, rr = 1, copy = 0; const spots: Spot[] = [], belts: Spot[] = [], slot: number[] = [], belt: MachineId = s().chapter >= 4 ? 'fastBelt' : 'belt';
    for (const def of parts) {
      const d = MACHINES[def]; y -= d.h; spots.push({ def, dx: -shift(def), dy: y }); l = Math.max(l, shift(def)); rr = Math.max(rr, d.w - shift(def));
      const gap = d.category === 'paper' ? 1 : d.category === 'print' ? 1 : d.category === 'stamp' ? 6 : 0;
      const refiners = d.category === 'stamp' ? parts.filter((p) => p === 'laminator' || p === 'binder' || p === 'goldSealer').length * 2 : 0;
      for (let i = 0; i < gap - refiners; i++) { y--; belts.push({ def: belt, dx: 0, dy: y }); if (d.category === 'stamp') slot.push(y); if (d.category === 'print') copy = y; }
    }
    return { spots, belts, slot, copy, h: -y, l, r: Math.max(rr, 2) };
  }
  const free = (x0: number, y0: number, x1: number, y1: number): boolean => { for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) if (sim.machineAt(x, y) || reserved.has(x * 1000 + y)) return false; return true; };
  const reserved = new Set<number>();
  function lineSpot(tp: ReturnType<typeof template>): { col: number; south: number } | null {
    const zones = ZONES.filter((z) => z.chapter <= s().chapter), x0 = Math.min(...zones.map((z) => z.x0)), x1 = Math.max(...zones.map((z) => z.x1)), y0 = Math.min(...zones.map((z) => z.y0));
    for (let south = 18; south - tp.h >= y0; south -= 2) for (let k = 0; k < x1 - x0; k++) {
      const col = k % 2 ? -((k + 1) >> 1) : k >> 1; if (!free(col - tp.l, south - tp.h, col + tp.r + 1, south)) continue;
      if ([...tp.spots, ...tp.belts].every((q) => sim.canBuild(q.def, col + q.dx, south + q.dy, 0).ok)) return { col, south };
    }
    return null;
  }
  function auxSpot(def: MachineId): { x: number; y: number } | null {
    const d = MACHINES[def], zones = ZONES.filter((z) => z.chapter <= s().chapter), x0 = Math.min(...zones.map((z) => z.x0)), x1 = Math.max(...zones.map((z) => z.x1)), y0 = Math.min(...zones.map((z) => z.y0));
    for (let y = y0; y + d.h <= 18; y++) for (let k = 0; k < x1 - x0; k++) { const x = k % 2 ? x1 - d.w - (k >> 1) : x0 + (k >> 1); if (sim.canBuild(def, x, y, 0).ok && free(x, y, x + d.w, y + d.h)) return { x, y }; }
    return null;
  }

  // ---------- ideas ----------
  function* buildLine(a: Agent, parts: MachineId[], tp: ReturnType<typeof template>, at: { col: number; south: number }): Generator<number, void> {
    const cells: number[] = []; for (let x = at.col - tp.l; x <= at.col + tp.r; x++) for (let y = at.south - tp.h; y < at.south; y++) { reserved.add(x * 1000 + y); cells.push(x * 1000 + y); }
    const l: Line = { col: at.col, south: at.south, uids: [], belts: [], slot: tp.slot.map((q) => at.south + q), copySlot: parts.includes('copier') ? null : at.south + tp.copy };
    for (const q of [...tp.spots, ...tp.belts].sort((p, q2) => q2.dy - p.dy)) {
      const isBelt = tp.belts.includes(q); let uid = 0;
      for (let tries = 0; tries < 40 && !uid; tries++) { if (sim.costOf(q.def) <= s().money) uid = yield* place(a, q.def, at.col + q.dx, at.south + q.dy); if (!uid) yield 3; }
      if (uid) (isBelt ? l.belts : l.uids).push(uid);
    }
    for (const c of cells) reserved.delete(c);
    lines.push(l); log('LINE', parts.join(' > '));
  }
  function* insert(a: Agent, l: Line, def: MachineId): Generator<number, void> {
    const d = MACHINES[def], ys = def === 'copier' ? [l.copySlot!] : l.slot.slice(0, d.h), top = Math.min(...ys);
    yield* walk(a, l.col * 2, top * 2, 5); yield* read(def);
    for (const y of ys) { const m = sim.machineAt(l.col, y); if (m) { cmd(a, { type: 'demolish', uid: m.uid }); l.belts = l.belts.filter((b) => b !== m.uid); yield HUMAN.belt; } }
    const uid = yield* place(a, def, l.col - shift(def), top); if (!uid) return;
    const order: MachineId[] = ['laminator', 'binder', 'goldSealer'];
    if (def === 'copier') { l.copySlot = null; l.uids.splice(2, 0, uid); } else { l.slot = l.slot.slice(d.h); let i = l.uids.length - 1; while (order.includes(part(l.uids[i - 1]!).def) && false) i--; l.uids.splice(i, 0, uid); }
    log('INSERT', def);
  }
  /** The guided goal: link the cannon to a counter and feed it by hand. */
  function* firstShot(a: Agent): Generator<number, void> {
    const gun = find('formCannon')!, l = lines[lines.length - 1]!, from = l.uids[2]!; cmd(a, { type: 'dropCarry' });
    yield* walkTo(a, gun.uid); cmd(a, { type: 'link', uid: gun.uid, to: l.uids[l.uids.length - 1]! }); yield 3;
    yield* walkTo(a, l.uids[0]!); for (let i = 0; i < 20 && !cmd(a, { type: 'take', uid: from, max: 4 }).ok && !cmd(a, { type: 'take', uid: l.belts[l.belts.length - 1]!, max: 4 }).ok; i++) yield 0.5;
    yield* walkTo(a, gun.uid); cmd(a, { type: 'put', uid: gun.uid, max: 9 }); yield 2;
  }
  const inherit = (parts: MachineId[]): LinePlan => ({ parts: parts.map((def) => ({ def, level: 1 })), belt: { def: s().chapter >= 4 ? 'fastBelt' : 'belt', level: 1 }, n: 6 });
  const WANTED: Record<string, MachineId> = { hamster: 'hamsterWheel', paperTree: 'paperTree', printer: 'printer', stampBot: 'stampBot', realCounter: 'counter', internOffice: 'internOffice', paperMill: 'paperMill', windmill: 'windmill', stampHammer: 'stampHammer', laminate: 'laminator', doubleCounter: 'doubleCounter', rotaryPress: 'rotaryPress', tubeOrCannon: 'formCannon', furnace: 'fileFurnace', driveIn: 'driveIn', bindForms: 'binder', peopleCannon: 'peopleCannon', pulpPlant: 'pulpPlant', stampCarousel: 'stampCarousel', goldSeal: 'goldSealer', megaCounter: 'megaCounter', callPeople: 'rope' };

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
      }, 1, lv === 0 ? 0.01 : 0.003); // curiosity also buys what the estimate cannot see
    }
    // hand tools
    if (handWork > 0 && chapter <= 2) for (const def of ['wasteBin', 'handPress', 'stampDesk'] as const) {
      const m = find(def); if (!m || m.level >= 5) continue; const cost = sim.levelCost(m.uid), before = m.level;
      m.level++; const hand = handShare() * handRate(w.mods); m.level = before;
      add(`lv:${m.uid}`, cost, estimate({ ...w, hand }), function* (a) { yield* walkTo(a, m.uid); if (cmd(a, { type: 'levelUp', uid: m.uid }).ok) { pay(`lv:${def}`, cost); buys.push(s().time); log('LEVEL', def, before + 1); } yield HUMAN.level; });
    }
    if (chapter < 2) return out;
    // whole lines
    const have = (c: string) => MACHINE_IDS.filter((id) => MACHINES[id].category === c && MACHINES[id].chapter <= chapter && !MACHINES[id].manual);
    const top = <T,>(v: T[]) => v.slice(-2);
    const sets = [[], ['laminator'], ['laminator', 'binder'], ['laminator', 'binder', 'goldSealer']].filter((v) => v.every((id) => MACHINES[id as MachineId].chapter <= chapter)) as MachineId[][];
    let best: { score: number; parts: MachineId[]; cost: number; e: Estimate; bonus: number } | null = null;
    for (const p of top(have('paper'))) for (const q of top(have('print'))) for (const st of top(have('stamp'))) for (const c of top(have('counter'))) for (const ref of top(sets)) {
      const parts = [p, q, st, ...ref, c], cost = parts.reduce((n, id) => n + sim.costOf(id), chapter >= 4 ? 1200 : 40), e = estimate({ ...w, lines: [...w.lines, inherit(parts)] });
      const bonus = goal && parts.includes(goal) ? 3 : 1, score = (worth(e) * bonus) / cost; if (!best || score > best.score) best = { score, parts, cost, e, bonus };
    }
    if (best && !busy.has('line')) {
      const { parts, cost, e, bonus } = best, tp = template(parts), at = lineSpot(tp);
      if (at) add('line', cost, e, (a) => buildLine(a, parts, tp, at), bonus);
      else if (lines.length > 2) { // no room: replace the weakest line
        const weak = lines.reduce((x, y) => (estimate({ ...w, lines: [plan(x)], hand: 0 }).people < estimate({ ...w, lines: [plan(y)], hand: 0 }).people ? x : y));
        const e2 = estimate({ ...w, lines: [...w.lines.filter((_, i) => lines[i] !== weak), inherit(parts)] });
        add('line', cost, e2, function* (a) {
          lines.splice(lines.indexOf(weak), 1);
          for (const uid of [...weak.uids, ...weak.belts]) { yield* walkTo(a, uid); cmd(a, { type: 'demolish', uid }); yield 0.4; } cmd(a, { type: 'dropCarry' });
          const spot = lineSpot(tp); log('TEAR DOWN'); if (spot) yield* buildLine(a, parts, tp, spot);
        }, bonus);
      }
    }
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
            if (fast) { const n = yield* place(a, 'fastBelt', m.x, m.y); if (n) l.belts[l.belts.indexOf(uid)] = n; } else { yield* walkTo(a, uid); if (cmd(a, { type: 'levelUp', uid }).ok) pay(`lv:${m.def}`, c); yield HUMAN.belt; }
          } buys.push(s().time); log('BELTS', next.def, next.level);
        });
      }
      for (const def of ['laminator', 'binder', 'goldSealer', 'copier'] as const) {
        const d = MACHINES[def]; if (d.chapter > chapter || lp.parts.some((p) => p.def === def) || (def === 'copier' ? l.copySlot === null : l.slot.length < d.h)) continue;
        const parts = [...lp.parts]; parts.splice(def === 'copier' ? 2 : parts.length - 1, 0, { def, level: 1 });
        add(`ins:${def}:${l.col},${l.south}`, sim.costOf(def), swap({ ...lp, parts }), (a) => insert(a, l, def), goal === def ? 4 : 1, goal === def ? 0.05 : 0);
      }
    });
    // everything around the lines
    for (const id of MACHINE_IDS) {
      const d = MACHINES[id]; if (d.chapter > chapter || !['power', 'flow', 'staff', 'fun', 'transport'].includes(d.category) || id.toLowerCase().includes('belt')) continue;
      if (id === 'formCannon' && goal === id && find(id)) { if (lines.length) add('cannon', 0, now, firstShot, 1, 0.1); continue; }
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
    yield* walkTo(a, tool('wasteBin').uid);
    for (let i = 0; i < 30 && carry().length < max; i++) { cmd(a, { type: 'take', uid: tool('wasteBin').uid, max: 99 }); if (carry().length < max) yield* op('wasteBin', 2); }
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
  let ticks = 0;
  while (s().finale !== 'done' && s().time < limitHours * 3600) {
    for (const a of agents) while (a.wake <= s().time) { const n = a.co.next(); a.wake += Math.max(0.05, n.value ?? 1); }
    sim.tick(SIM_DT);
    if (++ticks % 1200 === 0) { let n = 0; for (const m of s().machines.values()) n += m.belt.length + m.input.length + m.output.length; peakItems = Math.max(peakItems, n); if (VERBOSE) log(`.. ${s().finale} ${s().form27} ${s().players.get('local')!.carry.length}/${s().player.carryMax} hoard ${(s().money / Math.max(1, s().rates.moneyPerSec)).toFixed(0)}s`); }
  }
  buys.sort((x, y) => x - y); let longestGap = 0, gapAt = 0; const gaps: number[] = [];
  for (let i = 1; i < buys.length; i++) { const g = buys[i]! - buys[i - 1]!; if (g > 180) gaps.push(Math.round(buys[i - 1]! / 60)); if (g > longestGap && buys[i]! < s().time) { longestGap = g; gapAt = buys[i - 1]! / 60; } }
  return { chapters, done: s().time / 60, first: buys[0]! / 60, longestGap, gapAt, gaps, spend, buys: buys.length, upgrades: Object.values(s().upgrades).reduce((x, y) => x + y, 0), machines: s().machines.size, peakItems, ms: Date.now() - t0, stats: s().stats, permits: s().ownedPermits.length, achievements: s().achievements.length, servedBy: { ...s().tally.servedBy }, owned: [...s().ownedPermits] };
}

if (!process.env.VITEST) {
  // experiments: m3=2 doubles machine costs of chapter 3, u3=2 the research costs
  for (let c = 1; c <= 5; c++) { for (const d of Object.values(MACHINES)) if (d.chapter === c) d.baseCost *= arg(`m${c}`, 1); for (const u of UPGRADES) if (u.chapter === c) u.baseCost *= arg(`u${c}`, 1); }
  const n = arg('players', 1), k = arg('seeds', 3);
  for (let seed = 1; seed <= k; seed++) {
    const r = play(seed, n, arg('hours', 6)), total = Object.values(r.spend).reduce((x, y) => x + y, 0);
    const top = Object.entries(r.spend).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([id, v]) => `${id} ${((v / total) * 100).toFixed(0)}%`).join(', ');
    console.log(`players ${n} seed ${seed}: chapters end at ${r.chapters.map((c) => c.toFixed(0)).join(' / ')} min, finished ${r.done.toFixed(0)} min | first buy ${r.first.toFixed(1)} min, longest gap ${r.longestGap.toFixed(0)} s at ${r.gapAt.toFixed(0)} min | ${r.buys} buys, ${r.upgrades} research, ${r.permits} permits, ${r.achievements} achievements, ${r.machines} machines, ${r.peakItems} items | ${r.ms} ms\n   spend: ${top}\n   served by: ${Object.entries(r.servedBy).sort((x, y) => y[1] - x[1]).map(([id, v]) => `${id} ${(v / 10_000).toFixed(0)}%`).join(', ')}\n   permits: ${r.owned.join(', ')}\n   never bought: ${[...MACHINE_IDS.filter((id) => !MACHINES[id].manual && !r.spend[id] && !(id === 'foldingTable')), ...UPGRADES.map((u) => `up:${u.id}`).filter((id) => !r.spend[id])].join(' ')}`);
  }
}
