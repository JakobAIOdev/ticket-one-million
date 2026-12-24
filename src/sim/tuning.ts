import { CHAPTER_END } from '@/shared/queuePath';
import type { EventId } from '@/shared/types';

/** Balance numbers that are not per machine. Index = level - 1 or chapter - 1. */
export const LEVEL_SPEED = [1, 1.3, 1.65, 2.1, 2.7] as const;
export const LEVEL_POWER = [1, 1.2, 1.45, 1.75, 2.1] as const;
/** Price of the step from level n to n+1, times the base cost. */
export const LEVEL_COST = [1.5, 5, 15, 45] as const;
export const MAX_LEVEL = 5;
/** Groschen per person served. */
export const FEE = [1, 1, 1, 1, 1, 1] as const;
/**
 * The end of the queue moves away, so the same ropes and slides bring fewer people per second.
 * Values at the end of each chapter; in between it changes gradually, so nothing drops when a chapter begins.
 */
export const FLOW_DISTANCE = [1, 1, 0.75, 0.16, 0.032, 0.016];
/**
 * Whoever has waited longer brings a thicker case, so the same form covers fewer people. Hits every counter and every throw alike;
 * the big machines, refinement and new forms are the answer to it. Gradual like FLOW_DISTANCE.
 */
export const CASE_COVER = [1, 0.66, 0.5, 0.25, 0.075, 0.04];
function ease(table: readonly number[], chapter: number, remaining: number): number {
  if (chapter < 2) return 1;
  const from = CHAPTER_END[chapter - 2]!, to = CHAPTER_END[chapter - 1]!, a = table[chapter - 2]!, b = table[chapter - 1]!;
  return a + (b - a) * Math.min(1, Math.max(0, (from - remaining) / (from - to)));
}
export const flowDistance = (chapter: number, remaining: number): number => ease(FLOW_DISTANCE, chapter, remaining);
export const caseCover = (chapter: number, remaining: number): number => ease(CASE_COVER, chapter, remaining);
/** Smallest event payout per chapter. */
export const EVENT_BASE = [25, 200, 2500, 25_000, 250_000, 500_000] as const;
/** Payout of an event in seconds of current income. */
export const EVENT_SECONDS = 30;
export const EVENT_CHAPTER: Record<EventId, number> = {
  queueJumper: 1, windyDay: 1, goldenApplicant: 1, lostChild: 1, lunchBreak: 2, paperJam: 2, tourBus: 2, inspector: 2,
};
export const EVENT_TIME: Record<EventId, number> = {
  queueJumper: 35, windyDay: 30, goldenApplicant: 40, lostChild: 60, lunchBreak: 45, paperJam: 60, tourBus: 45, inspector: 50,
};
/** Cells per second and minimum gap between items, in cells. */
export const BELT_SPEED = { belt: 1.5, fastBelt: 4, splitter: 4, merger: 4, tunnel: 4 } as const;
export const BELT_GAP = 0.25;
export const TUNNEL_RANGE = 8;
export const CANNON_SALVO = 4;
/** Copying something worth less than this is refused by the copier; it passes through. */
export const COPY_MIN = 0.6;
/** Speed of hand tools that work on their own, relative to the machine's cycle. */
export const AUTO_SPEED = 0.5;
/** Each perfect stamp in a row makes the next one worth this much more, up to ten in a row. */
export const COMBO_STEP = 0.05;
export const COMBO_MAX = 10;
export const INTERN_SPEED = 3;
export const SHOVE_SECONDS = 0.6;
export const INSPECTOR_PERMITS = 4;
/** Where the player talks to Counter 1, which floats down for the occasion. Same spot as FINALE_SPOT in src/crowd/finale.ts. */
export const FINALE_POS = { x: 0, z: 44.5 } as const;
/** Length of the ceremony, matched to the staging: 22 s until the cap is yours, 60 s until she has left. */
export const HAND_OVER_TICKS = 22 * 20;
export const ENDING_TICKS = 60 * 20;

/** What each new shift (New Game+) adds: machine speed and Groschen as shares, starting money in Groschen. */
export const SHIFT_SPEED = 0.2;
export const SHIFT_MONEY = 0.25;
export const SHIFT_START_MONEY = 100;
