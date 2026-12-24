import { describe, expect, test } from 'vitest';
import { en as content } from '@/content/i18n/en';
import { PLAYER_COLORS } from '@/shared/render';
import { en } from '@/ui/text/screens';
import { en as kit } from '@/ui/text/kit';
import { LINES, StageClock, type Cue } from '@/audio/stage';
import { UI_TEXT } from '@/ui/i18n';
import { createSim } from '@/sim';
import type { GameState } from '@/shared/types';
import { BADGES, CARD_TIME, CHAPTER_NEWS, CardQueue, Director, SCRIPT, actFor, colorIndex, defaultUrl, duration, importError, isLocalUrl, loadPrefs, savePrefs, validRoom, validUrl } from '@/ui/screens/logic';

const sources = import.meta.glob<string>('../src/ui/screens/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' });

describe('texts', () => {
  test('every literal key exists', () => {
    const missing = new Set<string>();
    for (const src of Object.values(sources)) for (const [, k] of src.matchAll(/'(ui\.[\w.]+)'/g)) if (!(k! in en) && !(k! in kit)) missing.add(k!);
    expect([...missing]).toEqual([]);
  });
  test('the finale script and the chapter cards have their lines', () => {
    for (const steps of Object.values(SCRIPT)) for (const s of steps) if ('key' in s) expect(s.key in content || s.key in en, s.key).toBe(true);
    expect(content['finale.ending.6']).toBeTruthy(); expect(content['finale.done.0']).toBeTruthy();
    for (const n in CHAPTER_NEWS) { expect(content[`chapter.${n}.name`]).toBeTruthy(); expect(content[`chapter.${n}.intro`]).toBeTruthy(); for (const id of CHAPTER_NEWS[n]!) expect(content[`machine.${id}.name`]).toBeTruthy(); }
    for (let i = 0; i < 10; i++) expect(content[`rank.${i}`]).toBeTruthy();
  });
});

describe('chapter cards', () => {
  const run = (q: CardQueue, sec: number, visible = true) => { const seen: (number | null)[] = []; for (let t = 0; t < sec; t += 0.05) { const p = q.step(0.05, visible); const n = p ? q.current : null; if (seen.at(-1) !== n) seen.push(n); } return seen; };
  test('come one after the other and never overlap', () => {
    const q = new CardQueue(); q.push(3); q.push(4); q.push(4); q.push(5);
    expect(run(q, 3 * CARD_TIME + 2).filter((n) => n !== null)).toEqual([3, 4, 5]);
  });
  test('wait for an open menu without losing time', () => {
    const q = new CardQueue(); q.push(2);
    expect(run(q, 10, false)).toEqual([null]);
    run(q, 2); run(q, 30, false);
    expect(q.step(0.05, true)).toBe('in');
  });
  test('unknown chapters are ignored, cards of another run are dropped', () => {
    const q = new CardQueue(); q.push(7); expect(q.step(0.1, true)).toBeNull();
    q.push(4); q.step(0.1, true); q.keepOnly(1); expect(q.step(0.1, true)).toBeNull();
  });
});

describe('finale', () => {
  test('asks for 27B only after the player has reported to the counter', () => {
    expect(actFor('need27B', 'finaleTalk')).toBeNull(); expect(actFor('need27B', 'finalePrint')).toBe('need27B');
    expect(actFor('handOver', 'finaleHandOver')).toBeNull();
  });
  test('hands out every act once, in order', () => {
    const d = new Director(); const got: string[] = [];
    const steps: Parameters<Director['sample']>[] = [['none', 'chapter6'], ['need27B', 'finaleTalk'], ['need27B', 'finalePrint'], ['need27B', 'finalePrint'], ['stamp27B', 'finaleStamp', false], ['stamp27B', 'finaleStamp', true], ['handOver', 'finaleHandOver'], ['ending', null], ['ending', null], ['done', null]];
    for (const s of steps) { const a = d.sample(...s); if (a) { got.push(a); d.taken(); } }
    expect(got).toEqual(['need27B', 'stamp27B', 'ending']);
  });
  test('an act stays due until the screen could open', () => {
    const d = new Director(); d.sample('handOver', null); expect(d.sample('ending', null)).toBeNull(); expect(d.sample('done', null)).toBe('ending');
    expect(d.sample('done', null)).toBe('ending');
  });
  test('loading: an open ending is shown, a finished one is not, a repair snapshot does not repeat it', () => {
    const d = new Director(); expect(d.sample('ending', null)).toBeNull(); expect(d.sample('done', null)).toBe('ending'); d.taken();
    d.reset(); expect(d.sample('done', null)).toBeNull();
    const e = new Director(); expect(e.sample('done', null)).toBeNull(); expect(e.sample('need27B', 'finaleTalk')).toBeNull();
    const f = new Director(); expect(f.sample('need27B', 'finalePrint')).toBeNull(); expect(f.sample('stamp27B', 'finaleStamp')).toBe('stamp27B');
  });
  test('a second shift gets its own ending', () => {
    const d = new Director(); d.sample('ending', null); d.sample('done', null); d.taken(); d.reset(); d.sample('none', null); d.sample('handOver', null);
    expect(d.sample('done', null)).toBe('ending');
  });
});

test('the real sim leads through the same acts', () => {
  const sim = createSim(1), d = new Director(), got: string[] = [];
  const look = () => { const a = d.sample(sim.state.finale, sim.state.objective?.id ?? null); if (a) { got.push(a); d.taken(); } };
  sim.tick(0.05); look();
  (sim.state as GameState).remaining = 1;
  sim.state.players.get(sim.me)!.carry.push({ id: 9999, kind: 'stamped', value: 1, refinements: [], golden: false });
  expect(sim.dispatch({ type: 'throwHit', people: 1 }).ok).toBe(true);
  for (let i = 0; i < 20; i++) { sim.tick(0.05); look(); }
  expect(sim.state.finale).toBe('need27B'); expect(got).toEqual([]);
  expect(sim.dispatch({ type: 'finaleAction' }).ok).toBe(true); look();
  expect(got).toEqual(['need27B']);
  // The printing itself belongs to the sim tests; here only the hand-over of the dialogues counts.
  const s = sim.state as GameState; const form = s.players.get(sim.me)!.carry.at(-1)!; form.kind = 'form'; s.finale = 'stamp27B'; look();
  expect(sim.dispatch({ type: 'finaleAction', grade: 'ok' }).ok).toBe(true); look();
  expect(sim.state.finale).toBe('handOver'); const c = new StageClock(); c.step(0, 'stamp27B');
  for (let i = 0; i < 2400 && (sim.state.finale !== 'done' || c.scene !== 'over'); i++) { sim.tick(0.05); c.step(0.05, sim.state.finale); look(); }
  expect(c.scene).toBe('over'); // the staged scenes come to their end
  expect(sim.state.finale).toBe('done'); expect(got.length).toBe(3);
  expect(sim.dispatch({ type: 'newShift' }).ok).toBe(true);
  expect([sim.state.shift, sim.state.money, sim.state.time, sim.state.finale]).toEqual([1, 100, 0, 'none']);
});

describe('stage clock', () => {
  const run = (c: StageClock, phase: Parameters<StageClock['step']>[1], sec: number, cues: Cue[] = []) => { for (let i = 0; i < sec * 20; i++) c.step(0.05, phase, (q) => cues.push(q)); return cues; };
  test('waits in the hand-over scene, then plays the farewell once', () => {
    const c = new StageClock(), cues: Cue[] = []; run(c, 'none', 1); run(c, 'handOver', 40, cues); expect(c.scene).toBe('hand'); expect(cues).toEqual(['take', 'slam', 'cap']);
    run(c, 'ending', 45, cues); expect(c.scene).toBe('farewell'); run(c, 'done', 18, cues); expect(c.scene).toBe('over'); expect(cues.slice(3)).toEqual(['capOn', 'suitcase', 'lift', 'arrive', 'chair', 'ticket']);
  });
  test('a quick hand-over still shows every scene, a loaded ending none, skipping ends it', () => {
    const c = new StageClock(); run(c, 'none', 1); run(c, 'handOver', 2); run(c, 'ending', 5); expect(c.scene).toBe('hand'); run(c, 'ending', 5); expect(c.scene).toBe('farewell'); c.finish(); expect(c.scene).toBe('over');
    const d = new StageClock(); run(d, 'done', 1); expect(d.scene).toBe('over'); run(d, 'none', 1); expect(d.scene).toBe('off');
  });
  test('every line has a text', () => { for (const k of [...LINES.hand, ...LINES.farewell]) expect({ ...content, ...UI_TEXT }[k[2]], k[2]).toBeTruthy(); });
});

describe('co-op form', () => {
  test('addresses and codes', () => {
    expect(validUrl(defaultUrl('localhost'))).toBe(true); expect(defaultUrl('play.example.com', true)).toBe('wss://play.example.com/relay'); expect(validUrl(defaultUrl('play.example.com', true))).toBe(true); expect(validUrl('192.168.1.5')).toBe(true); expect(validUrl('not an address')).toBe(false);
    expect(isLocalUrl('localhost:8790')).toBe(true); expect(isLocalUrl('ws://192.168.1.5:8790')).toBe(false);
    expect(validRoom('a38 klm')).toBe('A38-KLM'); expect(validRoom('A3')).toBeNull();
  });
  test('details survive a reload, blocked storage and nonsense do no harm', () => {
    const m = new Map<string, string>(); const store = () => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } });
    savePrefs(store, { name: 'Bea', color: 3, url: 'ws://10.0.0.2:8790' });
    expect(loadPrefs(store, 'ws://x')).toEqual({ name: 'Bea', color: 3, url: 'ws://10.0.0.2:8790' });
    m.set('ticket.coop', '{"name":5,"color":99,"url":"http://["}'); expect(loadPrefs(store, 'ws://x')).toEqual({ name: '', color: 0, url: 'ws://x' });
    const blocked = () => { throw new Error('blocked'); };
    expect(loadPrefs(blocked, 'ws://x').url).toBe('ws://x'); expect(() => savePrefs(blocked, { name: '', color: 0, url: '' })).not.toThrow();
  });
  test('one badge per colour, raw colours and indices both resolve', () => {
    expect(BADGES.length).toBe(PLAYER_COLORS.length); expect(new Set(BADGES).size).toBe(BADGES.length);
    expect(colorIndex(4, PLAYER_COLORS)).toBe(4); expect(colorIndex(PLAYER_COLORS[5], PLAYER_COLORS)).toBe(5); expect(colorIndex(-1, PLAYER_COLORS)).toBe(0);
  });
});
test('small helpers', () => {
  expect(duration(9375)).toBe('2 h 36 min'); expect(duration(59)).toBe('less than a minute');
  expect(importError('  ')).toBe('empty'); expect(importError('{"version":1,')).toBe('notSave'); expect(importError('{"version":0}')).toBe('damaged');
});
