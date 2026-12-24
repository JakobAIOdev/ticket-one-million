/** Which machine cards the build page shows. Pure, so it can be tested. */
import { MACHINES } from '@/content/machines';
import { MACHINE_IDS, type MachineCategory, type MachineDef, type MachineId } from '@/shared/types';

export const CATEGORIES: readonly MachineCategory[] = ['paper', 'print', 'stamp', 'refine', 'transport', 'counter', 'flow', 'power', 'staff', 'fun'];
export type Divider = MachineCategory | 'all';
export interface Catalog { open: MachineDef[]; /** Next chapter: shown as silhouettes. */ teased: MachineDef[]; /** Everything after that is only counted. */ later: number; /** Chapter of the first locked card. */ firstChapter: number }

export function catalog(divider: Divider, chapter: number, unlocked: (id: MachineId) => boolean): Catalog {
  const all = MACHINE_IDS.map((id) => MACHINES[id]).filter((d) => divider === 'all' || d.category === divider)
    .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.chapter - b.chapter);
  const locked = all.filter((d) => !unlocked(d.id));
  const teased = locked.filter((d) => d.chapter <= chapter + 1);
  return { open: all.filter((d) => unlocked(d.id)), teased, later: locked.length - teased.length, firstChapter: Math.min(...locked.map((d) => d.chapter)) };
}
/** All words must occur; hits in the name come first. `textOf` returns [name, everything else]. */
export function search(q: string, textOf: (d: MachineDef) => readonly [string, string]): MachineDef[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return [];
  const hits: { d: MachineDef; score: number }[] = [];
  for (const id of MACHINE_IDS) {
    const d = MACHINES[id], [name, rest] = textOf(d), n = name.toLowerCase(), all = `${n} ${rest.toLowerCase()}`;
    if (words.every((w) => all.includes(w))) hits.push({ d, score: n.startsWith(words[0]!) ? 0 : words.every((w) => n.includes(w)) ? 1 : 2 });
  }
  return hits.sort((a, b) => a.score - b.score || a.d.chapter - b.d.chapter).map((h) => h.d);
}

/** What the current objective asks for, so that the card index can point at it. */
export const WANTED: Record<string, readonly MachineId[]> = {
  hamster: ['hamsterWheel'], paperTree: ['paperTree'], printer: ['printer'], stampBot: ['stampBot'], firstBelt: ['belt'], realCounter: ['counter'], callPeople: ['rope'], secondLine: ['printer'],
  internOffice: ['internOffice'], paperMill: ['paperMill'], windmill: ['windmill'], goodMood: ['plant', 'coffeeMachine', 'officeCat'], stampHammer: ['stampHammer'], laminate: ['laminator'], doubleCounter: ['doubleCounter'],
  peopleFlow: ['slide', 'trampoline'], rotaryPress: ['rotaryPress'], tubeOrCannon: ['formCannon', 'tubeMail'], furnace: ['fileFurnace'], driveIn: ['driveIn'], bindForms: ['binder'],
  peopleCannon: ['peopleCannon'], pulpPlant: ['pulpPlant'], stampCarousel: ['stampCarousel'], goldSeal: ['goldSealer'], megaCounter: ['megaCounter'],
};
