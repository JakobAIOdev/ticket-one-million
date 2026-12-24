import type { AchievementDef } from '@/shared/types';
import type { SimState } from '@/sim/state';
import { countOf } from './objectives';
import type { Effect, KnownIcon } from './effects';

export interface AchievementData extends AchievementDef { check: (s: SimState) => boolean; effects: readonly Effect[] }
const MONEY: Effect[] = [['money', 'mul', 1.01]], SPEED: Effect[] = [['speedAll', 'mul', 1.005]], FLOW: Effect[] = [['flowMult', 'mul', 1.01]], HAND: Effect[] = [['handValue', 'mul', 1.05]], MOOD: Effect[] = [['moodBase', 'add', 1]];
const a = (id: string, icon: KnownIcon, effects: Effect[], check: (s: SimState) => boolean, hidden = false): AchievementData => ({ id, icon, hidden, effects, check });
const online = (s: SimState) => { let n = 0; for (const p of s.players.values()) if (p.online) n++; return n; };

export const ACHIEVEMENTS: readonly AchievementData[] = [
  a('firstServed', 'ticket', MONEY, (s) => s.stats.served >= 1),
  a('hundredServed', 'ticket', MONEY, (s) => s.stats.served >= 100),
  a('handsFree', 'gear', [['speedAll', 'mul', 1.05]], (s) => s.tally.handsFree >= 1),
  a('tenThousand', 'crowd', MONEY, (s) => s.stats.served >= 10_000),
  a('hundredThousand', 'crowd', MONEY, (s) => s.stats.served >= 100_000),
  a('halfTime', 'trophy', MONEY, (s) => s.stats.served >= 500_000),
  a('perfect10', 'target', HAND, (s) => s.stats.perfect >= 10),
  a('perfect100', 'target', HAND, (s) => s.stats.perfect >= 100),
  a('combo15', 'star', HAND, (s) => s.tally.bestCombo >= 15),
  a('handStamped500', 'stamp', HAND, (s) => s.stats.stamped >= 500),
  a('thrower', 'plane', HAND, (s) => s.stats.thrown >= 25),
  a('pitcher', 'plane', HAND, (s) => s.stats.thrown >= 250),
  a('elbowsOut', 'elbow', FLOW, (s) => s.stats.shoved >= 30),
  a('elbowGrease', 'elbow', FLOW, (s) => s.stats.shoved >= 300),
  a('builder', 'house', SPEED, (s) => s.stats.built >= 25),
  a('architect', 'house', SPEED, (s) => s.stats.built >= 250),
  a('beltTown', 'belt', SPEED, (s) => countOf(s, 'belt', 'fastBelt') >= 100),
  a('mover', 'muscle', SPEED, (s) => s.tally.moved >= 20),
  a('changeOfMind', 'recycle', MONEY, (s) => s.tally.demolished >= 50, true),
  a('firstLevel', 'wrench', SPEED, (s) => s.tally.levelUps >= 1),
  a('maxedOut', 'wrench', SPEED, (s) => { for (const m of s.machines.values()) if (m.level >= 5) return true; return false; }),
  a('fiftyLevels', 'wrench', SPEED, (s) => s.tally.levelUps >= 50),
  a('laminated1000', 'laminate', MONEY, (s) => s.tally.refined.laminated >= 1000),
  a('bound1000', 'book', MONEY, (s) => s.tally.refined.bound >= 1000),
  a('sealed1000', 'seal', MONEY, (s) => s.tally.refined.sealed >= 1000),
  a('copyRight', 'copy', SPEED, (s) => s.tally.copies >= 1000),
  a('goldenFirst', 'gold', MONEY, (s) => s.tally.golden >= 1),
  a('goldenHundred', 'gold', MONEY, (s) => s.tally.golden >= 100),
  a('bigPower', 'bolt', SPEED, (s) => s.rates.powerSupply >= 500),
  a('brownout', 'bulb', SPEED, (s) => s.rates.powerDemand >= 10 && s.rates.powerSupply < s.rates.powerDemand * 0.3, true),
  a('happyOffice', 'smile', MOOD, (s) => s.mood >= 95),
  a('grumpyOffice', 'smile', MOOD, (s) => s.mood <= 20, true),
  a('threeCats', 'cat', MOOD, (s) => countOf(s, 'officeCat') >= 3),
  a('greenThumb', 'plant', MOOD, (s) => countOf(s, 'plant') >= 10),
  a('internArmy', 'intern', MOOD, (s) => s.interns.length >= 10),
  a('gongShow', 'gong', MOOD, (s) => (s.tally.operated.gong ?? 0) >= 10),
  a('confettiStorm', 'confetti', MOOD, (s) => (s.tally.operated.confettiCannon ?? 0) >= 50),
  a('pigeonPost', 'pigeon', FLOW, (s) => (s.tally.servedBy['pigeonLoft'] ?? 0) >= 5000),
  a('eventFan', 'clock', FLOW, (s) => s.tally.eventsWon >= 5),
  a('eventLegend', 'clock', FLOW, (s) => s.tally.eventsWon >= 25),
  a('colleagues', 'heart', MOOD, (s) => online(s) >= 2),
  a('goodColleague', 'gift', HAND, (s) => s.tally.given >= 50, true),
  a('nextPlease', 'crown', MONEY, (s) => s.finale === 'done'),
];
