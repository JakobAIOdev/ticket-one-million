import type { Dict } from '@/shared/i18n';
import type { FailReason, ItemKind, MachineCategory, MachineStatus, Refinement, UpgradeBranch } from '@/shared/types';

const prefix = <K extends string>(p: string, rows: Record<K, string>): Dict =>
  Object.fromEntries(Object.entries<string>(rows).map(([k, v]) => [`${p}.${k}`, v]));

export const labels: Dict = {
  ...prefix<MachineStatus>('status', {
    ok: 'Running', idle: 'Idle', noInput: 'Needs supplies', outputBlocked: 'Output is full',
    noPower: 'Not enough power', noPeople: 'Not enough flow', jammed: 'Jammed',
  }),
  ...prefix<ItemKind>('item', { paper: 'Paper', form: 'Form', stamped: 'Stamped form' }),
  'item.golden': 'Golden form',
  ...prefix<Refinement>('refinement', { laminated: 'Laminated', bound: 'Bound', sealed: 'Gold-sealed' }),
  ...prefix<MachineCategory>('category', {
    paper: 'Paper', print: 'Printing', stamp: 'Stamping', refine: 'Refinement', transport: 'Transport',
    counter: 'Counters', flow: 'Flow', power: 'Power', staff: 'Staff & mood', fun: 'Morale',
  }),
  ...prefix<UpgradeBranch>('branch', {
    hands: 'Hands', machines: 'Machines', forms: 'Forms', counters: 'Counters', people: 'People', staff: 'Staff',
  }),
  ...prefix<FailReason>('fail', {
    money: 'Not enough Groschen', blocked: 'Something is in the way', zone: 'The queue is still standing here',
    locked: 'Not available yet', full: 'No room left', empty: 'Nothing here to take', invalid: 'That does not work here',
  }),
};
