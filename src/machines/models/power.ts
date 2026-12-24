import type { ModelFn } from '../kit';
import type { MachineId } from '@/shared/types';

export const powerModels: Partial<Record<MachineId, ModelFn>> = {};
