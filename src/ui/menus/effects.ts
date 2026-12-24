/** Turns content effects into short signed lines, so permits, research and achievements never quote stale numbers. */
import type { Effect, Stat } from '@/content/effects';
import { t } from '@/shared/i18n';

const FLAGS = new Set<Stat>(['perfectBoost', 'autoBin', 'autoPress', 'autoDesk', 'selfRepair', 'internManual']);
/** Added amounts that are shares, not pieces. */
const SHARES = new Set<Stat>(['throwMult', 'perfectBonus', 'powerFloor', 'refund', 'laminateValue', 'bindValue', 'sealValue', 'copyValue', 'doublePrint', 'goldenChance', 'tips', 'counterAdjacency', 'acceptUnstamped', 'flowMood', 'cannonQueue', 'catMult', 'moodPower']);
const LOWER_IS_BETTER = new Set<Stat>(['powerUse', 'costMult', 'levelCostMult']);

const round = (n: number) => Math.round(n * 10) / 10;
export const signed = (n: number, unit = ''): string => `${n < 0 ? '−' : '+'}${round(Math.abs(n)).toLocaleString('en-US')}${unit}`;

/** Total amount of an effect after `times` applications, e.g. "+25%", "x3", "+4". Empty for switches. */
export function amountOf([stat, op, amount]: Effect, times = 1): string {
  if (FLAGS.has(stat)) return '';
  if (op === 'add') return SHARES.has(stat) ? signed(amount * times * 100, '%') : signed(amount * times);
  let f = 1; for (let i = 0; i < times; i++) f *= amount;
  return f >= 2 ? `\u00d7${round(f)}` : signed(Math.abs(f - 1) >= 0.1 ? Math.round((f - 1) * 100) : Math.round((f - 1) * 1000) / 10, '%');
}
export interface EffectLine { good: boolean; amount: string; label: string }
export function effectLine(e: Effect): EffectLine {
  const up = e[1] === 'mul' ? e[2] >= 1 : e[2] >= 0;
  return { good: up !== LOWER_IS_BETTER.has(e[0]), amount: amountOf(e), label: t(`ui.menu.stat.${e[0]}`) };
}
export function effectText(e: Effect): string { const l = effectLine(e); return l.amount ? `${l.amount} ${l.label}` : l.label; }

/** What a level changes: total now and after the next one. Null for plain on/off research. */
export function levelSteps(fx: readonly Effect[], level: number, max: number): { label: string; now: string; next: string }[] | null {
  if (max === 1) return null;
  const zero = t('ui.menu.research.nothing');
  return fx.map((e) => ({
    label: t(`ui.menu.stat.${e[0]}`),
    now: level > 0 ? amountOf(e, level) : zero, next: level < max ? amountOf(e, level + 1) : '',
  }));
}
