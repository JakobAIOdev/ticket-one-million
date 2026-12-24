/** Analytic estimate of a factory's output. The bot uses it to compare purchases, like a player with a good gut feeling. */
import { COUNTER_COVER, MACHINES } from '../src/content/machines';
import type { Mods } from '../src/content/effects';
import type { MachineId } from '../src/shared/types';
import { AUTO_SPEED, BELT_GAP, BELT_SPEED, CANNON_SALVO, caseCover, FEE, flowDistance, LEVEL_POWER, LEVEL_SPEED } from '../src/sim/tuning';

export interface Part { def: MachineId; level: number }
/**
 * A production line. Several machines of the same type stand side by side between a splitter and a merger.
 * `belts` describes its weakest belt, `n` how many there are. A line that ends in tube mail feeds the hubs.
 */
export interface LinePlan { parts: Part[]; belt: Part; n: number }
export interface World { mods: Mods; lines: LinePlan[]; aux: Part[]; /** Big counters at the far end of tube lines. */ hubs: Part[]; chapter: number; remaining: number; hand: number; interns: number }
export interface Estimate { people: number; money: number; supply: number; flow: number; power: number; mood: number; /** Share of the hubs' capacity in use. */ hubLoad: number; goods: number }

const softMin = (...v: number[]): number => { let s = 0; for (const x of v) { if (x <= 0) return 0; s += (1 / x) ** 5; } return (1 / s) ** 0.2; };
const lv = (p: Part): number => LEVEL_SPEED[p.level - 1]!;

export function estimate(w: World): Estimate {
  const m = w.mods; let supply = 0, demand = 0, flow = 0, mood = m.moodBase - 6 * (w.chapter - 1);
  const all = [...w.aux, ...w.hubs, ...w.lines.flatMap((l) => l.parts)];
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
  /** Items per second of one machine. */
  const rate = (p: Part): number => {
    const d = MACHINES[p.def], v = (lv(p) * m.speedAll * (d.power < 0 ? power : 1)) / d.cycle;
    switch (d.category) {
      case 'paper': return v * m.speedPaper; case 'print': return v * m.speedPrint; case 'stamp': return v * m.speedStamp; case 'refine': return v * m.speedRefine;
      case 'counter': return v * m.speedCounter * cheer * m.counterBatch;
      default: return p.def === 'tubeMail' ? v * m.tubeSpeed : p.def === 'formCannon' ? v * m.tubeSpeed * CANNON_SALVO : v;
    }
  };
  const cases = m.peoplePerForm * caseCover(w.chapter, w.remaining);
  let goods = w.hand, direct = 0, tubed = 0, tubedValue = 0;
  for (const l of w.lines) {
    let value = cases * (1 + Math.min(1, m.goldenChance) * (m.goldenValue - 1)), count = 1; const rates: number[] = [];
    for (let i = 0; i < l.parts.length;) {
      const p = l.parts[i]!; let v = 0; while (i < l.parts.length && l.parts[i]!.def === p.def) v += rate(l.parts[i++]!); // side by side
      const d = MACHINES[p.def], self = p.def === 'handPress' ? m.autoPress : p.def === 'stampDesk' ? m.autoDesk : p.def === 'wasteBin' ? m.autoBin : 0; rates.push((v * (d.manual ? (self > 0 ? AUTO_SPEED : 0) : 1)) / count); // in units of the line's first good
      if (d.category === 'print') count *= 1 + Math.min(1, m.doublePrint);
      if (p.def === 'copier') { count *= m.copyCount; value *= m.copyValue; }
      if (p.def === 'laminator') value *= 1 + m.laminateValue;
      if (p.def === 'binder') value *= 1 + m.bindValue;
      if (p.def === 'goldSealer') value *= 1 + m.sealValue;
    }
    if (l.n > 0) rates.push(((BELT_SPEED[l.belt.def as 'belt' | 'fastBelt'] * lv(l.belt) * m.beltSpeed) / BELT_GAP) / count);
    const end = l.parts[l.parts.length - 1]!.def, out = softMin(...rates) * count;
    if (end === 'tubeMail') { tubed += out; tubedValue += out * value; }
    else if (end === 'formCannon') direct += out * value * m.cannonQueue;
    else if (end === 'pigeonLoft') direct += out * value * m.pigeonValue;
    else goods += out * value * (COUNTER_COVER[end] ?? 1);
  }
  let capacity = 0, cover = 0; for (const h of w.hubs) { const r = rate(h); capacity += r; cover += r * COUNTER_COVER[h.def]!; }
  if (tubed > 0 && capacity > 0) goods += tubedValue * (softMin(tubed, capacity) / tubed) * (cover / capacity);
  const people = softMin(goods, flow) + direct;
  return { people, money: people * FEE[w.chapter - 1]! * m.money * (1 + (m.tips * mood) / 100), supply, flow, power: demand > 0 ? supply / demand : 9, mood, hubLoad: capacity > 0 ? tubed / capacity : 0, goods };
}
