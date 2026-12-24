import { expect, test } from 'vitest';
import { ACHIEVEMENTS, ICONS, PERMITS, UPGRADES } from '@/content';
import { findIcon } from '@/ui/icons';
test('every content icon id has a drawing', () => {
  const ids = [...ICONS, ...[...ACHIEVEMENTS, ...PERMITS, ...UPGRADES].map((d) => d.icon), 'queueJumper', 'lunchBreak', 'inspector', 'paperJam', 'tourBus', 'goldenApplicant', 'windyDay', 'lostChild'];
  expect(ids.filter((i) => !findIcon(i))).toEqual([]);
});
