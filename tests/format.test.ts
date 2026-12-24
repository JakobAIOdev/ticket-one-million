import { expect, test } from 'vitest';
import { fmt } from '@/shared/i18n';
test('numbers roll over into the next unit', () => {
  expect([9999, 10_000, 18_700, 999_949, 999_960, 1_000_000, 999_960_000].map(fmt)).toEqual(['9,999', '10K', '18.7K', '999.9K', '1M', '1M', '1B']);
});
