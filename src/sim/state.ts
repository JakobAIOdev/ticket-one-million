import type { ActiveEvent, GameState, Item, MachineId, Refinement } from '@/shared/types';

/** Per-machine bookkeeping that the contract's Machine does not carry. Saved with the game. */
export interface Extra {
  /** Money spent on this machine, base of the refund. */
  paid: number;
  /** Splitter: next output index. Belts: side that loaded last. */
  rr: number;
  /** Belts: last tick at which each world side wanted to load. */
  want: [number, number, number, number];
  /** Seconds a jam still lasts; 0 = running. */
  jam: number;
  /** Seconds without work; the status icon only appears after a moment. */
  starve: number;
}
export interface Flight { item: Item; from: number; to: number; at: number }
export interface Job { src: number; dst: number; phase: 0 | 1 | 2; /** Items promised to dst. */ n: number; wait: number }
/** Ticks from which the player may act again. */
export interface PlayerClock { op: number; shove: number }
export type BuffId = 'gong' | 'confetti' | 'metronome' | 'lunch' | 'bus' | 'child' | 'gold';

export interface Tally {
  operated: Partial<Record<MachineId, number>>;
  /** People served per machine type; 'throw' for thrown forms. */
  servedBy: Record<string, number>;
  put: number; taken: number; given: number; moved: number; levelUps: number; demolished: number;
  refined: Record<Refinement, number>; copies: number; golden: number;
  events: Partial<Record<ActiveEvent['id'], number>>; eventsWon: number;
  /** Goods that reached a machine by belt. */
  belted: number;
  /** Forms served that no hand ever touched. */
  handsFree: number;
  hauled: number; cannonShots: number; tubeSends: number;
  /** Perfect stamps in a row, current and best. */
  combo: number; bestCombo: number;
  /** Items destroyed on purpose (drop, demolish) and by use (served, pigeons, 27B). */
  dropped: number; consumed: number; created: number;
}

export interface SimState extends GameState {
  tick: number;
  extra: Map<number, Extra>;
  flights: Flight[];
  /** Parallel to `interns`. */
  jobs: Job[];
  clocks: Map<string, PlayerClock>;
  /** Remaining seconds per buff. */
  buffs: Record<BuffId, number>;
  /** People ready to step up to a counter; fed by flow. May go slightly negative. */
  crowd: number;
  nextEvent: number;
  eventMachine: number | null;
  objectiveIndex: number;
  milestone: number;
  inspectorPermits: number;
  tally: Tally;
  /** Item id of the golden 27B, null when none exists. */
  form27: number | null;
  /** Items that went through somebody's hands; only kept until the first form gets by without. */
  touched: number[];
  /** Ticks spent in the current finale phase. */
  finaleTicks: number;
  /** Served and earned since the last rate update; commands between ticks count too. */
  batch: { people: number; money: number };
  /** Smoothed value of the forms reaching counters. */
  avgValue: number;
}
