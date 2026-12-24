import { describe, expect, test } from 'vitest';
import type { Command } from '@/shared/types';
import { createSim } from '@/sim';
import { checkInvariants, goods, int, JUNK, pick, planLine, Player, rng, samples, sandbox, st, verdict } from './sim-kit';

/** A lively chapter 4 factory with goods in every kind of place and a running event. */
function lively() {
  const { sim, s, build } = sandbox(4); s.nextEvent = 5; s.permits = 9;
  sim.apply({ type: 'join', name: 'Anna', color: 1 }, 'p-anna');
  build('fileFurnace', -30, 0); build('internOffice', -26, 0); build('wasteBin', 0, 8); build('stampDesk', 2, 8);
  const tube = build('tubeMail', 10, 4), far = build('tubeMail', 15, -8); sim.dispatch({ type: 'link', uid: tube, to: far });
  const gun = build('formCannon', 12, 0), shelf = build('storage', 16, 14); sim.dispatch({ type: 'link', uid: gun, to: shelf });
  s.machines.get(tube)!.input = goods(s, 8, 'form'); s.machines.get(gun)!.input = goods(s, 24);
  const r = rng(3); for (const x of [-12, -5, 6]) for (const q of planLine(r, 4, x, 17)) sim.dispatch({ type: 'build', ...q });
  build('paperTree', -20, 10); build('printer', -16, 10);
  s.players.get('local')!.carry = goods(s, 2); s.players.get('p-anna')!.carry = goods(s, 1, 'paper');
  sim.dispatch({ type: 'buyUpgrade', id: 'pockets' }); sim.dispatch({ type: 'buyPermit', id: 'hallRunning' });
  while (!s.flights.length || !s.event || !s.interns.some((i) => i.carrying.length)) { if (s.tick > 4000) throw new Error('not lively'); if (s.event?.done) s.event.remaining = 0; if (s.tick % 40 === 0) s.machines.get(gun)!.input.push(...goods(s, Math.max(0, 8 - s.machines.get(gun)!.input.length))); if (s.tick % 100 === 0) { s.tally.dropped += s.machines.get(shelf)!.output.length; s.machines.get(shelf)!.output = []; } sim.tick(0.05); }
  return sim;
}
const JSON_LIVELY = lively().save();
const reload = () => { const sim = createSim(); expect(sim.load(JSON_LIVELY)).toBe(true); return sim; };

test('every ruined command is refused or harmless, and dry runs change nothing', () => {
  const sim = reload(); let n = 0;
  const tryOut = (c: unknown, who: unknown) => {
    const before = sim.save(), dry = sim.validate(c as Command, who as string), label = `${String(who)} ${JSON.stringify(c)}`;
    expect(sim.save(), label).toBe(before);
    const real = sim.apply(c as Command, who as string); expect(verdict(real), label).toBe(verdict(dry)); n++;
    if (real.ok) { checkInvariants(st(sim)); sim.load(before); } else expect(sim.save(), label).toBe(before);
  };
  for (const c of samples(sim)) {
    tryOut(c, 'local');
    for (const k of Object.keys(c)) { for (const v of JUNK) tryOut({ ...c, [k]: v }, 'local'); const cut = { ...c } as Record<string, unknown>; delete cut[k]; tryOut(cut, 'local'); }
    for (const who of ['p-nobody', '__proto__', 'constructor', '', 'x'.repeat(500), null, undefined, 7, {}]) if (c.type !== 'join') { expect(sim.apply(c, who as string).ok).toBe(false); }
  }
  for (const v of JUNK) { tryOut(v, 'local'); tryOut({ type: v }, 'local'); }
  for (const type of ['build', 'canBuild', 'hasOwnProperty', '__proto__']) tryOut({ type }, 'local');
  expect(n).toBeGreaterThan(500);
  for (const v of JUNK as never[]) { // queries take the same rubbish
    expect(sim.costOf(v)).toBe(Infinity); expect(sim.levelCost(v)).toBe(Infinity); expect(sim.upgradeCost(v)).toBe(Infinity); expect(sim.isUnlocked(v)).toBe(false); expect(sim.canBuild(v, v, v, v).ok).toBe(false);
  }
});

test('strangers cannot act, names are clipped, the ninth player is refused', () => {
  const sim = createSim();
  expect(sim.apply({ type: 'join', name: `A\u0000\n${'x'.repeat(300)}`, color: 1 }, 'p-1').ok).toBe(true);
  expect(sim.state.players.get('p-1')!.name).toBe(`A${'x'.repeat(23)}`);
  for (let i = 2; i < 8; i++) expect(sim.apply({ type: 'join', name: '', color: 0 }, `p-${i}`).ok).toBe(true);
  expect(sim.apply({ type: 'join', name: '', color: 0 }, 'p-9')).toEqual({ ok: false, reason: 'full' });
  sim.apply({ type: 'leave' }, 'p-1'); expect(sim.apply({ type: 'join', name: '', color: 0 }, 'p-9').ok).toBe(true);
  expect(sim.apply({ type: 'shove' }, 'p-1')).toEqual({ ok: false, reason: 'invalid' }); // offline
});

describe('load', () => {
  /** A state that was accepted must play on, take commands, and produce a save that loads again. */
  const works = (sim: ReturnType<typeof createSim>, seed: number, label: string) => {
    const p = new Player(rng(seed), 100);
    for (let t = 0; t < 40; t++) { sim.apply(p.next(sim, 'local'), 'local'); sim.tick(0.05); }
    sim.checksum(); const s = st(sim);
    for (const v of [s.money, s.remaining, s.mood, s.crowd, s.stats.served, s.stats.earned, s.rates.moneyPerSec]) expect(Number.isFinite(v), label).toBe(true);
    expect(createSim().load(sim.save()), `own save refused after ${label}`).toBe(true);
  };
  test('truncated and foreign text is refused and leaves the game alone', () => {
    const sim = reload(), before = sim.save(), r = rng(1);
    for (let i = 0; i < 120; i++) expect(sim.load(before.slice(0, int(r, before.length)))).toBe(false);
    for (const v of [...JUNK, '{}', '[]', 'null', '1', '{"version":1}', '['.repeat(1e5), `{"__proto__":{"x":1},${before.slice(1)}`]) expect(sim.load(v as string)).toBe(false);
    expect(sim.save()).toBe(before);
  });
  test('any single mutation is refused or playable', () => {
    const r = rng(9), base = JSON.parse(JSON_LIVELY) as Record<string, unknown>; let accepted = 0, refused = 0;
    const values: unknown[] = [null, -1, 0, 1, 2, 0.5, 7, 99, 1e6, 1e15, 1e300, -1e300, '', 'belt', 'ok', '__proto__', true, false, [], {}, [[]], [null], [1, 2]];
    for (let i = 0; i < 1500; i++) {
      const o = structuredClone(base) as never; let at: Record<string, unknown> = o, path = '';
      for (;;) {
        const k = pick(r, Object.keys(at)); path += `.${k}`; const v = at[k];
        if (v && typeof v === 'object' && Object.keys(v).length && r() < 0.93) { at = v as Record<string, unknown>; continue; }
        const mode = r(), w = pick(r, values);
        if (mode < 0.12) { if (Array.isArray(at)) at.splice(Number(k), 1); else delete at[k]; path += ' deleted'; }
        else if (mode < 0.2 && Array.isArray(at)) { at.push(structuredClone(v)); path += ' doubled'; }
        else { at[k] = w; path += ` = ${JSON.stringify(w)}`; }
        break;
      }
      const sim = createSim();
      try { if (sim.load(JSON.stringify(o))) { accepted++; works(sim, i, path); } else { refused++; sim.tick(0.05); } }
      catch (e) { throw new Error(`${path}: ${(e as Error).stack}`); }
    }
    expect(accepted).toBeGreaterThan(100); expect(refused).toBeGreaterThan(100);
  });
  test('targeted attacks', () => {
    type Raw = Record<string, any>; // eslint-disable-line
    const attacks: Record<string, (o: Raw) => void> = {
      'endless cycle': (o) => { o.machines[0][1].progress = 1e300; }, 'link to nowhere': (o) => { o.machines.find((m: Raw) => m[1].def === 'tubeMail')[1].link = 99999; },
      'flight to nowhere': (o) => { o.flights[0].to = 99999; }, 'flight that never lands': (o) => { o.flights[0].at = 1e15; },
      'same item twice': (o) => { o.players[0][1].carry.push(o.players[0][1].carry[0]); }, 'ids from the past': (o) => { o.nextId = 1; },
      'lost 27B': (o) => { o.form27 = 5e6; o.finale = 'stamp27B'; }, 'unknown phase': (o) => { o.finale = 'party'; }, 'unknown event': (o) => { o.event.id = 'toString'; },
      'overlapping machines': (o) => { o.machines[1][1].x = o.machines[0][1].x; o.machines[1][1].y = o.machines[0][1].y; }, 'negative objective': (o) => { o.objectiveIndex = -1; },
      'player under a wrong key': (o) => { o.players[1][0] = 'p-eve'; o.clocks[1][0] = 'p-eve'; }, 'locked out': (o) => { o.clocks[0][1].op = 1e12; }, 'infinite money': (o) => { o.money = 1e308; },
    };
    for (const [name, spoil] of Object.entries(attacks)) { const o = JSON.parse(JSON_LIVELY); spoil(o); expect(createSim().load(JSON.stringify(o)), name).toBe(false); }
    const o = JSON.parse(JSON_LIVELY); o.upgrades = { bigTrays: 100, oiling: 100, nonsense: 5 }; // clamped to what can be bought
    const sim = createSim(); expect(sim.load(JSON.stringify(o))).toBe(true); works(sim, 1, 'too many upgrades');
  });
});
