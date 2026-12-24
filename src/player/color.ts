import { PLAYER_COLORS } from '@/shared/render';
/** PlayerState.color is RGB from PLAYER_COLORS. Tiny numbers are palette positions; anything unknown falls back to the nearest palette colour. */
export function playerHex(color: number): number {
  if (!Number.isInteger(color) || color < 0 || color > 0xffffff) return PLAYER_COLORS[0];
  if (color < PLAYER_COLORS.length) return PLAYER_COLORS[color]!;
  let best: number = PLAYER_COLORS[0], bestD = Infinity;
  for (const c of PLAYER_COLORS) {
    const d = ((c >> 16) - (color >> 16)) ** 2 + (((c >> 8) & 255) - ((color >> 8) & 255)) ** 2 + ((c & 255) - (color & 255)) ** 2;
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}
