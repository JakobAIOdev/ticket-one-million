import type { EventId } from '@/shared/types';

/** Balance numbers that are not per machine. Index = level - 1 or chapter - 1. */
export const LEVEL_SPEED = [1, 1.5, 2.25, 3.4, 5] as const;
export const LEVEL_POWER = [1, 1.35, 1.8, 2.5, 3.4] as const;
/** Price of the step from level n to n+1, times the base cost. */
export const LEVEL_COST = [1.5, 3.5, 8, 18] as const;
export const MAX_LEVEL = 5;
/** Groschen per person served. */
export const FEE = [1, 1.5, 3, 6, 12, 20] as const;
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
export const INTERN_SPEED = 3;
export const SHOVE_SECONDS = 0.6;
export const INSPECTOR_PERMITS = 4;
/** Where Form 27B is handled: at the foot of the Office, in front of the doors. */
export const FINALE_POS = { x: 0, z: -84 } as const;
