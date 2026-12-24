import { describe, expect, test } from 'vitest';
import { STAT_BASE } from '@/content/effects';
import { createSim, FINALE_POS, type SimState } from '@/sim';
import crowdFinale from '@/crowd/finale.ts?raw';
import type { Command, Dir, MachineId, Sim } from '@/shared/types';

const ok = (sim: Sim, c: Command) => { const r = sim.dispatch(c); expect(r, JSON.stringify(c)).toMatchObject({ ok: true }); return r.ok ? r.uid ?? 0 : 0; };
const st = (sim: Sim) => sim.state as SimState;
const run = (sim: Sim, seconds: number) => { for (let i = 0; i < seconds * 20; i++) sim.tick(0.05); };
const find = (sim: Sim, def: MachineId) => [...sim.state.machines.values()].find((m) => m.def === def)!;
/** Any machine anywhere, for free. */
function sandbox(chapter = 5) {
  const sim = createSim(1); const s = st(sim); s.chapter = chapter; s.money = 1e12; s.nextEvent = 1e9;
  for (const m of [...s.machines.values()]) sim.dispatch({ type: 'demolish', uid: m.uid });
  const build = (def: MachineId, x: number, y: number, dir: Dir = 0) => ok(sim, { type: 'build', def, x, y, dir });
  return { sim, s, build, at: (uid: number) => s.machines.get(uid)! };
}

describe('hand work', () => {
  test('paper to happy applicant by hand', () => {
    const sim = createSim(1), bin = find(sim, 'wasteBin').uid, press = find(sim, 'handPress').uid, desk = find(sim, 'stampDesk').uid, table = find(sim, 'foldingTable').uid;
    for (let i = 0; i < 4; i++) { ok(sim, { type: 'operate', uid: bin, grade: 'ok' }); run(sim, 1.5); }
    ok(sim, { type: 'take', uid: bin, max: 9 }); expect(sim.state.players.get('local')!.carry).toHaveLength(4);
    ok(sim, { type: 'put', uid: press, max: 9 });
    for (let i = 0; i < 4; i++) { ok(sim, { type: 'operate', uid: press, grade: 'ok' }); run(sim, 1); }
    ok(sim, { type: 'take', uid: press, max: 9 }); ok(sim, { type: 'put', uid: desk, max: 9 });
    expect(sim.dispatch({ type: 'put', uid: table, max: 1 })).toEqual({ ok: false, reason: 'empty' });
    for (const grade of ['miss', 'perfect', 'ok', 'perfect', 'ok'] as const) { ok(sim, { type: 'operate', uid: desk, grade }); run(sim, 1); }
    ok(sim, { type: 'take', uid: desk, max: 9 }); ok(sim, { type: 'throwHit', people: 1 }); ok(sim, { type: 'put', uid: table, max: 9 });
    run(sim, 10);
    expect(sim.state.stats.served).toBeCloseTo(4 + STAT_BASE.throwMult); expect(sim.state.stats.perfect).toBe(2); expect(sim.state.money).toBeGreaterThan(5);
  });
});

describe('belts', () => {
  test('a full belt runs at its rated speed without gaps smaller than the spacing', () => {
    const { sim, s, build, at } = sandbox();
    const shelf = build('storage', 0, 10); const first = build('belt', 0, 9);
    for (let y = 8; y > 0; y--) build('belt', 0, y);
    const end = build('storage', 0, 0);
    s.machines.get(shelf)!.output = Array.from({ length: 60 }, (_, i) => ({ id: 9000 + i, kind: 'paper' as const, value: 1, refinements: [], golden: false }));
    run(sim, 8);
    for (const m of s.machines.values()) for (let i = 1; i < m.belt.length; i++) expect(m.belt[i - 1]!.t - m.belt[i]!.t).toBeGreaterThan(0.249);
    expect(at(first).belt.length).toBeGreaterThan(0);
    expect(at(end).output.length).toBeGreaterThan(9); // 6 per second after 6 s on the way
    expect(at(end).output.length).toBeLessThan(15);
    run(sim, 20); expect(at(end).output.map((i) => i.id)).toEqual(Array.from({ length: 60 }, (_, i) => 9000 + i));
  });
  test('merger takes turns, splitter shares evenly', () => {
    const { sim, build, at } = sandbox();
    const fill = (uid: number, base: number) => { at(uid).output = Array.from({ length: 60 }, (_, i) => ({ id: base + i, kind: 'paper' as const, value: 1, refinements: [], golden: false })); };
    const west = build('storage', 3, 5, 1), east = build('storage', 5, 4, 3); build('merger', 4, 5);
    fill(west, 1000); fill(east, 2000);
    build('belt', 4, 4); build('splitter', 4, 3); build('belt', 3, 3, 0); build('belt', 5, 3, 0); build('belt', 4, 2, 0);
    build('belt', 3, 2, 3); build('belt', 5, 2, 1);
    const sinks = [build('storage', 4, 1), build('storage', 2, 2, 3), build('storage', 6, 2, 1)];
    void sinks;
    run(sim, 6);
    const left = at(west).output.length, right = at(east).output.length;
    expect(60 - left).toBeGreaterThan(8); expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    const lanes = [3, 4, 5].map((x) => sim.machineAt(x, 2)!.belt.length); expect(Math.max(...lanes) - Math.min(...lanes)).toBeLessThanOrEqual(4);
  });
});

test('save and load continue bit-identically', () => {
  const { sim, build } = sandbox();
  build('hamsterWheel', -6, 8); build('hamsterWheel', -6, 10); build('paperTree', 0, 10); build('belt', 0, 9); build('printer', 0, 7); build('stampBot', 0, 6); build('counter', 0, 4); build('internOffice', 4, 4); build('handPress', 8, 8); build('paperTree', 8, 12);
  run(sim, 30);
  const copy = createSim(99); expect(copy.load(sim.save())).toBe(true); expect(copy.checksum()).toBe(sim.checksum());
  for (let i = 0; i < 4000; i++) { sim.tick(0.05); copy.tick(0.05); }
  expect(copy.save()).toBe(sim.save()); expect(sim.state.stats.served).toBeGreaterThan(5);
});

test('the sim and the crowd agree on where Counter 1 stands', () => {
  const spot = /FINALE_SPOT[^=]*=[^{]*\{\s*x:\s*(-?[\d.]+),\s*z:\s*(-?[\d.]+)/.exec(crowdFinale);
  expect(spot && { x: Number(spot[1]), z: Number(spot[2]) }).toEqual({ x: FINALE_POS.x, z: FINALE_POS.z });
});
