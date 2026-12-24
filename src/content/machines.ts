import type { Dir, ItemKind, MachineCategory, MachineDef, MachineId, Port } from '@/shared/types';

/**
 * Footprints, ports and categories are part of the contract (models depend on them).
 * Numbers (cost, cycle, power, flow, mood, buffers) are tuned by the sim team.
 * Convention at dir 0: goods enter from the south (2) and leave to the north (0).
 */
const P = (dx: number, dy: number, side: Dir): Port => ({ dx, dy, side });
interface Opt {
  cost: number; growth?: number; cycle?: number; in?: ItemKind; out?: ItemKind;
  inputs?: Port[]; outputs?: Port[]; bi?: number; bo?: number;
  power?: number; flow?: number; mood?: number; manual?: boolean;
}
const m = (id: MachineId, category: MachineCategory, chapter: number, w: number, h: number, o: Opt): MachineDef => {
  const mid = Math.floor((w - 1) / 2);
  return {
    id, category, chapter, w, h, baseCost: o.cost, costGrowth: o.growth ?? 1.22, cycle: o.cycle ?? 0,
    consumes: o.in, produces: o.out,
    inputs: o.inputs ?? (o.in ? [P(mid, h - 1, 2)] : []),
    outputs: o.outputs ?? (o.out ? [P(mid, 0, 0)] : []),
    bufferIn: o.bi ?? (o.in ? 8 : 0), bufferOut: o.bo ?? (o.out ? 8 : 0),
    power: o.power ?? 0, flow: o.flow ?? 0, mood: o.mood ?? 0, manual: o.manual ?? false,
  };
};

const list: MachineDef[] = [
  m('wasteBin', 'paper', 1, 1, 1, { cost: 5, growth: 1.6, cycle: 2, out: 'paper', manual: true }),
  m('paperTree', 'paper', 1, 2, 2, { cost: 30, growth: 1.4, cycle: 2.5, out: 'paper' }),
  m('paperMill', 'paper', 3, 3, 2, { cost: 5500, growth: 1.3, cycle: 0.8, out: 'paper', power: -4 }),
  m('pulpPlant', 'paper', 5, 4, 3, { cost: 260_000, cycle: 0.08, out: 'paper', power: -25, bo: 24 }),

  m('handPress', 'print', 1, 1, 1, { cost: 8, growth: 1.6, cycle: 1.5, in: 'paper', out: 'form', manual: true }),
  m('printer', 'print', 2, 1, 2, { cost: 100, growth: 1.35, cycle: 2.5, in: 'paper', out: 'form', power: -1 }),
  m('rotaryPress', 'print', 4, 3, 2, { cost: 100_000, cycle: 0.25, in: 'paper', out: 'form', power: -10, bi: 16, bo: 16 }),

  m('stampDesk', 'stamp', 1, 1, 1, { cost: 8, growth: 1.6, cycle: 1.2, in: 'form', out: 'stamped', manual: true }),
  m('stampBot', 'stamp', 2, 1, 1, { cost: 120, growth: 1.35, cycle: 2.5, in: 'form', out: 'stamped', power: -1 }),
  m('stampHammer', 'stamp', 3, 2, 2, { cost: 15_000, growth: 1.3, cycle: 0.8, in: 'form', out: 'stamped', power: -5 }),
  m('stampCarousel', 'stamp', 5, 3, 3, { cost: 300_000, cycle: 0.08, in: 'form', out: 'stamped', power: -20, bi: 24, bo: 24 }),

  m('laminator', 'refine', 3, 1, 2, { cost: 9500, growth: 1.3, cycle: 0.7, in: 'stamped', out: 'stamped', power: -3 }),
  m('binder', 'refine', 4, 2, 2, { cost: 140_000, cycle: 0.25, in: 'stamped', out: 'stamped', power: -8 }),
  m('goldSealer', 'refine', 5, 2, 2, { cost: 550_000, cycle: 0.1, in: 'stamped', out: 'stamped', power: -20 }),
  m('copier', 'refine', 3, 2, 1, { cost: 5000, growth: 1.3, cycle: 0.5, in: 'form', out: 'form', power: -4, bo: 12 }),

  m('belt', 'transport', 1, 1, 1, { cost: 5, growth: 1, inputs: [P(0, 0, 2), P(0, 0, 1), P(0, 0, 3)], outputs: [P(0, 0, 0)] }),
  m('fastBelt', 'transport', 4, 1, 1, { cost: 190, growth: 1, inputs: [P(0, 0, 2), P(0, 0, 1), P(0, 0, 3)], outputs: [P(0, 0, 0)] }),
  m('splitter', 'transport', 2, 1, 1, { cost: 21, growth: 1.02, inputs: [P(0, 0, 2)], outputs: [P(0, 0, 3), P(0, 0, 0), P(0, 0, 1)] }),
  m('merger', 'transport', 2, 1, 1, { cost: 21, growth: 1.02, inputs: [P(0, 0, 3), P(0, 0, 2), P(0, 0, 1)], outputs: [P(0, 0, 0)] }),
  m('tunnel', 'transport', 3, 1, 1, { cost: 80, growth: 1.02, inputs: [P(0, 0, 2)], outputs: [P(0, 0, 0)] }),
  // The receiving tray also counts what is still in the tube, so it must hold a few seconds of traffic from many lines.
  m('tubeMail', 'transport', 4, 1, 1, { cost: 22_000, growth: 1.1, cycle: 0.2, inputs: [P(0, 0, 2)], outputs: [P(0, 0, 0)], bi: 8, bo: 60, power: -2 }),
  m('formCannon', 'transport', 4, 2, 2, { cost: 140_000, cycle: 0.5, inputs: [P(0, 1, 2)], bi: 24 }),
  m('storage', 'transport', 2, 2, 1, { cost: 50, inputs: [P(0, 0, 2)], outputs: [P(0, 0, 0)], bi: 0, bo: 60 }),

  m('foldingTable', 'counter', 1, 2, 1, { cost: 10, cycle: 1.5, in: 'stamped' }),
  m('counter', 'counter', 2, 2, 2, { cost: 240, growth: 1.35, cycle: 1, in: 'stamped', bi: 12 }),
  m('doubleCounter', 'counter', 3, 3, 2, { cost: 22_000, growth: 1.3, cycle: 0.4, in: 'stamped', inputs: [P(0, 1, 2), P(2, 1, 2)], bi: 20 }),
  m('driveIn', 'counter', 4, 4, 3, { cost: 240_000, cycle: 0.2, in: 'stamped', inputs: [P(1, 2, 2), P(2, 2, 2)], power: -10, bi: 32 }),
  m('megaCounter', 'counter', 5, 5, 4, { cost: 550_000, cycle: 0.07, in: 'stamped', inputs: [P(1, 3, 2), P(2, 3, 2), P(3, 3, 2)], power: -40, bi: 64 }),

  m('rope', 'flow', 2, 1, 1, { cost: 39, growth: 1.3, flow: 1 }),
  m('walkway', 'flow', 3, 1, 3, { cost: 7500, growth: 1.3, flow: 6, power: -2 }),
  m('slide', 'flow', 4, 2, 4, { cost: 220_000, flow: 40 }),
  m('trampoline', 'flow', 4, 2, 2, { cost: 110_000, flow: 20 }),
  m('peopleCannon', 'flow', 5, 3, 3, { cost: 600_000, flow: 250, power: -30 }),

  m('hamsterWheel', 'power', 2, 2, 1, { cost: 85, growth: 1.3, power: 5 }),
  m('windmill', 'power', 3, 2, 2, { cost: 11_000, growth: 1.3, power: 25 }),
  m('fileFurnace', 'power', 4, 3, 3, { cost: 350_000, power: 150 }),

  m('internOffice', 'staff', 3, 2, 2, { cost: 4500, growth: 1.4, mood: -4 }),
  m('coffeeMachine', 'staff', 3, 1, 1, { cost: 3000, growth: 1.5, mood: 8, power: -1 }),
  m('plant', 'staff', 2, 1, 1, { cost: 65, growth: 1.6, mood: 2 }),
  m('officeCat', 'staff', 3, 1, 1, { cost: 5500, growth: 3, mood: 10 }),
  m('elevatorMusic', 'staff', 4, 1, 1, { cost: 75_000, growth: 2, mood: 12, power: -2 }),
  m('brassBand', 'staff', 5, 3, 2, { cost: 220_000, growth: 3, mood: 25 }),

  m('confettiCannon', 'fun', 2, 1, 1, { cost: 170, manual: true, cycle: 5 }),
  m('pigeonLoft', 'fun', 4, 2, 2, { cost: 130_000, cycle: 1, in: 'stamped', bi: 16 }),
  m('bouncyCastle', 'fun', 3, 3, 3, { cost: 19_000, growth: 2, mood: 6, flow: 3 }),
  m('gong', 'fun', 3, 1, 1, { cost: 7500, growth: 3, manual: true, cycle: 30 }),
];
export const MACHINES = Object.fromEntries(list.map((d) => [d.id, d])) as Record<MachineId, MachineDef>;

/** How many people one form covers at each counter, relative to the folding table. Texts quote these numbers. */
export const COUNTER_COVER: Partial<Record<MachineId, number>> = { foldingTable: 1, counter: 1.25, doubleCounter: 1.75, driveIn: 2, megaCounter: 4 };
