import { expect, test } from 'vitest';
import { MACHINE_IDS } from '@/shared/types';
import { heightOf, isFlat } from '@/player/solids';
import { modelOf } from '@/machines/models';
import { BELT_TOP } from '@/machines/kit';

test('collision heights follow the models', () => {
  expect(heightOf('belt')).toBe(BELT_TOP);
  for (const id of MACHINE_IDS) if (!isFlat(id)) expect(Math.abs(heightOf(id) - modelOf(id).height), id).toBeLessThan(0.35);
});
