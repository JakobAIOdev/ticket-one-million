import type { Sim } from '@/shared/types';
import '@/content/i18n';
import { Engine } from './engine';

export function createSim(seed = 27): Sim { return new Engine(Number.isFinite(seed) ? seed : 27); }
export { flightTime } from './engine';
export { FINALE_POS, LEVEL_SPEED, SHIFT_MONEY, SHIFT_SPEED, SHIFT_START_MONEY } from './tuning';
export type { SimState } from './state';
