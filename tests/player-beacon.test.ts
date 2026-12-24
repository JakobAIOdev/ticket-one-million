import { expect, it } from 'vitest';
import { beaconScale } from '../src/player/beacon';
it('the objective arrow leaves on arrival and stays findable from afar', () => {
  expect(beaconScale(2)).toBe(0);
  expect(beaconScale(8)).toBe(1);
  expect(beaconScale(60)).toBeGreaterThan(2);
  expect(beaconScale(1000)).toBeLessThanOrEqual(3.2);
});
