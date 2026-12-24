/** The bindings of src/player/input.ts and src/ui/index.tsx in one place, for display only. `mouse*` are icon ids. */
import type { FailReason, MachineId, PlayerView } from '@/shared/types';
import { ui } from '../store';

export const KEYS = {
  use: 'E', force: 'Shift', shove: 'F', drop: 'Q', rotate: 'R', demolish: 'G', move: 'V', link: 'L', levelUp: 'U',
  primary: 'mouseL', cancel: 'mouseR',
  build: 'B', research: 'T', permits: 'K', journal: 'Tab', coop: 'M', pause: 'Esc',
} as const;

export type Action = 'take' | 'put' | 'operate' | 'fix' | 'ride' | 'event' | 'finale' | null;
/** What the player module offers beyond PlayerView. Everything is optional; the HUD works without it. */
export interface PlayerInfo {
  readonly action?: Action;
  /** The ghost in build mode. */
  readonly build?: { def: MachineId; moving: boolean; reason: FailReason | null } | null;
  readonly linkFrom?: number | null;
}
export const player = (): PlayerView & PlayerInfo => ui.host.player;
