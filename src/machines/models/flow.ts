import type { ModelFn } from '../kit';
import type { MachineId } from '@/shared/types';

export const flowModels: Partial<Record<MachineId, ModelFn>> = {};
