import type { ModelFn } from '../kit';
import type { MachineId } from '@/shared/types';

export const stampModels: Partial<Record<MachineId, ModelFn>> = {};
