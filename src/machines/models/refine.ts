import type { ModelFn } from '../kit';
import type { MachineId } from '@/shared/types';

export const refineModels: Partial<Record<MachineId, ModelFn>> = {};
