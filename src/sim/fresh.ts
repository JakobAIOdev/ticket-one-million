import { STAT_BASE } from '@/content/effects';
import { LOCAL_PLAYER, TOTAL_PEOPLE, type Dir, type Machine, type MachineId, type PlayerState } from '@/shared/types';
import { playerStats } from './mods';
import { SAVE_VERSION } from './save';
import type { Extra, SimState } from './state';

export const newExtra = (paid: number): Extra => ({ paid, rr: 0, want: [-9, -9, -9, -9], jam: 0, starve: 0 });
export const newMachine = (uid: number, def: MachineId, x: number, y: number, dir: Dir): Machine =>
  ({ uid, def, x, y, dir, level: 1, progress: 0, input: [], output: [], belt: [], status: 'idle', link: null });
export const newPlayer = (id: string, name = '', color = 0x3f7fd0): PlayerState => ({ id, name, color, online: true, carry: [] });

/** The four hand tools every shift starts with, close to the spawn. Free, so refunding them yields nothing. */
const STARTER: [MachineId, number, number][] = [['wasteBin', -4, 13], ['handPress', -2, 12], ['stampDesk', 1, 12], ['foldingTable', 3, 13]];

export function freshState(seed: number, shift = 0): SimState {
  const s: SimState = {
    version: SAVE_VERSION, time: 0, tick: 0, remaining: TOTAL_PEOPLE, money: 0, permits: 0, chapter: 1,
    machines: new Map(), extra: new Map(), interns: [], jobs: [], flights: [], upgrades: {}, ownedPermits: [], achievements: [],
    players: new Map([[LOCAL_PLAYER, newPlayer(LOCAL_PLAYER)]]), clocks: new Map([[LOCAL_PLAYER, { op: 0, shove: 0 }]]),
    mood: 50, rates: { peoplePerSec: 0, moneyPerSec: 0, powerSupply: 0, powerDemand: 0, flowSupply: 0, flowDemand: 0 },
    player: playerStats({ ...STAT_BASE }), rng: seed | 0, nextId: 1,
    event: null, objective: null, finale: 'none', shift,
    stats: { served: 0, earned: 0, stamped: 0, perfect: 0, thrown: 0, built: 0, shoved: 0 },
    buffs: { gong: 0, confetti: 0, metronome: 0, lunch: 0, bus: 0, child: 0, gold: 0 },
    crowd: 10, nextEvent: 240, eventMachine: null, objectiveIndex: 0, milestone: 0, inspectorPermits: 0,
    tally: {
      operated: {}, servedBy: {}, put: 0, taken: 0, given: 0, moved: 0, levelUps: 0, demolished: 0,
      refined: { laminated: 0, bound: 0, sealed: 0 }, copies: 0, golden: 0, events: {}, eventsWon: 0,
      belted: 0, handsFree: 0, hauled: 0, cannonShots: 0, tubeSends: 0, combo: 0, bestCombo: 0, dropped: 0, consumed: 0, created: 0,
    },
    form27: null, touched: [], finaleTicks: 0, avgValue: 1, batch: { people: 0, money: 0 },
  };
  for (const [def, x, y] of STARTER) { const uid = s.nextId++; s.machines.set(uid, newMachine(uid, def, x, y, 0)); s.extra.set(uid, newExtra(0)); }
  return s;
}
