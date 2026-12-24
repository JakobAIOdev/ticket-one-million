/**
 * Finds the one thing that limits the office. Pure: state in, report out.
 * All capacities are forms per second. Mood and short boosts are left out, so numbers are the steady ones.
 */
import { MACHINES } from '@/content/machines';
import { STAT_BASE, type Mods } from '@/content/effects';
import { LEVEL_SPEED } from '@/sim/tuning';
import { MACHINE_IDS, type GameState, type Machine, type MachineDef, type MachineId } from '@/shared/types';

export type StageId = 'paper' | 'print' | 'stamp' | 'counter';
export const STAGES: readonly StageId[] = ['paper', 'print', 'stamp', 'counter'];
export interface Stage {
  id: StageId;
  machines: number;
  /** Machines that only move when somebody works them. */
  byHand: number;
  /** Items waiting in front of those. */
  waiting: number;
  /** Capacity on a perfect day, and what is left after jams, power and footfall. */
  cap: number; eff: number;
  /** What one pair of hands could add. */
  hand: number;
  jammed: number; blocked: number; starved: number;
}
export type Suggestion =
  | { kind: 'build'; def: MachineId; n: number; each: number; /** Power that is missing to run them. */ lacks?: number }
  | { kind: 'research'; id: string }
  | { kind: 'text'; key: 'fix' | 'link' | 'work' | 'expand' };
export type FindingId = 'empty' | 'missing' | 'jam' | 'link' | 'allHand' | 'hand' | 'power' | 'flow' | 'stage' | 'fine';
export interface Finding { id: FindingId; stage: StageId | null; /** Forms per second to be won. */ gain: number; have: number; need: number; count: number; suggestion: Suggestion }
export interface Report { stages: Stage[]; /** Forms per second the whole chain can manage. */ through: number; powerFactor: number; flowFactor: number; head: Finding; rest: Finding[] }
export interface Office { unlocked(def: MachineId): boolean; cost(def: MachineId): number; mods?: Mods }

const AUTO: Partial<Record<MachineId, { stat: 'autoBin' | 'autoPress' | 'autoDesk' }>> = { wasteBin: { stat: 'autoBin' }, handPress: { stat: 'autoPress' }, stampDesk: { stat: 'autoDesk' } };
const SPEED = { paper: 'speedPaper', print: 'speedPrint', stamp: 'speedStamp', counter: 'speedCounter' } as const;
const stageOf = (d: MachineDef): StageId | null => (STAGES as readonly string[]).includes(d.category) ? d.category as StageId : d.id === 'pigeonLoft' ? 'counter' : null;

/** Forms per second of one machine that runs without pause and with full power. */
export function rateOf(def: MachineDef, level: number, mods: Mods): number {
  const stage = stageOf(def); if (!stage || def.cycle <= 0) return 0;
  const batch = stage === 'counter' && def.category === 'counter' ? mods.counterBatch : stage === 'print' ? 1 + mods.doublePrint : 1;
  return (LEVEL_SPEED[level - 1] ?? 1) * mods.speedAll * mods[SPEED[stage]] * batch / def.cycle;
}
const runsAlone = (def: MachineDef, mods: Mods): boolean => !def.manual || (AUTO[def.id] ? mods[AUTO[def.id]!.stat] > 0 : false);

export function analyse(s: Readonly<Pick<GameState, 'machines' | 'rates' | 'money'>>, office: Office): Report {
  const mods = office.mods ?? STAT_BASE as Mods;
  const { powerSupply, powerDemand, flowSupply, flowDemand } = s.rates;
  const powerFactor = powerDemand > powerSupply ? Math.max(mods.powerFloor, powerSupply / powerDemand) : 1;
  const flowFactor = flowDemand > flowSupply ? flowSupply / flowDemand : 1;

  const groups: Record<StageId, Machine[]> = { paper: [], print: [], stamp: [], counter: [] };
  let copies = 0;
  for (const m of s.machines.values()) {
    const def = MACHINES[m.def], st = stageOf(def); if (st) groups[st].push(m);
    if (m.def === 'copier') copies += (LEVEL_SPEED[m.level - 1] ?? 1) * mods.speedAll * mods.speedRefine * (mods.copyCount - 1) / def.cycle;
  }
  /** Capacity with the given troubles switched on. */
  const capacity = (id: StageId, jam: boolean, power: boolean, flow: boolean): number => {
    let sum = 0;
    for (const m of groups[id]) {
      const def = MACHINES[m.def];
      if (!runsAlone(def, mods) || (jam && m.status === 'jammed')) continue;
      sum += rateOf(def, m.level, mods) * (power && def.power < 0 ? powerFactor : 1) * (flow && def.category === 'counter' ? flowFactor : 1);
    }
    return id === 'print' ? sum + Math.min(sum, copies * (power ? powerFactor : 1)) : sum;
  };
  const stages = STAGES.map((id): Stage => {
    const g = groups[id], st: Stage = { id, machines: g.length, byHand: 0, waiting: 0, cap: capacity(id, false, false, false), eff: capacity(id, true, true, true), hand: 0, jammed: 0, blocked: 0, starved: 0 };
    for (const m of g) {
      const def = MACHINES[m.def];
      if (m.status === 'jammed') st.jammed++; else if (m.status === 'outputBlocked') st.blocked++; else if (m.status === 'noInput') st.starved++;
      if (!runsAlone(def, mods)) { st.byHand++; st.waiting += m.input.length; st.hand = Math.max(st.hand, rateOf(def, m.level, mods) * mods.stampSpeed * (1 + mods.handBatch)); }
    }
    return st;
  });
  // Counters that take unstamped forms make the stamping stage optional.
  const chain = stages.filter((st) => !(st.id === 'stamp' && st.machines === 0 && mods.acceptUnstamped > 0));
  const through = Math.min(...chain.map((st) => st.eff));
  const least = (jam: boolean, power: boolean, flow: boolean) => Math.min(...chain.map((st) => capacity(st.id, jam, power, flow)));

  const toBuild = (stage: StageId, missing: number): Suggestion | null => {
    let pick: { def: MachineId; each: number; score: number } | null = null;
    for (const id of MACHINE_IDS) {
      const def = MACHINES[id]; if (def.category !== stage || !runsAlone(def, mods) || !office.unlocked(id)) continue;
      const each = rateOf(def, 1, mods), cost = office.cost(id);
      // The strongest one that can be paid right now; otherwise the best value for money.
      const score = cost <= s.money ? 1e6 + each : each / cost;
      if (!pick || score > pick.score) pick = { def: id, each, score };
    }
    if (!pick) return null;
    const n = need(missing, pick.each), lacks = MACHINES[pick.def].power < 0 ? Math.ceil(powerDemand - MACHINES[pick.def].power * n - powerSupply) : 0;
    return { kind: 'build', def: pick.def, each: pick.each, n, lacks: Math.max(0, lacks) };
  };
  const toSupply = (what: 'power' | 'flow', missing: number): Suggestion => {
    let pick: { def: MachineId; each: number; score: number } | null = null;
    for (const id of MACHINE_IDS) {
      const def = MACHINES[id], each = def[what]; if (def.category !== what || each <= 0 || !office.unlocked(id)) continue;
      const cost = office.cost(id), score = cost <= s.money ? 1e6 + each : each / cost;
      if (!pick || score > pick.score) pick = { def: id, each, score };
    }
    return pick ? { kind: 'build', def: pick.def, each: pick.each, n: need(missing, pick.each) } : { kind: 'text', key: 'expand' };
  };
  const byResearch = (stage: StageId): Suggestion => {
    const a = groups[stage].map((m) => AUTO[m.def]).find(Boolean);
    return a ? { kind: 'research', id: a.stat } : { kind: 'text', key: 'work' };
  };

  const found: Finding[] = [];
  const add = (id: FindingId, gain: number, suggestion: Suggestion, o: Partial<Finding> = {}) => { found.push({ id, stage: null, gain, have: 0, need: 0, count: 0, suggestion, ...o }); };
  const order = [...chain].sort((a, b) => a.eff - b.eff);
  const min = order[0]!, next = order.find((st) => st.eff > min.eff * 1.0001) ?? min;

  if (chain.every((st) => st.machines === 0)) {
    add('empty', Infinity, { kind: 'build', def: 'wasteBin', each: rateOf(MACHINES.wasteBin, 1, mods), n: 1 });
  } else {
    const first: Record<StageId, MachineId> = { paper: 'wasteBin', print: 'handPress', stamp: 'stampDesk', counter: 'foldingTable' };
    for (const st of chain) if (st.machines === 0) add('missing', Infinity, toBuild(st.id, 0) ?? { kind: 'build', def: first[st.id], each: rateOf(MACHINES[first[st.id]], 1, mods), n: 1 }, { stage: st.id });

    const jammed = [...s.machines.values()].filter((m) => m.status === 'jammed');
    if (jammed.length) add('jam', least(false, true, true) - through, { kind: 'text', key: 'fix' }, { count: jammed.length, stage: stageOf(MACHINES[jammed[0]!.def]) });

    chain.forEach((st, i) => {
      const to = chain[i + 1]; if (!to || !st.machines || !to.machines) return;
      const a = st.machines - st.byHand, b = to.machines - to.byHand;
      if (a > 0 && b > 0 && st.blocked >= a / 2 && to.starved >= b / 2) add('link', through || min.cap, { kind: 'text', key: 'link' }, { stage: st.id, count: st.blocked });
    });

    const idle = chain.filter((st) => st.machines > 0 && st.byHand === st.machines);
    // Counters always run alone, so three stages by hand mean that nothing is automated yet.
    if (idle.length >= 3) { const st = [...idle].sort((a, b) => b.waiting - a.waiting)[0]!; add('allHand', next.eff, toBuild(st.id, 0) ?? byResearch(st.id), { stage: st.id, have: st.hand, count: st.waiting }); }
    else for (const st of idle) add('hand', next.eff, toBuild(st.id, next.eff) ?? byResearch(st.id), { stage: st.id, have: st.hand, need: next.eff, count: st.waiting });

    if (powerFactor < 0.98) add('power', least(true, false, true) - through, toSupply('power', powerDemand - powerSupply), { have: powerSupply, need: powerDemand });
    if (flowFactor < 0.98) add('flow', least(true, true, false) - through, toSupply('flow', flowDemand - flowSupply), { have: flowSupply, need: flowDemand });
    if (min.eff > 0 && min.eff < next.eff * 0.85) add('stage', next.eff - min.eff, toBuild(min.id, next.eff - min.eff) ?? { kind: 'text', key: 'expand' }, { stage: min.id, have: min.eff, need: next.eff });
  }
  // Biggest gain wins; when it is close, the order above decides, which runs from quick fixes to building work.
  const top = Math.max(0, ...found.map((f) => f.gain));
  const head = found.find((f) => f.gain > 0 && f.gain > through * 0.02 && (f.gain === top || f.gain >= top * 0.95)) ?? { id: 'fine', stage: min.id, gain: 0, have: through, need: 0, count: 0, suggestion: toBuild(min.id, 0) ?? { kind: 'text', key: 'expand' } };
  // "Printing is the slowest" is no news when printing is only slow because of the jam named above.
  const caps = chain.map((st) => st.cap).sort((a, b) => a - b), slowByNature = min.cap <= caps[0]! && min.cap < (caps[1] ?? 0) * 0.85;
  const noise = (f: Finding) => f.id === 'stage' && (head.id === 'jam' || head.id === 'power' || head.id === 'flow') && !slowByNature;
  return { stages, through, powerFactor, flowFactor, head, rest: found.filter((f) => f !== head && !noise(f)).sort((a, b) => (a.gain === b.gain ? 0 : b.gain - a.gain)) };
}
const need = (missing: number, each: number): number => Math.min(99, Math.max(1, Math.ceil(missing / each - 1e-6)));
