import type { PermitDef } from '@/shared/types';
import type { Effect, KnownIcon } from './effects';

export interface PermitData extends PermitDef { effects: readonly Effect[] }
const p = (id: string, cost: number, icon: KnownIcon, effects: Effect[], o: { requires?: string[]; excludes?: string[] } = {}): PermitData =>
  ({ id, cost, icon, effects, requires: o.requires ?? [], excludes: o.excludes ?? [] });

/** Six either/or pairs, seven free picks. Both sides of a pair name each other in `excludes`. */
export const PERMITS: readonly PermitData[] = [
  p('handicraft', 1, 'hand', [['handValue', 'mul', 3], ['speedAll', 'mul', 0.9]], { excludes: ['automation'] }),
  p('automation', 1, 'gear', [['speedAll', 'mul', 1.15], ['handValue', 'mul', 0.5]], { excludes: ['handicraft'] }),
  p('politeness', 1, 'rope', [['politeFlow', 'mul', 2.5], ['wildFlow', 'mul', 0.8]], { excludes: ['cannonLicence'] }),
  p('cannonLicence', 1, 'cannon', [['wildFlow', 'mul', 1.5], ['moodBase', 'add', -5]], { excludes: ['politeness'] }),
  p('nightShift', 2, 'moon', [['speedAll', 'mul', 1.2], ['moodBase', 'add', -15]], { excludes: ['familyFriendly'] }),
  p('familyFriendly', 2, 'heart', [['moodBase', 'add', 15], ['tips', 'add', 0.75]], { excludes: ['nightShift'] }),
  p('quality', 2, 'seal', [['laminateValue', 'add', 0.25], ['bindValue', 'add', 0.25], ['sealValue', 'add', 0.25], ['copyValue', 'mul', 0.8]], { excludes: ['quantity'] }),
  p('quantity', 2, 'copy', [['doublePrint', 'add', 0.25], ['copyValue', 'add', 0.1], ['laminateValue', 'mul', 0.8], ['bindValue', 'mul', 0.8], ['sealValue', 'mul', 0.8]], { excludes: ['quality'] }),
  p('greenPower', 2, 'leaf', [['windMult', 'mul', 2], ['furnaceMult', 'mul', 0.5], ['moodBase', 'add', 5]], { excludes: ['coalPower'] }),
  p('coalPower', 2, 'furnace', [['furnaceMult', 'mul', 1.75], ['moodBase', 'add', -10]], { excludes: ['greenPower'] }),
  p('cheapBulk', 2, 'tag', [['costMult', 'mul', 0.85], ['levelCostMult', 'mul', 1.15]], { excludes: ['fineEngineering'] }),
  p('fineEngineering', 2, 'wrench', [['levelCostMult', 'mul', 0.75], ['costMult', 'mul', 1.15]], { excludes: ['cheapBulk'] }),
  p('hallRunning', 1, 'shoe', [['walkSpeed', 'mul', 1.3], ['jump', 'mul', 1.3]]),
  p('deepPockets', 1, 'pocket', [['carryMax', 'add', 8]]),
  p('catAllowance', 1, 'cat', [['catMult', 'add', 1]]),
  p('giftPermission', 2, 'gift', [['eventReward', 'mul', 2], ['eventRate', 'mul', 1.25]]),
  p('internUnion', 3, 'intern', [['internCount', 'add', 2], ['internSpeed', 'mul', 1.25]], { requires: ['hallRunning'] }),
  p('goldenInk', 3, 'gold', [['goldenChance', 'add', 0.03]], { requires: ['giftPermission'] }),
  p('monopoly', 4, 'crown', [['money', 'mul', 1.5]]),
];
export const PERMIT_BY_ID: ReadonlyMap<string, PermitData> = new Map(PERMITS.map((q) => [q.id, q]));
