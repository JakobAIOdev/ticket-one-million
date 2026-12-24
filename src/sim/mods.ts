import type { PlayerStats } from '@/shared/types';
import { ACHIEVEMENTS } from '@/content/achievements';
import { STAT_BASE, type Effect, type Mods, type Stat } from '@/content/effects';
import { PERMITS } from '@/content/permits';
import { UPGRADES } from '@/content/upgrades';
import type { SimState } from './state';
import { SHIFT_MONEY, SHIFT_SPEED } from './tuning';

const KEYS = Object.keys(STAT_BASE) as Stat[];

/** Pure function of the state, always evaluated in definition order so that every client gets the same floats. */
export function computeMods(s: SimState): Mods {
  const add = {} as Mods, mul = {} as Mods;
  for (const k of KEYS) { add[k] = STAT_BASE[k]; mul[k] = 1; }
  const apply = (fx: readonly Effect[], times: number) => {
    for (const [stat, op, amount] of fx) for (let i = 0; i < times; i++) if (op === 'add') add[stat] += amount; else mul[stat] *= amount;
  };
  for (const u of UPGRADES) apply(u.effects, s.upgrades[u.id] ?? 0);
  for (const p of PERMITS) if (s.ownedPermits.includes(p.id)) apply(p.effects, 1);
  for (const a of ACHIEVEMENTS) if (s.achievements.includes(a.id)) apply(a.effects, 1);
  mul.speedAll *= 1 + SHIFT_SPEED * s.shift;
  mul.money *= 1 + SHIFT_MONEY * s.shift;
  for (const k of KEYS) add[k] *= mul[k];
  return add;
}
export function playerStats(m: Mods): PlayerStats {
  return {
    carryMax: Math.floor(m.carryMax), walkSpeed: m.walkSpeed, jump: m.jump, reach: m.reach,
    throwPower: m.throwPower, stampSpeed: m.stampSpeed, perfectWindow: m.perfectWindow,
  };
}
