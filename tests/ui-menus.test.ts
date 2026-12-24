import { beforeAll, describe, expect, test } from 'vitest';
import { MACHINES, OBJECTIVES, PERMIT_BY_ID, PERMITS, UPGRADES } from '@/content';
import { STAT_BASE, type Mods } from '@/content/effects';
import { register, t } from '@/shared/i18n';
import { MACHINE_IDS, type GameState, type Item, type Machine, type MachineId, type MachineStatus, type UpgradeBranch } from '@/shared/types';
import { analyse, type Report } from '@/ui/menus/bottleneck';
import { catalog, CATEGORIES, search, WANTED } from '@/ui/menus/catalog';
import { amountOf, effectLine, levelSteps } from '@/ui/menus/effects';
import { firstSentence, num, span } from '@/ui/menus/parts';
import { nextMilestone, sortPermits } from '@/ui/menus/permits';
import { stateOf } from '@/ui/menus/research';
import { describe as say } from '@/ui/menus/journal';
import { layoutTree } from '@/ui/menus/tree';
import { LEVEL_SPEED } from '@/sim/tuning';
import { en } from '@/ui/text/menus';

beforeAll(() => { (globalThis as { window?: unknown }).window ??= globalThis; register('en', en); });

type Row = [MachineId, number, MachineStatus?, number?, number?];
const plenty = { peoplePerSec: 0, moneyPerSec: 0, powerSupply: 100, powerDemand: 10, flowSupply: 100, flowDemand: 10 };
function office(rows: Row[], rates: Partial<GameState['rates']> = {}, chapter = 6, mods?: Partial<Mods>): Report {
  let uid = 1; const machines = new Map<number, Machine>();
  for (const [def, n, status = 'ok', waiting = 0, level = 1] of rows) for (let i = 0; i < n; i++) {
    const input: Item[] = Array.from({ length: waiting }, (_, k) => ({ id: k, kind: 'form', value: 1, refinements: [], golden: false }));
    machines.set(uid, { uid: uid++, def, x: 0, y: 0, dir: 0, level, progress: 0, input, output: [], belt: [], status, link: null });
  }
  return analyse({ machines, money: 1000, rates: { ...plenty, ...rates } }, { unlocked: (d) => MACHINES[d].chapter <= chapter, cost: (d) => MACHINES[d].baseCost, mods: { ...STAT_BASE, ...mods } as Mods });
}
const even: Row[] = [['paperTree', 10], ['printer', 10], ['stampBot', 10], ['counter', 4]];

describe('bottleneck', () => {
  test('nothing built', () => { expect(office([]).head).toMatchObject({ id: 'empty', suggestion: { def: 'wasteBin' } }); });
  test('a missing step comes before everything else', () => {
    expect(office([['paperTree', 5], ['printer', 5], ['counter', 2]]).head).toMatchObject({ id: 'missing', stage: 'stamp' });
    expect(office([['paperTree', 5], ['printer', 5], ['stampBot', 2]]).head).toMatchObject({ id: 'missing', stage: 'counter' });
  });
  test('too few stamps, with the number of machines that closes the gap', () => {
    const r = office([['paperTree', 14], ['printer', 11], ['stampBot', 4], ['counter', 5]], {}, 2);
    expect(r.head).toMatchObject({ id: 'stage', stage: 'stamp', suggestion: { kind: 'build', def: 'stampBot', n: 7 } });
    expect(r.head.have).toBeCloseTo(1.6); expect(r.head.need).toBeCloseTo(4.4); expect(r.through).toBeCloseTo(1.6);
  });
  test('level and research count', () => {
    expect(office([['stampBot', 1, 'ok', 0, 3]]).stages[2]!.cap).toBeCloseTo(0.4 * LEVEL_SPEED[2]);
    expect(office([['stampBot', 1]], {}, 6, { speedAll: 1.5, speedStamp: 2 }).stages[2]!.cap).toBeCloseTo(1.2);
  });
  test('power', () => {
    const r = office(even, { powerSupply: 10, powerDemand: 20 });
    expect(r.head).toMatchObject({ id: 'power', have: 10, need: 20, suggestion: { kind: 'build' } }); expect(r.powerFactor).toBe(0.5);
    expect(office(even, { powerSupply: 0, powerDemand: 20 }).powerFactor).toBeCloseTo(0.1);
  });
  test('footfall slows counters only', () => {
    const r = office(even, { flowSupply: 5, flowDemand: 20 });
    expect(r.head.id).toBe('flow'); expect(r.stages[2]!.eff).toBeCloseTo(4); expect(r.stages[3]!.eff).toBeCloseTo(1);
  });
  test('the pigeon loft needs no footfall', () => { expect(office([['pigeonLoft', 1]], { flowSupply: 0, flowDemand: 9 }).stages[3]!.eff).toBeCloseTo(1 / MACHINES.pigeonLoft.cycle); });
  test('jams', () => { expect(office([['paperTree', 10], ['printer', 3], ['printer', 7, 'jammed'], ['stampBot', 10], ['counter', 4]]).head).toMatchObject({ id: 'jam', count: 7 }); });
  test('a harmless jam is only noted', () => {
    const r = office([...even, ['paperTree', 1, 'jammed']]); expect(r.head.id).toBe('fine'); expect(r.rest.map((f) => f.id)).toContain('jam');
  });
  test('full here, waiting there: the way between is broken', () => {
    expect(office([['paperTree', 10], ['printer', 10, 'outputBlocked'], ['stampBot', 10, 'noInput'], ['counter', 4]]).head).toMatchObject({ id: 'link', stage: 'print' });
  });
  test('missing hands', () => {
    expect(office([['paperTree', 6], ['printer', 6], ['stampDesk', 2, 'idle', 3], ['foldingTable', 4]]).head).toMatchObject({ id: 'hand', stage: 'stamp', count: 6 });
    expect(office([['wasteBin', 1], ['handPress', 1], ['stampDesk', 1], ['foldingTable', 1]], {}, 1).head).toMatchObject({ id: 'allHand', suggestion: { kind: 'build', def: 'paperTree' } });
    expect(office([['paperTree', 6], ['printer', 6], ['stampDesk', 3], ['foldingTable', 4]], {}, 6, { autoDesk: 1 }).head.id).not.toBe('hand');
  });
  test('all fine', () => { expect(office(even).head.id).toBe('fine'); });
  test('unstamped forms make stamping optional', () => { expect(office([['paperTree', 10], ['printer', 10], ['counter', 4]], {}, 6, { acceptUnstamped: 0.35 }).head.id).toBe('fine'); });
  test('every finding has a text without open placeholders', () => {
    const all = [office([]), office([['paperTree', 5]]), office(even), office(even, { powerSupply: 1, powerDemand: 9 }), office(even, { flowSupply: 1 }), office([['paperTree', 5], ['printer', 1], ['stampBot', 5], ['counter', 3]]), office([['paperTree', 6], ['printer', 6], ['stampDesk', 2], ['foldingTable', 4]]), office([['wasteBin', 1], ['handPress', 1], ['stampDesk', 1, 'idle', 2], ['foldingTable', 1]]), office([['paperTree', 10], ['printer', 10, 'outputBlocked'], ['stampBot', 10, 'noInput'], ['counter', 4]]), office([['paperTree', 1, 'jammed'], ['printer', 1], ['stampBot', 1], ['counter', 1]])];
    for (const r of all) for (const f of [r.head, ...r.rest]) {
      const d = say(f); for (const s of [d.title, d.text, d.advice]) { expect(s).not.toMatch(/ui\.menu|[{}]|NaN|Infinity|undefined/); }
      if (f.id !== 'fine' && f.id !== 'empty') expect(t(`ui.menu.note.${f.id}`)).not.toMatch(/^ui\./);
    }
  });
});

describe('research tree', () => {
  for (const b of ['hands', 'machines', 'forms', 'counters', 'people', 'staff'] as UpgradeBranch[]) test(`${b}: every card has its own place, lines run downwards and never behind a card`, () => {
    const defs = UPGRADES.filter((u) => u.branch === b), l = layoutTree(defs), at = [...l.nodes.values()];
    expect(at).toHaveLength(defs.length); expect(new Set(at.map((p) => `${p.row}:${p.col}`)).size).toBe(defs.length); expect(l.cols).toBeLessThanOrEqual(5); expect(Math.min(...at.map((p) => p.col))).toBe(0);
    for (const e of l.edges) {
      const a = l.nodes.get(e.from)!, z = l.nodes.get(e.to)!; expect(a.row).toBeLessThan(z.row); expect(e.lane).toBeLessThan(5);
      for (const p of at) if (p.col === a.col && e.via === null) expect(p.row > a.row && p.row < z.row).toBe(false);
    }
  });
  test('card states', () => {
    const u = UPGRADES.find((x) => x.id === 'calmHand')!, s = { upgrades: {} as Record<string, number>, chapter: 1, money: 100 };
    expect(stateOf(u, s, 40)).toBe('needs'); s.upgrades.wristwork = 1; expect(stateOf(u, s, 40)).toBe('buy'); expect(stateOf(u, s, 400)).toBe('poor');
    s.upgrades.calmHand = u.maxLevel; expect(stateOf(u, s, 0)).toBe('done');
    expect(stateOf(UPGRADES.find((x) => x.chapter === 3)!, s, 0)).toBe('chapter');
  });
});

describe('texts from effects', () => {
  test('amounts', () => {
    expect(amountOf(['speedAll', 'mul', 1.1], 2)).toBe('+21%'); expect(amountOf(['handValue', 'mul', 3])).toBe('×3'); expect(amountOf(['moodBase', 'add', -5])).toBe('−5');
    expect(amountOf(['tips', 'add', 0.75])).toBe('+75%'); expect(amountOf(['autoBin', 'add', 1])).toBe('');
  });
  test('cheaper is good, slower is bad', () => { expect(effectLine(['costMult', 'mul', 0.85]).good).toBe(true); expect(effectLine(['costMult', 'mul', 1.15]).good).toBe(false); expect(effectLine(['speedAll', 'mul', 0.9]).good).toBe(false); });
  test('steps', () => { expect(levelSteps([['carryMax', 'add', 2]], 2, 5)![0]).toMatchObject({ now: '+4', next: '+6' }); expect(levelSteps([['autoBin', 'add', 1]], 0, 1)).toBeNull(); });
  test('every stat has a label', () => { for (const k of Object.keys(STAT_BASE)) expect(en[`ui.menu.stat.${k}`], k).toBeTruthy(); });
});

test('permits: pairs together, every pair has a heading', () => {
  const { pairs, free } = sortPermits(PERMITS); expect(pairs).toHaveLength(6); expect(pairs.length * 2 + free.length).toBe(PERMITS.length);
  for (const [a, b] of pairs) { expect(PERMIT_BY_ID.get(a.id)!.excludes).toContain(b.id); expect(en[`ui.menu.pair.${a.id}`], a.id).toBeTruthy(); }
});
test('milestones', () => { expect(nextMilestone(0)).toEqual({ at: 250, from: 0 }); expect(nextMilestone(250)).toEqual({ at: 500, from: 250 }); expect(nextMilestone(1e6)).toBeNull(); });
test('catalogue: next chapter teased, the rest counted', () => {
  const all = catalog('all', 2, (id) => MACHINES[id].chapter <= 2);
  expect(all.open.every((d) => d.chapter <= 2)).toBe(true); expect(all.teased.every((d) => d.chapter === 3)).toBe(true); expect(all.open.length + all.teased.length + all.later).toBe(MACHINE_IDS.length);
  expect(CATEGORIES.reduce((n, c) => n + catalog(c, 6, () => true).open.length, 0)).toBe(MACHINE_IDS.length);
});
test('search finds names first', () => {
  const hits = search('stamp', (d) => [d.id, d.category]); expect(hits[0]!.id).toBe('stampDesk'); expect(hits).toHaveLength(4); expect(search('  ', () => ['', ''])).toEqual([]);
});
test('words and numbers', () => {
  expect(firstSentence('Makes paper. Needs power.')).toBe('Makes paper.'); expect(firstSentence('Gives +1.5 flow. More.')).toBe('Gives +1.5 flow.');
  expect(num(0.42)).toBe('0.42'); expect(num(12.34)).toBe('12.3'); expect(num(18_700)).toBe('18.7K');
  expect(span(30)).toBe('30 s'); expect(span(600)).toBe('10 min'); expect(span(7260)).toBe('2 h 1 min'); expect(span(Infinity)).toContain('building');
});

test('the task mark points at machines that exist by the chapter of their objective', () => {
  for (const [id, machines] of Object.entries(WANTED)) {
    const o = OBJECTIVES.find((x) => x.id === id); expect(o, id).toBeDefined();
    expect(machines.some((m) => MACHINES[m].chapter <= o!.chapter), id).toBe(true);
  }
});
