import type { ModelFn } from '../kit';
import type { MachineId } from '@/shared/types';

export const printModels: Partial<Record<MachineId, ModelFn>> = {};
