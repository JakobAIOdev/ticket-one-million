import { expect, test } from 'vitest';
import { MACHINE_IDS } from '@/shared/types';
import { MACHINES } from '@/content/machines';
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

test('upgrade texts quote the real numbers', () => {
  const plain = new Set(['autoBin', 'autoPress', 'autoDesk', 'metronome', 'selfRepair', 'crashCourse', 'emergencyPower', 'salvage', 'thirdCopy', 'comfyQueue', 'partyBudget', 'inkPassion']); // say it in words
  for (const u of UPGRADES) for (const [stat, op, amount] of plain.has(u.id) ? [] : u.effects) {
    const percent = op === 'mul' || ['throwMult', 'doublePrint', 'goldenChance', 'laminateValue', 'bindValue', 'sealValue', 'copyValue', 'acceptUnstamped', 'tips', 'counterAdjacency', 'flowMood', 'cannonQueue', 'catMult', 'moodPower'].includes(stat);
    const n = percent ? `${Math.round(Math.abs(op === 'mul' ? amount - 1 : amount) * 100)}%` : `${amount}`;
    expect(en[`upgrade.${u.id}.desc`], `${u.id} should mention ${n}`).toContain(n);
  }
});
