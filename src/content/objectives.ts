import type { MachineId } from '@/shared/types';
import type { SimState } from '@/sim/state';

/** Where the marker goes: nearest machine of a kind, the throwing strand, or nowhere. */
export type MarkerSpot = MachineId | 'queue' | null;
export interface ObjectiveData {
  id: string; target: number;
  progress: (s: SimState) => number;
  marker: MarkerSpot;
  /** Small one-off payment. */
  reward: number;
  /** The goal is a chapter's end; also completes when a later chapter is reached. */
  chapter: number;
}
export const countOf = (s: SimState, ...ids: MachineId[]): number => { let n = 0; for (const m of s.machines.values()) if (ids.includes(m.def)) n++; return n; };
const ops = (id: MachineId) => (s: SimState) => s.tally.operated[id] ?? 0;
const has = (...ids: MachineId[]) => (s: SimState) => countOf(s, ...ids);
const served = (s: SimState) => s.stats.served;
const levels = (s: SimState) => { let n = 0; for (const k in s.upgrades) n += s.upgrades[k]!; return n; };
const by = (id: string) => (s: SimState) => s.tally.servedBy[id] ?? 0;
const o = (chapter: number, id: string, target: number, progress: (s: SimState) => number, marker: MarkerSpot = null, reward = 0): ObjectiveData => ({ id, target, progress, marker, reward, chapter });

/** One at a time, in order. Goals already met are skipped silently. */
export const OBJECTIVES: readonly ObjectiveData[] = [
  o(1, 'pullPaper', 3, ops('wasteBin'), 'wasteBin'),
  o(1, 'printForms', 3, ops('handPress'), 'handPress'),
  o(1, 'stampForms', 3, ops('stampDesk'), 'stampDesk'),
  o(1, 'serveFirst', 3, by('foldingTable'), 'foldingTable', 8),
  o(1, 'firstUpgrade', 1, levels, null, 5),
  o(1, 'throwForms', 3, (s) => s.stats.thrown, 'queue', 15),
  o(1, 'levelMachine', 1, (s) => s.tally.levelUps, 'stampDesk', 15),
  o(1, 'perfectStamps', 5, (s) => s.stats.perfect, 'stampDesk', 20),
  o(1, 'autoBin', 1, (s) => s.upgrades['autoBin'] ?? 0, null, 20),
  o(1, 'paperTree', 1, has('paperTree'), null, 30),
  o(1, 'selfWork', 2, (s) => (s.upgrades['autoPress'] ?? 0) + (s.upgrades['autoDesk'] ?? 0), null, 40),
  o(1, 'firstBelt', 5, (s) => s.tally.belted, 'paperTree', 40),
  o(1, 'handsFree', 1, (s) => s.tally.handsFree, 'foldingTable', 80),
  o(1, 'serve100', 100, served, 'foldingTable', 40),
  o(1, 'chapter1', 500, served, 'foldingTable', 150),
  o(2, 'hamster', 1, has('hamsterWheel'), null, 50),
  o(2, 'printer', 1, has('printer'), 'paperTree', 60),
  o(2, 'stampBot', 1, has('stampBot'), 'printer', 80),
  o(2, 'realCounter', 1, has('counter'), null, 120),
  o(2, 'serve1500', 1500, served, 'counter', 300),
  o(2, 'callPeople', 4, (s) => countOf(s, 'rope') + (s.upgrades['loudspeaker'] ?? 0), null, 200),
  o(2, 'secondLine', 3, has('printer'), 'printer', 300),
  o(2, 'serve5000', 5000, served, 'counter', 600),
  o(2, 'chapter2', 10_000, served, null, 1500),
  o(3, 'internOffice', 1, has('internOffice'), null, 600),
  o(3, 'paperMill', 1, has('paperMill'), null, 800),
  o(3, 'shareOut', 2, (s) => Math.min(1, countOf(s, 'splitter')) + Math.min(1, countOf(s, 'merger')), 'paperMill', 800),
  o(3, 'windmill', 1, has('windmill'), null, 800),
  o(3, 'goodMood', 60, (s) => Math.floor(s.mood), null, 1000),
  o(3, 'stampHammer', 1, has('stampHammer'), null, 1200),
  o(3, 'laminate', 50, (s) => s.tally.refined.laminated, 'laminator', 2000),
  o(3, 'doubleCounter', 1, has('doubleCounter'), null, 2500),
  o(3, 'serve40k', 40_000, served, null, 5000),
  o(3, 'chapter3', 100_000, served, null, 15_000),
  o(4, 'peopleFlow', 60, (s) => Math.floor(s.rates.flowSupply), null, 12_000),
  o(4, 'rotaryPress', 1, has('rotaryPress'), null, 12_000),
  o(4, 'copyForms', 200, (s) => s.tally.copies, 'copier', 12_000),
  o(4, 'tubeOrCannon', 1, (s) => s.tally.tubeSends + s.tally.cannonShots, 'formCannon', 15_000),
  o(4, 'furnace', 1, has('fileFurnace'), null, 15_000),
  o(4, 'driveIn', 1, has('driveIn'), null, 20_000),
  o(4, 'tubeHub', 3, (s) => { let n = 0; for (const m of s.machines.values()) if (m.def === 'tubeMail' && m.link !== null) n++; return n; }, 'driveIn', 25_000),
  o(4, 'bindForms', 200, (s) => s.tally.refined.bound, 'binder', 30_000),
  o(4, 'serve250k', 250_000, served, null, 40_000),
  o(4, 'chapter4', 400_000, served, null, 100_000),
  o(5, 'peopleCannon', 1, has('peopleCannon'), null, 100_000),
  o(5, 'pulpPlant', 1, has('pulpPlant'), null, 100_000),
  o(5, 'stampCarousel', 1, has('stampCarousel'), null, 120_000),
  o(5, 'goldSeal', 300, (s) => s.tally.refined.sealed, 'goldSealer', 200_000),
  o(5, 'megaCounter', 1, has('megaCounter'), null, 200_000),
  o(5, 'serve700k', 700_000, served, null, 300_000),
  o(5, 'chapter5', 900_000, served, null, 500_000),
  o(6, 'chapter6', 1_000_000, served, null, 0),
];
/** Shown while `finale` runs, one per step (need27B has two). */
export const FINALE_OBJECTIVES = ['finaleTalk', 'finalePrint', 'finaleStamp', 'finaleHandOver'] as const;
/** People served at which one permit is granted. */
export const PERMIT_MILESTONES: readonly number[] = [
  250, 500, 2000, 5000, 10_000, 25_000, 50_000, 75_000, 100_000, 160_000, 230_000, 310_000, 400_000, 500_000, 600_000, 700_000, 800_000, 900_000,
];
