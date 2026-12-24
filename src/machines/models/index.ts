/** Registry: machine id -> model. Built lazily on first use. */
import { MACHINES } from '@/content/machines';
import { PAL } from '@/shared/render';
import type { MachineId } from '@/shared/types';
import { Kit, type ModelData, type ModelFn } from '../kit';
import { countersModels } from './counters';
import { flowModels } from './flow';
import { funModels } from './fun';
import { paperModels } from './paper';
import { powerModels } from './power';
import { printModels } from './print';
import { refineModels } from './refine';
import { staffModels } from './staff';
import { stampModels } from './stamp';
import { transportModels } from './transport';

const ALL: Partial<Record<MachineId, ModelFn>> = {
  ...paperModels, ...printModels, ...stampModels, ...refineModels, ...countersModels, ...flowModels, ...powerModels, ...staffModels, ...funModels, ...transportModels,
};
const plain: ModelFn = (k, d) => { k.base(); k.box(0, 0.14, 0, d.w * 2 - 0.9, 1.1, d.h * 2 - 0.9, PAL.concrete); k.lamp(0, 1.24, 0); };
const cache = new Map<string, ModelData>();
export function buildModel(id: MachineId, fn: ModelFn, key: string = id): ModelData {
  let m = cache.get(key);
  if (!m) { const def = MACHINES[id], k = new Kit(def); m = k.finish(fn(k, def) ?? null); cache.set(key, m); }
  return m;
}
export const modelOf = (id: MachineId): ModelData => buildModel(id, ALL[id] ?? plain);
export const hasModel = (id: MachineId): boolean => !!ALL[id];
