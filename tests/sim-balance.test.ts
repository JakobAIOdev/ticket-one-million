import { expect, test } from 'vitest';
import { play } from '../tools/balance';

test('a fast player finishes in a sensible time without dead stretches', () => {
  const r = play(1);
  expect(r.first).toBeLessThan(3); expect(r.longestGap).toBeLessThan(200);
  expect(r.done).toBeGreaterThan(95); expect(r.done).toBeLessThan(180);
  const total = Object.values(r.spend).reduce((a, b) => a + b, 0); expect(Math.max(...Object.values(r.spend)) / total).toBeLessThan(0.35);
}, 60_000);
