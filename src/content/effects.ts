/**
 * Every bonus in the game is an Effect on one Stat. Upgrades apply theirs once per level,
 * permits and achievements once. `mul` multiplies, `add` adds; adds are applied before muls.
 */
export const STAT_BASE = {
  // hands
  carryMax: 6, walkSpeed: 5, jump: 5.2, reach: 3.2, throwPower: 13, stampSpeed: 1, perfectWindow: 0.16,
  /** Extra items per manual operation. */
  handBatch: 0,
  /** Value multiplier of a perfectly stamped form. */
  perfectBonus: 1.5,
  /** Value multiplier of every hand-stamped form. */
  handValue: 1,
  /** Coverage of a thrown form relative to the folding table. */
  throwMult: 1.5,
  /** People a thrown form sends running to the counters. */
  throwPull: 0,
  /** 1: a perfect stamp speeds up all machines for a moment. */
  perfectBoost: 0,
  // machines
  speedAll: 1, speedPaper: 1, speedPrint: 1, speedStamp: 1, speedRefine: 1, speedCounter: 1,
  beltSpeed: 1, tubeSpeed: 1, buffer: 1,
  autoBin: 0, autoPress: 0, autoDesk: 0,
  powerUse: 1, powerMult: 1, windMult: 1, furnaceMult: 1, powerFloor: 0.1,
  costMult: 1, levelCostMult: 1, refund: 0.75, selfRepair: 0,
  // forms
  /** People covered by a form of value 1. */
  peoplePerForm: 1,
  laminateValue: 0.4, bindValue: 0.5, sealValue: 0.75, // each: value *= 1 + x
  copyValue: 0.75, copyCount: 2, doublePrint: 0,
  goldenChance: 0, goldenValue: 5,
  // counters
  money: 1, tips: 0.3, counterBatch: 1, acceptUnstamped: 0, counterAdjacency: 0,
  // people
  flowBase: 3, flowMult: 1, politeFlow: 1, wildFlow: 1, crowdCap: 1, shovePull: 1, flowMood: 0,
  eventRate: 1, eventReward: 1, pigeonValue: 1.5, cannonQueue: 0,
  // staff
  moodBase: 50, moodFloor: 0, moodPower: 1, catMult: 1,
  internSpeed: 1, internCarry: 3, internCount: 0, internManual: 0,
  gongTime: 15, confettiPower: 1,
} as const;
export type Stat = keyof typeof STAT_BASE;
export type Effect = readonly [stat: Stat, op: 'add' | 'mul', amount: number];
export type Mods = Record<Stat, number>;

/** The complete set of icon ids used by upgrades, permits and achievements. */
export const ICONS = [
  'hand', 'pocket', 'shoe', 'stamp', 'target', 'plane', 'spring', 'muscle', 'metronome',
  'paper', 'form', 'bin', 'press', 'gear', 'oil', 'belt', 'tray', 'bulb', 'bolt', 'windmill', 'furnace', 'wrench', 'tag', 'recycle', 'tube', 'cannon', 'gauge',
  'print', 'family', 'crowd', 'globe', 'laminate', 'book', 'seal', 'gold', 'copy', 'dice',
  'smile', 'coin', 'jar', 'window', 'door', 'rope', 'megaphone', 'sign', 'chair', 'elbow', 'slide', 'net', 'gift', 'magnet', 'pigeon',
  'cup', 'intern', 'backpack', 'bed', 'pizza', 'cat', 'gong', 'confetti', 'football', 'hat', 'plant', 'music',
  'moon', 'heart', 'leaf', 'crown', 'house', 'star', 'clock', 'trophy', 'eye', 'bug', 'ticket', 'bus',
] as const;
export type KnownIcon = (typeof ICONS)[number];
