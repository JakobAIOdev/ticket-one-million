import { describe, expect, test } from 'vitest';
import { MACHINES } from '@/content/machines';
import { MACHINE_IDS, ZONES, type MachineId, type Sim } from '@/shared/types';
import { createSim } from '@/sim';
import { ENDING_TICKS, HAND_OVER_TICKS } from '@/sim/tuning';
import { carry, checkInvariants, find, footprint, goods, int, ok, pick, planLine, Player, rng, run, sandbox, st } from './sim-kit';

const TOOLS = ['wasteBin', 'handPress', 'stampDesk', 'foldingTable'] as const;
/** What any player can do without a coin: make room, take the free tools, work by hand. */
function tool(sim: Sim, def: MachineId): number {
  const have = find(sim, def); if (have) return have.uid;
  expect(sim.costOf(def)).toBe(0); const zone = ZONES[0]!, f = footprint(MACHINES[def], 0), clear: number[] = [];
  for (let y = zone.y0; y <= zone.y1 - f.h; y++) for (let x = zone.x0; x <= zone.x1 - f.w; x++) if (sim.canBuild(def, x, y, 0).ok) return ok(sim, { type: 'build', def, x, y, dir: 0 });
  // Full of junk: tear down whatever stands in some spot, except the tools.
  for (let y = zone.y0; y <= zone.y1 - f.h; y++) for (let x = zone.x0; x <= zone.x1 - f.w; x++) {
    clear.length = 0; let good = true;
    for (let i = 0; i < f.w; i++) for (let j = 0; j < f.h; j++) { const m = sim.machineAt(x + i, y + j); if (m && (TOOLS as readonly string[]).includes(m.def)) good = false; else if (m && !clear.includes(m.uid)) clear.push(m.uid); }
    if (good) { for (const uid of clear) ok(sim, { type: 'demolish', uid }); return ok(sim, { type: 'build', def, x, y, dir: 0 }); }
  }
  throw new Error(`no room for ${def}`);
}
const drop = (sim: Sim) => { if (carry(sim).length) ok(sim, { type: 'dropCarry' }); };
/** Works at a hand tool until one piece of the wanted kind is in hand; brings along what the tool needs. */
function work(sim: Sim, def: MachineId, want: string): void {
  const uid = tool(sim, def), holds = () => carry(sim).some((q) => q.kind === want);
  for (let i = 0; i < 400 && !holds(); i++) {
    sim.dispatch({ type: 'operate', uid, grade: 'ok' }); sim.dispatch({ type: 'take', uid, max: 1 }); // before a belt or an intern can get at it
    if (def !== 'wasteBin') sim.dispatch({ type: 'put', uid, max: 1 });
    sim.tick(0.05);
  }
  expect(holds(), `${def} gives no ${want}`).toBe(true);
}
function earnByHand(sim: Sim): void {
  const s = st(sim);
  for (const by of ['counter', 'throw'] as const) {
    drop(sim); work(sim, 'wasteBin', 'paper'); work(sim, 'handPress', 'form'); work(sim, 'stampDesk', 'stamped'); const table = tool(sim, 'foldingTable'), earned = s.stats.earned, served = s.tally.servedBy['foldingTable'] ?? 0;
    if (by === 'throw') { ok(sim, { type: 'throwHit', people: 1 }); expect(s.stats.earned).toBeGreaterThan(earned); continue; }
    for (let i = 0; i < 2400 && (s.tally.servedBy['foldingTable'] ?? 0) === served; i++) { sim.dispatch({ type: 'put', uid: table, max: 1 }); sim.tick(0.05); }
    expect(s.tally.servedBy['foldingTable'] ?? 0).toBeGreaterThan(served);
  }
  expect(s.money).toBeGreaterThan(0);
}
const strip = (sim: Sim, all: boolean) => { if (all) for (const uid of [...sim.state.machines.keys()]) ok(sim, { type: 'demolish', uid }); drop(sim); st(sim).money = 0; };

describe('nobody gets stuck', () => {
  test.each([1, 2, 3, 4, 5])('random mess in chapter %i, without a coin', (chapter) => {
    for (const all of [false, true]) for (let seed = 1; seed <= 3; seed++) {
      const { sim, s } = sandbox(chapter, seed), r = rng(seed * 31 + chapter), p = new Player(rng(seed), 140); s.nextEvent = 30;
      if (chapter > 1) for (let x = -14; x < 14; x += 7) for (const q of planLine(r, chapter, x, 17)) sim.dispatch({ type: 'build', ...q });
      for (let t = 0; t < 1500; t++) { if (r() < 0.5) sim.dispatch(p.next(sim, 'local')); sim.tick(0.05); }
      strip(sim, all); earnByHand(sim); checkInvariants(s);
    }
  });
  test('every open cell full of junk', () => {
    const { sim, s } = sandbox(3), junk = MACHINE_IDS.filter((d) => MACHINES[d].w * MACHINES[d].h === 1 && MACHINES[d].chapter <= 3 && MACHINES[d].costGrowth < 1.1 && !(TOOLS as readonly string[]).includes(d)), r = rng(4);
    for (const z of ZONES.filter((q) => q.chapter <= 3)) for (let x = z.x0; x < z.x1; x++) for (let y = z.y0; y < z.y1; y++) if (!sim.machineAt(x, y)) { ok(sim, { type: 'build', def: pick(r, junk), x, y, dir: int(r, 4) as 0 }); }
    s.money = 0; earnByHand(sim); checkInvariants(s);
  });
});

describe('Form 27B', () => {
  /** Third act: everybody served, two colleagues, hand tools at hand. */
  const third = () => {
    const { sim, s, build } = sandbox(5); s.chapter = 6; for (const n of ['p-a', 'p-b']) ok(sim, { type: 'join', name: n, color: 1 }, n);
    s.remaining = 1; s.players.get('local')!.carry = goods(s, 1, 'stamped', 50); ok(sim, { type: 'throwHit', people: 1 }); expect(s.finale).toBe('need27B');
    const press = build('handPress', 0, 8); build('stampDesk', 2, 8); return { sim, s, build, press };
  };
  type Act = ReturnType<typeof third>;
  test('a press packed full by interns still takes it first and prints it', () => {
    const a = third(), { sim, s } = a, m = s.machines.get(a.press)!;
    m.input = goods(s, 40, 'paper'); m.output = goods(s, 40, 'form'); const n = m.input.length;
    ok(sim, { type: 'finaleAction' }); ok(sim, { type: 'put', uid: a.press, max: 99 });
    expect(m.input[0]!.id).toBe(s.form27); expect(m.input).toHaveLength(n + 1);
    ok(sim, { type: 'operate', uid: a.press, grade: 'ok' }); expect(s.finale).toBe('stamp27B');
  });
  const fetch = ({ sim, s }: Act, who = 'local') => { ok(sim, { type: 'finaleAction' }, who); expect(carry(sim, who).some((i) => i.id === s.form27)).toBe(true); };
  const print = (a: Act, who = 'local') => { fetch(a, who); ok(a.sim, { type: 'put', uid: a.press, max: 99 }, who); run(a.sim, 2); ok(a.sim, { type: 'operate', uid: a.press, grade: 'ok' }, who); expect(a.s.finale).toBe('stamp27B'); };
  const printed = (a: Act, who = 'local') => { print(a, who); ok(a.sim, { type: 'take', uid: a.press, max: 99 }, who); };
  /** The whole way to the end, from whatever state the previous accident left. */
  const finish = (a: Act) => {
    const { sim, s } = a; checkInvariants(s);
    for (const p of s.players.values()) if (p.carry.length && p.online) ok(sim, { type: 'dropCarry' }, p.id);
    expect(s.form27).toBeNull(); expect(s.finale).toBe('need27B'); expect(sim.load(sim.save())).toBe(true); a.s = st(sim);
    printed(a); expect(sim.dispatch({ type: 'finaleAction' })).toEqual({ ok: false, reason: 'invalid' }); ok(sim, { type: 'finaleAction', grade: 'miss' }); expect(a.s.finale).toBe('stamp27B');
    ok(sim, { type: 'finaleAction', grade: 'perfect' }); expect(a.s.finale).toBe('handOver'); expect(a.s.form27).toBeNull(); checkInvariants(a.s);
    for (const [phase, ticks] of [['handOver', HAND_OVER_TICKS], ['ending', ENDING_TICKS]] as const) for (let i = 0; i < ticks; i++) {
      expect(a.s.finale).toBe(phase); if (i % 100 === 0) expect(sim.dispatch({ type: 'finaleAction', grade: 'ok' })).toEqual({ ok: false, reason: 'blocked' }); sim.tick(0.05);
    }
    expect(a.s.finale).toBe('done'); checkInvariants(a.s);
    const { achievements } = a.s; ok(sim, { type: 'newShift' }); const n = st(sim); expect(n).toMatchObject({ shift: 1, finale: 'none', chapter: 1, remaining: 1_000_000, form27: null, achievements });
    expect([...n.players.values()].every((p) => p.carry.length === 0)).toBe(true); checkInvariants(n); expect(createSim().load(sim.save())).toBe(true); n.money = 0; earnByHand(sim);
  };
  test('straight to the end, then a new shift', () => { finish(third()); });
  test('dropped, demolished with full hands, or leaving with its holder: it can be fetched again', () => {
    const a = third(); printed(a); finish(a);
    const b = third(); print(b); b.s.players.get('p-a')!.carry = goods(b.s, b.s.player.carryMax); ok(b.sim, { type: 'demolish', uid: b.press }, 'p-a'); expect(b.s.form27).toBeNull(); b.press = b.build('handPress', 0, 8); finish(b);
    const c = third(); printed(c); ok(c.sim, { type: 'give', to: 'p-a', max: 9 }); ok(c.sim, { type: 'leave' }, 'p-a'); expect(c.s.form27).toBeNull();
    expect(c.sim.apply({ type: 'finaleAction' }, 'p-a').ok).toBe(false); finish(c); // the one who left cannot take the next one either
    const d = third(); fetch(d); expect(d.sim.apply({ type: 'finaleAction' }, 'p-a')).toEqual({ ok: false, reason: 'blocked' }); ok(d.sim, { type: 'leave' }); expect(d.s.form27).toBeNull(); ok(d.sim, { type: 'join', name: '', color: 0 }); finish(d);
  });
  test('no machine swallows it, and it can be picked up wherever it got stuck', () => {
    const a = third(), { sim, s, build } = a; build('fileFurnace', -30, 0); printed(a);
    const id = s.form27!;
    for (const def of ['stampDesk', 'stampBot', 'stampHammer', 'stampCarousel', 'copier', 'counter', 'pigeonLoft', 'formCannon'] as const) { const uid = build(def, 10, -10); expect(sim.dispatch({ type: 'put', uid, max: 1 }), def).toEqual({ ok: false, reason: 'invalid' }); ok(sim, { type: 'demolish', uid }); }
    expect(sim.dispatch({ type: 'throwHit', people: 1 }).ok).toBe(false);
    // Behind a counter, then in a shelf at the end of a belt.
    const belt = build('belt', 10, 8), counter = build('counter', 10, 6); ok(sim, { type: 'put', uid: belt, max: 1 }); run(sim, 5); expect(s.machines.get(belt)!.belt[0]!.item.id).toBe(id);
    ok(sim, { type: 'demolish', uid: counter }); build('storage', 10, 7); run(sim, 5); expect(sim.machineAt(10, 7)!.output[0]!.id).toBe(id);
    ok(sim, { type: 'take', uid: sim.machineAt(10, 7)!.uid, max: 1 }); ok(sim, { type: 'finaleAction', grade: 'ok' }); expect(s.finale).toBe('handOver'); checkInvariants(s);
  });
  test('the ceremony survives saving, joining and leaving at any moment', () => {
    const a = third(), host = a.sim; printed(a); ok(host, { type: 'finaleAction', grade: 'ok' }); const guests: Sim[] = [], joinAt = [0, 1, 200, HAND_OVER_TICKS - 1, HAND_OVER_TICKS, HAND_OVER_TICKS + 1, HAND_OVER_TICKS + 500, HAND_OVER_TICKS + ENDING_TICKS - 1];
    for (let t = 0; t < HAND_OVER_TICKS + ENDING_TICKS; t++) {
      if (joinAt.includes(t)) { const g = createSim(t); expect(g.load(host.save())).toBe(true); guests.push(g); expect(host.load(host.save())).toBe(true); }
      if (t === 100 || t === HAND_OVER_TICKS + 100) for (const q of [host, ...guests]) ok(q, { type: 'leave' }, t === 100 ? 'p-a' : 'p-b');
      if (t === 150) for (const q of [host, ...guests]) ok(q, { type: 'leave' });
      expect(host.state.finale).toBe(t < HAND_OVER_TICKS ? 'handOver' : 'ending');
      host.tick(0.05); for (const g of guests) { g.tick(0.05); if (g.checksum() !== host.checksum()) throw new Error(`desync at ${t}`); }
    }
    expect(guests).toHaveLength(joinAt.length); for (const q of [host, ...guests]) { expect(q.state.finale).toBe('done'); expect(q.save()).toBe(host.save()); }
    const late = JSON.parse(a.sim.save()), other = createSim(), twin = createSim(); late.finale = 'ending'; expect(other.load(JSON.stringify(late))).toBe(true); late.finaleTicks++; expect(twin.load(JSON.stringify(late))).toBe(true); expect(twin.checksum()).not.toBe(other.checksum());
  });
  test('interns leave it alone', () => {
    const a = third(); a.build('internOffice', 4, 4); a.build('stampBot', 8, 8); print(a); run(a.sim, 40);
    expect(a.s.machines.get(a.press)!.output[0]!.id).toBe(a.s.form27); ok(a.sim, { type: 'take', uid: a.press, max: 1 }); finish(a);
  });
});
