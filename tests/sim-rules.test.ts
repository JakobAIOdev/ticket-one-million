import { describe, expect, test } from 'vitest';
import { STAT_BASE } from '@/content/effects';
import { COUNTER_COVER, MACHINES } from '@/content/machines';
import { OBJECTIVES } from '@/content/objectives';
import { PERMITS } from '@/content/permits';
import { UPGRADES } from '@/content/upgrades';
import { MACHINE_IDS, type EventId, type MachineId } from '@/shared/types';
import { createSim, LEVEL_SPEED } from '@/sim';
import { computeMods } from '@/sim/mods';
import { caseCover, COPY_MIN, EVENT_CHAPTER, EVENT_TIME, LEVEL_COST, SHOVE_SECONDS } from '@/sim/tuning';
import { carry, checkInvariants, checkPromises, goods, ok, run, sandbox, st } from './sim-kit';

type Box = ReturnType<typeof sandbox>;
const withUpgrades = (chapter: number, up: Record<string, number>, permits: string[] = []) => {
  const b = sandbox(chapter); b.s.upgrades = { ...up }; b.s.ownedPermits = [...permits]; expect(b.sim.load(b.sim.save())).toBe(true);
  const s = st(b.sim); return { ...b, s, at: (uid: number) => s.machines.get(uid)! };
};

describe('money', () => {
  test('demolishing refunds the promised share of price and levels', () => {
    for (const up of [{}, { salvage: 1 }] as Record<string, number>[]) {
      const { sim, s, build } = withUpgrades(3, up), price = sim.costOf('counter'), uid = build('counter', 0, 0);
      const step = sim.levelCost(uid); expect(step).toBe(Math.max(1, Math.round(MACHINES.counter.baseCost * LEVEL_COST[0] * computeMods(s).levelCostMult)));
      const before = s.money; ok(sim, { type: 'levelUp', uid }); expect(before - s.money).toBe(step);
      const now = s.money; ok(sim, { type: 'demolish', uid }); expect(s.money - now).toBe(Math.floor((price + step) * Math.min(1, computeMods(s).refund)));
    }
  });
  test('a level comes in place: goods, position and links stay, speed follows', () => {
    const { sim, s, build, at } = sandbox(), uid = build('paperTree', 0, 0), twin = build('paperTree', 4, 0);
    at(uid).output = goods(s, 3, 'paper'); const ids = at(uid).output.map((i) => i.id);
    for (let l = 2; l <= 5; l++) ok(sim, { type: 'levelUp', uid });
    expect(at(uid)).toMatchObject({ x: 0, y: 0, level: 5 }); expect(at(uid).output.map((i) => i.id)).toEqual(ids); expect(sim.machineAt(1, 1)).toBe(at(uid));
    expect(sim.dispatch({ type: 'levelUp', uid })).toEqual({ ok: false, reason: 'full' });
    at(uid).output = []; at(twin).output = []; s.tally.dropped += 3; run(sim, MACHINES.paperTree.cycle * 1.01 / computeMods(s).speedAll);
    expect(at(uid).output.length).toBe(Math.min(MACHINES.paperTree.bufferOut, Math.floor(LEVEL_SPEED[4]))); expect(at(twin).output.length).toBe(1);
  });
});

describe('research', () => {
  test('permits: one of each pair, and only after what they require', () => {
    for (const p of PERMITS) {
      for (const x of p.excludes) expect(PERMITS.find((q) => q.id === x)!.excludes, `${p.id} / ${x}`).toContain(p.id);
      const { sim, s } = sandbox(5); s.permits = 100;
      for (const q of p.requires) { expect(sim.dispatch({ type: 'buyPermit', id: p.id })).toEqual({ ok: false, reason: 'locked' }); ok(sim, { type: 'buyPermit', id: q }); }
      const left = s.permits; ok(sim, { type: 'buyPermit', id: p.id }); expect(left - s.permits).toBe(p.cost);
      expect(sim.dispatch({ type: 'buyPermit', id: p.id })).toEqual({ ok: false, reason: 'full' });
      for (const x of p.excludes) expect(sim.dispatch({ type: 'buyPermit', id: x })).toEqual({ ok: false, reason: 'locked' });
      s.permits = 0; const other = PERMITS.find((q) => q !== p && !q.requires.length && !q.excludes.includes(p.id) && !s.ownedPermits.includes(q.id))!;
      expect(sim.dispatch({ type: 'buyPermit', id: other.id })).toEqual({ ok: false, reason: 'money' });
    }
  });
  test('upgrades: chapter, chain, price and top level', () => {
    const { sim, s } = sandbox(5); let left = [...UPGRADES];
    for (const u of left) if (u.requires.length) expect(sim.dispatch({ type: 'buyUpgrade', id: u.id }), u.id).toEqual({ ok: false, reason: 'locked' });
    s.chapter = 1; for (const u of left) if (u.chapter > 1) expect(sim.dispatch({ type: 'buyUpgrade', id: u.id }), u.id).toEqual({ ok: false, reason: 'locked' });
    s.chapter = 5; s.money = 1e20;
    for (let pass = 0; left.length && pass < 20; pass++) left = left.filter((u) => {
      if (u.requires.some((r) => !s.upgrades[r])) return true;
      for (let l = 0; l < u.maxLevel; l++) {
        const cost = sim.upgradeCost(u.id), full = s.money; s.money = cost - 1; expect(sim.dispatch({ type: 'buyUpgrade', id: u.id })).toEqual({ ok: false, reason: 'money' });
        s.money = cost; ok(sim, { type: 'buyUpgrade', id: u.id }); expect(s.money).toBe(0); s.money = full;
      }
      expect(sim.dispatch({ type: 'buyUpgrade', id: u.id })).toEqual({ ok: false, reason: 'full' }); return false;
    });
    expect(left.map((u) => u.id)).toEqual([]);
  });
});

describe('goods', () => {
  test('each refinement counts once, however often a form passes', () => {
    const { sim, s, build, at } = sandbox(), mods = computeMods(s); s.machines.clear(); s.extra.clear(); sim.load(sim.save());
    void at; build('fileFurnace', -20, 0); const f = goods(st(sim), 1)[0]!; let worth = 1;
    for (const [def, kind, stat] of [['laminator', 'laminated', 'laminateValue'], ['binder', 'bound', 'bindValue'], ['goldSealer', 'sealed', 'sealValue']] as const) {
      const uid = build(def, 0, 0), m = st(sim).machines.get(uid)!; worth *= 1 + mods[stat];
      for (let i = 0; i < 2; i++) { m.input.push(f); run(sim, MACHINES[def].cycle * 2 + 1); expect(m.output).toHaveLength(1); m.output = []; expect(f.value).toBeCloseTo(worth); }
      expect(st(sim).tally.refined[kind]).toBe(1); ok(sim, { type: 'demolish', uid });
    }
    expect(f.refinements).toEqual(['laminated', 'bound', 'sealed']);
  });
  test('the copier splits value evenly and lets worthless copies pass', () => {
    const { sim, s, build, at } = sandbox(), mods = computeMods(s); build('fileFurnace', -20, 0); const uid = build('copier', 0, 0);
    at(uid).input = [...goods(s, 1, 'form', 2), ...goods(s, 1, 'form', COPY_MIN * 0.9)]; run(sim, MACHINES.copier.cycle * 3 + 1);
    expect(at(uid).output.map((i) => i.value)).toEqual([...Array(mods.copyCount).fill(2 * mods.copyValue), COPY_MIN * 0.9]); expect(s.tally.copies).toBe(mods.copyCount - 1); checkInvariants(s);
  });
  test('open doors: counters take unstamped forms at a discount', () => {
    for (const open of [false, true]) {
      const { sim, s, build } = withUpgrades(3, open ? { openDoors: 1 } : {}), uid = build('counter', 0, 0); s.players.get('local')!.carry = goods(s, 1, 'form');
      const r = sim.dispatch({ type: 'put', uid, max: 1 }); expect(r).toEqual(open ? { ok: true, count: 1 } : { ok: false, reason: 'invalid' });
      run(sim, 5); const mods = computeMods(s); expect(s.stats.served).toBeCloseTo(open ? mods.acceptUnstamped * mods.peoplePerForm * COUNTER_COVER.counter! * caseCover(3, s.remaining) : 0);
    }
  });
  test('bigger counters get more people out of the same form', () => {
    const served = (def: MachineId) => { const { sim, s, build } = sandbox(5), uid = build(def, 0, 0); build('fileFurnace', -20, 0); s.players.get('local')!.carry = goods(s, 1); ok(sim, { type: 'put', uid, max: 1 }); run(sim, 3); return s.stats.served; };
    const table = served('foldingTable'); expect(table).toBeGreaterThan(0);
    for (const def of ['counter', 'doubleCounter', 'driveIn', 'megaCounter'] as const) expect(served(def) / table, def).toBeCloseTo(COUNTER_COVER[def]!, 2);
  });
  test('flow counts as short only when nobody is left to step up', () => {
    for (const empty of [false, true]) {
      const { sim, s, build, at } = sandbox(5), uid = build('counter', 0, 0); at(uid).level = 5; s.upgrades = { friendlyFace: 4, smallPrint: 5 }; ok(sim, { type: 'move', uid, x: 0, y: 1, dir: 0 });
      at(uid).input = goods(s, 60); if (empty) s.crowd = -50; else s.crowd = 1000; run(sim, 4); expect(s.rates.flowDemand > s.rates.flowSupply).toBe(empty);
    }
  });
  test('interns bring to a shelf or tube only what the machine at its end can use', () => {
    const { sim, s, build, at } = sandbox(5); build('fileFurnace', -20, 0); build('internOffice', 6, 4);
    const counter = build('counter', 0, 0), shelf = build('storage', 0, 2), tube = build('tubeMail', 0, 3), far = build('tubeMail', 0, 8), bin = build('paperTree', 4, 6), printer = build('printer', 8, 8);
    ok(sim, { type: 'link', uid: far, to: tube }); s.crowd = -1e6;
    at(printer).output = goods(s, 8, 'form'); at(bin).output = goods(s, 8, 'paper'); run(sim, 60);
    for (const uid of [counter, shelf, tube, far]) expect([...at(uid).input, ...at(uid).output].filter((i) => i.kind !== 'stamped'), at(uid).def).toEqual([]);
    const bot = build('stampBot', 10, 4); at(bot).output = goods(s, 8, 'stamped'); run(sim, 60);
    expect([counter, shelf, tube, far].reduce((n, uid) => n + at(uid).input.length + at(uid).output.length, 0)).toBeGreaterThan(0); checkInvariants(s);
  });
  test('a throw serves one stamped form and pays', () => {
    const { sim, s } = sandbox(1), mods = computeMods(s); const p = s.players.get('local')!; p.carry = [...goods(s, 1, 'paper'), ...goods(s, 1, 'stamped', 3), ...goods(s, 1, 'form')]; const money = s.money = 0;
    ok(sim, { type: 'throwHit', people: 1e9 }); expect(p.carry.map((i) => i.kind)).toEqual(['paper', 'form']);
    expect(s.stats.served).toBeCloseTo(3 * mods.throwMult * mods.peoplePerForm); expect(s.money).toBeGreaterThan(money); expect(s.stats.thrown).toBe(1);
    expect(sim.dispatch({ type: 'throwHit', people: 1 })).toEqual({ ok: false, reason: 'empty' }); checkInvariants(s);
  });
});

describe('belts and senders', () => {
  test('a closed loop keeps its goods moving for ever', () => {
    const { sim, s, build, at } = sandbox(); const ring = [build('belt', 0, 0, 1), build('belt', 1, 0, 2), build('belt', 1, 1, 3), build('belt', 0, 1, 0)];
    at(ring[0]!).belt = goods(s, 3).map((item, i) => ({ item, t: 0.9 - i * 0.3, from: 3 as const })); const seen = new Set<number>();
    for (let i = 0; i < 400; i++) { sim.tick(0.05); checkInvariants(s); for (const b of at(ring[2]!).belt) seen.add(b.item.id); }
    expect(seen.size).toBe(3);
  });
  test('merger and side-loaded belt serve three feeders in turn', () => {
    for (const def of ['merger', 'belt'] as const) {
      const { sim, s, build, at } = sandbox(); build(def, 0, 0); build('storage', 0, -1);
      build('belt', -1, 0, 1); build('belt', 0, 1, 0); build('belt', 1, 0, 3); // west, south, east
      const shelves = [build('storage', -2, 0, 1), build('storage', 0, 2, 0), build('storage', 2, -1, 3)].map(at); for (const m of shelves) m.output = goods(s, 40);
      run(sim, 12); const gone = shelves.map((m) => 40 - m.output.length); checkInvariants(s);
      expect(Math.min(...gone), `${def} ${gone}`).toBeGreaterThan(3); expect(Math.max(...gone) - Math.min(...gone), `${def} ${gone}`).toBeLessThanOrEqual(1);
    }
  });
  test('a splitter works around blocked outputs', () => {
    const { sim, s, build, at } = sandbox(); build('splitter', 0, 0); const src = build('storage', 0, 1); at(src).output = goods(s, 40);
    const dead = build('belt', -1, 0, 3), open = build('storage', 0, -1); run(sim, 20);
    expect(at(dead).belt.length).toBeGreaterThanOrEqual(4); expect(at(open).output.length).toBeGreaterThan(20); checkInvariants(s);
  });
  test('tunnel, tube and cannon deliver everything, also when the far end disappears', () => {
    const { sim, s, build, at } = sandbox(); build('fileFurnace', -20, 0);
    const a = build('storage', 0, 1); build('tunnel', 0, 0); build('tunnel', 0, -5); const b = build('storage', 0, -6); at(a).output = goods(s, 12);
    const t1 = build('tubeMail', 6, 0), t2 = build('tubeMail', 12, 0), g = build('formCannon', 6, 4), c = build('storage', 16, 4);
    ok(sim, { type: 'link', uid: t1, to: t2 }); ok(sim, { type: 'link', uid: g, to: c }); at(t1).input = goods(s, 6); at(g).input = goods(s, 12);
    for (let i = 0; i < 400; i++) { sim.tick(0.05); checkInvariants(s); checkPromises(sim); }
    expect([at(b).output.length, at(t2).output.length, at(c).output.length]).toEqual([12, 6, 12]);
    at(g).input = goods(s, 8); while (!s.flights.length) sim.tick(0.05);
    ok(sim, { type: 'demolish', uid: c }); expect(s.flights).toHaveLength(0); expect(at(g).link).toBeNull(); run(sim, 5); checkInvariants(s); checkPromises(sim);
  });
  test('rebuilding a belt keeps what lies on it', () => {
    const { sim, s, build, at } = sandbox(), uid = build('belt', 0, 0), item = goods(s, 1)[0]!; at(uid).belt = [{ item, t: 0.3, from: 2 }]; const money = s.money;
    const next = build('splitter', 0, 0, 1); expect(at(next).belt[0]!.item).toBe(item); expect(s.machines.has(uid)).toBe(false); expect(s.money).toBeLessThanOrEqual(money); run(sim, 1); checkInvariants(s);
    expect(sim.dispatch({ type: 'build', def: 'storage', x: 0, y: 0, dir: 0 })).toEqual({ ok: false, reason: 'blocked' });
  });
});

describe('interns', () => {
  /** An office, a full shelf, a stamp robot far away; runs until the first intern is in the wanted phase. */
  const hire = (phase: 1 | 2) => {
    const b = sandbox(3); const { sim, s, build, at } = b, home = build('internOffice', 0, 0), src = build('printer', 4, 0), dst = build('stampBot', -14, 0); at(src).output = goods(s, 6, 'form');
    for (let i = 0; i < 400 && !s.jobs.some((j) => j.phase === phase); i++) sim.tick(0.05);
    expect(s.jobs.some((j) => j.phase === phase)).toBe(true); return { ...b, home, src, dst };
  };
  const settle = (b: Box) => { for (let i = 0; i < 1200; i++) { b.sim.tick(0.05); checkInvariants(b.s); checkPromises(b.sim); } };
  test('source, target or home may vanish at any moment', () => {
    for (const phase of [1, 2] as const) for (const victim of ['home', 'src', 'dst'] as const) {
      const b = hire(phase); ok(b.sim, { type: 'demolish', uid: b[victim] }); checkInvariants(b.s); checkPromises(b.sim);
      if (victim === 'dst') { const shelf = b.build('stampBot', 8, 8); settle(b); expect(b.at(shelf).input.length + b.at(shelf).output.length).toBeGreaterThan(0); }
      else settle(b);
      if (victim === 'home') expect(b.s.interns).toHaveLength(0);
    }
  });
});

describe('office climate', () => {
  test('too little power slows machines down, emergency power sets a floor', () => {
    const made = (up: Record<string, number>, wheels: number) => {
      const { sim, s, build, at } = withUpgrades(4, up); const uid = build('rotaryPress', 0, 0); for (let i = 0; i < wheels; i++) build('windmill', -12 + i * 3, 0);
      let n = 0; for (let i = 0; i < 400; i++) { const m = at(uid); if (m.input.length < 8) m.input.push(...goods(s, 8, 'paper')); n += m.output.length; s.tally.dropped += m.output.length; m.output = []; sim.tick(0.05); }
      expect(at(uid).status).toBe(wheels ? 'ok' : 'noPower'); return n;
    };
    const none = made({}, 0), floor = made({ emergencyPower: 1 }, 0), full = made({}, 4);
    expect(none).toBeGreaterThan(0); expect(floor).toBeGreaterThan(none * 2); expect(full).toBeGreaterThan(floor); expect(none / full).toBeCloseTo(STAT_BASE.powerFloor, 1);
  });
  test('mood stays between 0 and 100 and really arrives at its goal', () => {
    const low = sandbox(4); for (let i = 0; i < 20; i++) low.build('internOffice', -30 + i * 2, 0); run(low.sim, 200); expect(low.s.mood).toBe(0);
    const high = sandbox(4); for (let i = 0; i < 40; i++) high.build('coffeeMachine', -30 + i, 0); run(high.sim, 200); expect(high.s.mood).toBe(100);
    const calm = sandbox(1); calm.s.mood = 0; run(calm.sim, 300); expect(calm.s.mood).toBe(computeMods(calm.s).moodBase); // exactly, or a goal of 60 would show 59 for ever
  });
  test('gong and confetti work, wait, and work again', () => {
    for (const [def, buff] of [['gong', 'gong'], ['confettiCannon', 'confetti']] as const) {
      const { sim, s, build } = sandbox(3), uid = build(def, 0, 0), hit = { type: 'operate', uid, grade: 'ok' } as const;
      ok(sim, hit); expect(s.buffs[buff]).toBeGreaterThan(0); expect(sim.dispatch(hit)).toEqual({ ok: false, reason: 'blocked' });
      run(sim, MACHINES[def].cycle * 0.9); expect(sim.dispatch(hit).ok).toBe(false); run(sim, MACHINES[def].cycle * 0.1 + 0.2); ok(sim, hit); expect(s.tally.operated[def]).toBe(2);
    }
  });
  test('shoving needs a breath in between, for each player alone', () => {
    const { sim, s } = sandbox(1); ok(sim, { type: 'join', name: 'A', color: 1 }, 'p-a'); const crowd = s.crowd;
    ok(sim, { type: 'shove' }); expect(s.crowd).toBeGreaterThan(crowd); expect(sim.dispatch({ type: 'shove' })).toEqual({ ok: false, reason: 'blocked' }); ok(sim, { type: 'shove' }, 'p-a');
    run(sim, SHOVE_SECONDS + 0.05); ok(sim, { type: 'shove' }); expect(s.stats.shoved).toBe(3);
  });
});

describe('events', () => {
  const start = (id: EventId, up: Record<string, number> = {}) => {
    const { sim, s, build } = withUpgrades(5, up); build('stampBot', 0, 0); build('counter', 4, 0); s.nextEvent = 0;
    for (let i = 0; i < 100_000 && s.event?.id !== id; i++) { if (s.event) s.event.remaining = 0; else s.nextEvent = 0; for (const x of s.extra.values()) x.jam = 0; sim.tick(0.05); }
    expect(s.event?.id).toBe(id); return { sim, s };
  };
  const ended = (sim: Box['sim']) => { const log: boolean[] = []; sim.on('eventEnd', (e) => log.push(e.success)); return log; };
  test.each(Object.keys(EVENT_CHAPTER) as EventId[])('%s can be won, and expires harmlessly', (id) => {
    const a = start(id), log = ended(a.sim), money = a.s.money, won = a.s.tally.eventsWon;
    if (id === 'paperJam') {
      expect(a.sim.dispatch({ type: 'eventAction' })).toEqual({ ok: false, reason: 'invalid' }); expect(a.s.machines.get(a.s.eventMachine!)!.def).toMatch(/stampBot|counter/);
      a.sim.tick(0.05); expect(a.s.machines.get(a.s.eventMachine!)!.status).toBe('jammed'); ok(a.sim, { type: 'fix', uid: a.s.eventMachine! });
    } else ok(a.sim, { type: 'eventAction' });
    expect(a.s.tally.eventsWon).toBe(won + 1); expect(a.s.money).toBeGreaterThan(money); expect(log).toEqual([true]); expect(a.sim.dispatch({ type: 'eventAction' })).toEqual({ ok: false, reason: 'empty' });
    a.s.nextEvent = 1e6; run(a.sim, 5); expect(a.s.event).toBeNull(); expect(log).toEqual([true]); checkInvariants(a.s);
    const b = start(id), log2 = ended(b.sim); run(b.sim, EVENT_TIME[id] + 1); expect(b.s.event).toBeNull(); expect(log2).toEqual([false]); expect([...b.s.extra.values()].every((x) => x.jam === 0)).toBe(true); expect(b.s.nextEvent).toBeGreaterThan(10); checkInvariants(b.s);
  });
  test('a jammed machine may be demolished, and self-repair wins alone', () => {
    const { sim, s } = start('paperJam'); ok(sim, { type: 'demolish', uid: s.eventMachine! }); sim.tick(0.05); expect(s.event).toBeNull(); checkInvariants(s);
    const auto = start('paperJam', { selfRepair: 1 }); expect(auto.s.event!.done).toBe(true); run(auto.sim, 5); expect([...auto.s.extra.values()].every((x) => x.jam === 0)).toBe(true);
  });
});

test('objectives already met are skipped, each step waits only for its own goal', () => {
  const { sim, s, build } = sandbox(5); let x = -40, y = -28, tall = 0;
  const hub: number[] = [], place = (id: MachineId) => { const d = MACHINES[id]; if (x + d.w > 40) { x = -40; y += tall; tall = 0; } if (id === 'tubeMail') hub.push(build(id, x, y)); else build(id, x, y); x += d.w; tall = Math.max(tall, d.h); };
  // Nothing done yet: the chain rests on the first goal, whatever the later ones say.
  run(sim, 1); expect(s.objective!.id).toBe(OBJECTIVES[0]!.id);
  for (const id of MACHINE_IDS) if (id !== 'belt') place(id);
  for (let i = 0; i < 5; i++) place('belt'); for (let i = 0; i < 6; i++) { place('printer'); place('peopleCannon'); place('fileFurnace'); }
  for (let i = 0; i < 5; i++) place('rope');
  while (hub.length < 4) place('tubeMail'); for (const uid of hub.slice(1)) ok(sim, { type: 'link', uid, to: hub[0]! });
  for (const u of UPGRADES) s.upgrades[u.id] = u.maxLevel;
  Object.assign(s.stats, { served: 999_999, thrown: 1e6, perfect: 1e6 }); s.tally.belted = s.tally.handsFree = 1e6; s.tally.levelUps = 1e6; s.tally.copies = 1e6; s.tally.cannonShots = 1e6; s.tally.tubeSends = 1e6;
  for (const id of MACHINE_IDS) s.tally.operated[id] = 1e6; s.tally.servedBy = { foldingTable: 1e6 }; s.tally.refined = { laminated: 1e6, bound: 1e6, sealed: 1e6 };
  expect(sim.load(sim.save())).toBe(true); const t = st(sim), before = t.money; t.mood = 100; run(sim, 2); t.mood = 100; run(sim, 1);
  expect(OBJECTIVES[t.objectiveIndex]?.id).toBe('chapter6'); expect(t.money - before).toBeLessThan(OBJECTIVES.reduce((n, o) => n + o.reward, 0)); // only the announced goal pays
});

describe('the first line', () => {
  /** Tree, press, desk and table in a row, joined by belts, hand tools working alone. */
  const line = (autoDesk: number) => {
    const a = sandbox(1); a.s.upgrades = { autoBin: 1, autoPress: 1, autoDesk };
    a.build('paperTree', 0, 16); a.build('belt', 0, 15); a.build('handPress', 0, 14); a.build('belt', 0, 13); const desk = a.build('stampDesk', 0, 12); a.build('belt', 0, 11); a.build('foldingTable', 0, 10);
    return { ...a, desk };
  };
  test('belts that lead nowhere do not count, deliveries do', () => {
    const { sim, s, build } = sandbox(1); build('paperTree', 0, 16); for (let y = 15; y > 10; y--) build('belt', 0, y);
    run(sim, 40); expect(s.tally.belted).toBe(0); build('handPress', 0, 10); run(sim, 10); expect(s.tally.belted).toBeGreaterThan(0);
  });
  test('a form nobody touched is celebrated once, a stamped-by-hand one is not', () => {
    const hand = line(0); for (let i = 0; i < 90; i++) { run(hand.sim, 1); hand.sim.dispatch({ type: 'operate', uid: hand.desk, grade: 'ok' }); }
    expect(hand.s.stats.served).toBeGreaterThan(5); expect(hand.s.tally.handsFree).toBe(0); expect(hand.s.achievements).not.toContain('handsFree'); expect(hand.s.touched.length).toBeLessThan(40);
    const auto = line(1), won: string[] = []; auto.sim.on('achievement', (e) => won.push(e.id)); run(auto.sim, 90);
    expect(auto.s.tally.handsFree).toBe(1); expect(auto.s.touched).toEqual([]); expect(won.filter((id) => id === 'handsFree')).toHaveLength(1); checkInvariants(auto.s);
  });
  test('perfect stamps in a row are worth more and more, up to ten', () => {
    const { sim, s, build, at } = sandbox(1), desk = build('stampDesk', 0, 12), worth: number[] = [];
    for (let i = 0; i < 13; i++) { at(desk).input = goods(s, 1, 'form'); at(desk).output = []; ok(sim, { type: 'operate', uid: desk, grade: 'perfect' }); worth.push(at(desk).output[0]!.value); run(sim, 2); }
    expect(worth[1]! / worth[0]!).toBeCloseTo(1.05); expect(worth[5]! / worth[0]!).toBeCloseTo(1.25); expect(worth[12]).toBeCloseTo(worth[10]!);
  });
  test('saves from before these counters still load', () => {
    const a = line(1); run(a.sim, 5); const o = JSON.parse(a.sim.save()), t = (o.state ?? o); delete t.touched; delete t.tally.belted; delete t.tally.handsFree;
    expect(createSim(3).load(JSON.stringify(o))).toBe(true);
  });
});
