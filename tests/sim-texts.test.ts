import { expect, test } from 'vitest';
import { MACHINE_IDS } from '@/shared/types';
import { COUNTER_COVER, MACHINES } from '@/content/machines';
import { STAT_BASE, type Effect } from '@/content/effects';
import { UPGRADES } from '@/content/upgrades';
import { PERMITS } from '@/content/permits';
import { ACHIEVEMENTS } from '@/content/achievements';
import { FINALE_OBJECTIVES, OBJECTIVES } from '@/content/objectives';
import { en } from '@/content/i18n/en';
import { labels } from '@/content/i18n/en/labels';
import { events } from '@/content/i18n/en/story';

const range = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}.${i}`);
const fields = (p: string, ids: readonly string[], f: string[]) => ids.flatMap((id) => f.map((x) => `${p}.${id}.${x}`));
const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id);
const goals = [...ids(OBJECTIVES), ...FINALE_OBJECTIVES];
// Event, status, item, branch and fail ids exist only as types; the dictionaries are typed as full Records, so tsc checks those.
const eventIds = [...new Set(Object.keys(events).map((k) => k.split('.')[1]!))];
const required = [
  ...fields('machine', MACHINE_IDS, ['name', 'desc', 'hint']),
  ...fields('upgrade', ids(UPGRADES), ['name', 'desc']),
  ...fields('permit', ids(PERMITS), ['name', 'desc']),
  ...fields('achievement', ids(ACHIEVEMENTS), ['name', 'desc']),
  ...fields('event', eventIds, ['name', 'desc', 'action', 'win', 'lose']),
  ...fields('objective', goals, ['name', 'hint']), ...goals.map((id) => `objective.${id}`),
  ...fields('chapter', ['1', '2', '3', '4', '5', '6'], ['name', 'intro', 'line1', 'line2']),
  ...range('bark', 64), ...range('bark.served', 12), ...range('bark.shoved', 12), ...range('bark.thrown', 12), ...range('bark.gold', 4),
  ...range('finale.need27B', 6), ...range('finale.stamp27B', 3), ...range('finale.handOver', 5), ...range('finale.ending', 7), ...range('finale.done', 3),
  ...range('rank', 10), ...Object.values(MACHINES).map((m) => `category.${m.category}`), ...UPGRADES.map((u) => `branch.${u.branch}`),
  ...Object.keys(labels),
];
const entries = Object.entries(en);
const barks = entries.filter(([k]) => k.startsWith('bark.'));

test('every required key exists and nothing is left over', () => {
  expect(required.filter((k) => !(k in en))).toEqual([]);
  const known = new Set(required);
  expect(Object.keys(en).filter((k) => !known.has(k))).toEqual([]);
  expect(eventIds).toHaveLength(8);
});
test('no text is empty or untrimmed', () => {
  expect(entries.filter(([, v]) => !v || v !== v.trim())).toEqual([]);
});
test('texts fit their boxes', () => {
  const tooLong = (match: RegExp, max: number) => entries.filter(([k, v]) => match.test(k) && v.length > max).map(([k, v]) => `${k} ${v.length}`);
  expect(tooLong(/^bark\./, 64)).toEqual([]);
  expect(tooLong(/\.hint$/, 120)).toEqual([]);
  expect(tooLong(/^upgrade\..*\.desc$/, 120)).toEqual([]);
  expect(tooLong(/^event\..*\.action$/, 20)).toEqual([]);
});
test('only {target} is used as a placeholder, and only in objectives', () => {
  for (const [k, v] of entries) for (const p of v.match(/\{[^}]*\}?/g) ?? []) {
    expect(p, k).toBe('{target}'); expect(k).toMatch(/^objective\./);
  }
});
test('barks are unique', () => {
  expect(new Set(barks.map(([, v]) => v.toLowerCase())).size).toBe(barks.length);
});
test('the fixed finale lines are in place', () => {
  expect(en['finale.need27B.0']).toContain('You are missing Form 27B.');
  expect(en['finale.ending.6']).toBe('Next, please.');
});

/** How a text may state an effect: "15%", "3x", or the plain words for doubling and halving. */
const SHARES = new Set(['throwMult', 'doublePrint', 'goldenChance', 'laminateValue', 'bindValue', 'sealValue', 'copyValue', 'acceptUnstamped', 'tips', 'counterAdjacency', 'flowMood', 'cannonQueue', 'catMult', 'moodPower']);
const FLAGS = new Set(['autoBin', 'autoPress', 'autoDesk', 'perfectBoost', 'selfRepair', 'internManual']);
const pct = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;
function wordings([stat, op, amount]: Effect): string[] {
  if (FLAGS.has(stat)) return [];
  if (stat === 'powerFloor' || stat === 'refund') return [pct(STAT_BASE[stat] + amount), 'full price'];
  if (stat === 'copyCount') return [`${STAT_BASE.copyCount + amount} forms`];
  if (op === 'add') return [SHARES.has(stat) ? pct(amount) : `${amount}`];
  return [pct(amount - 1), `${amount}x`, ...(amount === 2 ? ['wice', 'doubled'] : amount === 0.5 ? ['half'] : [])];
}
/** Whole numbers only: "15%" must not be satisfied by "115%". */
const says = (text: string, word: string) => new RegExp(`(?<![\\d.])${word.replace('.', '\\.')}(?![\\d.]*\\d)`).test(text);

test('upgrade and permit texts quote the numbers in the effect data', () => {
  for (const [prefix, list] of [['upgrade', UPGRADES], ['permit', PERMITS]] as const) for (const x of list) for (const fx of x.effects) {
    const words = wordings(fx), text = en[`${prefix}.${x.id}.desc`]!;
    if (words.length) expect(words.some((w) => says(text, w)), `${prefix}.${x.id} (${fx.join(' ')}) should say ${words.join(' or ')}: ${text}`).toBe(true);
  }
});
test('machine texts quote the base value of refinements', () => {
  for (const [id, stat] of [['laminator', 'laminateValue'], ['binder', 'bindValue'], ['goldSealer', 'sealValue'], ['copier', 'copyValue']] as const) {
    expect(Object.entries(en).filter(([k]) => k.startsWith(`machine.${id}.`)).some(([, v]) => says(v, pct(STAT_BASE[stat]))), `${id} should say ${pct(STAT_BASE[stat])}`).toBe(true);
  }
});
test('counter texts quote how many people a form covers there', () => {
  for (const [id, cover] of Object.entries(COUNTER_COVER)) if (cover !== 1) expect(says(en[`machine.${id}.hint`]!, `${cover}x`), id).toBe(true);
});
