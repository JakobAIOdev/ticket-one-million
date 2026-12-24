/** Analytic estimate of a factory's output. The bot uses it to compare purchases, like a player with a good gut feeling. */
import { MACHINES } from '../src/content/machines';
import type { Mods } from '../src/content/effects';
import type { MachineId } from '../src/shared/types';
import { BELT_GAP, BELT_SPEED, FEE, flowDistance, LEVEL_POWER, LEVEL_SPEED } from '../src/sim/tuning';

export interface Part { def: MachineId; level: number }
/** A straight production line; `belts` describes its weakest belt, `n` how many there are. */
export interface LinePlan { parts: Part[]; belt: Part; n: number }
export interface World { mods: Mods; lines: LinePlan[]; aux: Part[]; chapter: number; remaining: number; hand: number; interns: number }
export interface Estimate { people: number; money: number; supply: number; flow: number; power: number; mood: number }

const softMin = (...v: number[]): number => { let s = 0; for (const x of v) { if (x <= 0) return 0; s += (1 / x) ** 5; } return (1 / s) ** 0.2; };
const lv = (p: Part): number => LEVEL_SPEED[p.level - 1]!;

export function estimate(w: World): Estimate {
  const m = w.mods; let supply = 0, demand = 0, flow = 0, mood = m.moodBase - 6 * (w.chapter - 1);
  const all = [...w.aux, ...w.lines.flatMap((l) => l.parts)];
  for (const p of all) {
    const d = MACHINES[p.def];
    if (d.power > 0) supply += d.power * lv(p) * m.powerMult * (p.def === 'windmill' ? m.windMult : p.def === 'fileFurnace' ? m.furnaceMult : 1);
    else demand -= d.power * LEVEL_POWER[p.level - 1]! * m.powerUse;
    if (d.mood) mood += d.mood > 0 ? d.mood * lv(p) * (p.def === 'officeCat' ? m.catMult : 1) : d.mood;
    if (d.flow) flow += d.flow * lv(p) * (p.def === 'rope' || p.def === 'walkway' ? m.politeFlow : m.wildFlow);
  }
  mood = Math.min(100, Math.max(m.moodFloor, mood));
  const power = demand > 0 ? Math.max(m.powerFloor, softMin(1.02, (supply + 0.01) / demand)) : 1;
  flow = (m.flowBase + flow) * flowDistance(w.chapter, w.remaining) * m.flowMult * (1 + (m.flowMood * mood) / 100);
  const cheer = 1 + ((mood - 50) / 100) * (mood > 50 ? m.moodPower : 1);
  let goods = w.hand;
  for (const l of w.lines) {
    let value = m.peoplePerForm * (1 + Math.min(1, m.goldenChance) * (m.goldenValue - 1)), count = 1; const rates: number[] = [];
    for (const p of l.parts) {
      const d = MACHINES[p.def], v = (lv(p) * m.speedAll * (d.power < 0 ? power : 1)) / d.cycle;
      const speed = d.category === 'paper' ? m.speedPaper : d.category === 'print' ? m.speedPrint : d.category === 'stamp' ? m.speedStamp : d.category === 'refine' ? m.speedRefine : m.speedCounter * cheer * m.counterBatch;
      const manual = d.manual ? 0.5 : 1;
      rates.push((v * speed * manual) / count); // in units of the line's first good
      if (d.category === 'print') count *= 1 + Math.min(1, m.doublePrint);
      if (p.def === 'copier') { count *= m.copyCount; value *= m.copyValue; }
      if (p.def === 'laminator') value *= 1 + m.laminateValue;
      if (p.def === 'binder') value *= 1 + m.bindValue;
      if (p.def === 'goldSealer') value *= 1 + m.sealValue;
    }
    if (l.n > 0) rates.push(((BELT_SPEED[l.belt.def as 'belt' | 'fastBelt'] * lv(l.belt) * m.beltSpeed) / BELT_GAP) / count);
    goods += softMin(...rates) * count * value;
  }
  const people = softMin(goods, flow);
  return { people, money: people * FEE[w.chapter - 1]! * m.money * (1 + (m.tips * mood) / 100), supply, flow, power: demand > 0 ? supply / demand : 9, mood };
}
