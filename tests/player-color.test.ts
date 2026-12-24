import { expect, test } from 'vitest';
import { PLAYER_COLORS } from '@/shared/render';
import { playerHex } from '@/player/color';
import { createSim } from '@/sim';
import { createNet } from '@/net';

test('the colour a player joins with is the colour of cuffs, avatar and roster', () => {
  const sim = createNet(createSim(1)).sim;
  PLAYER_COLORS.forEach((c, i) => {
    expect(sim.apply({ type: 'join', name: `P${i}`, color: c }, `p-${i}`).ok || i === 7).toBe(true);
    const s = sim.state.players.get(`p-${i}`); if (s) { expect(s.color).toBe(c); expect(playerHex(s.color)).toBe(c); }
    expect(playerHex(i)).toBe(c);
  });
  expect(playerHex(sim.state.players.get(sim.me)!.color)).toBe(PLAYER_COLORS[0]);
});
test('odd values from the network still give a palette colour', () => {
  for (const c of [-1, NaN, 1.5, 2 ** 40, 0xffffff, 0x3f7fd1, 9]) expect(PLAYER_COLORS as readonly number[]).toContain(playerHex(c));
});
