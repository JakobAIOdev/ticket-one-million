import type { Dict } from '@/shared/i18n';
/** Shared words. Other areas keep theirs in their own file: ui.hud.*, ui.menu.*, ui.scr.* */
export const en: Dict = {
  'ui.item.paper': 'Paper', 'ui.item.form': 'Form', 'ui.item.stamped': 'Stamped form',
  'ui.close': 'Close', 'ui.back': 'Back', 'ui.cancel': 'Cancel', 'ui.yes': 'Yes', 'ui.no': 'No',
  'ui.tab.build': 'Build', 'ui.tab.research': 'Research', 'ui.tab.permits': 'Permits', 'ui.tab.journal': 'Office journal',
  'ui.perSec': '{n}/s', 'ui.level': 'Level {n}', 'ui.max': 'Top level',
  'ui.status.ok': 'Running to regulation', 'ui.status.idle': 'Waiting for a pair of hands', 'ui.status.noInput': 'Missing: {item}', 'ui.status.outputBlocked': 'Output full, please collect',
  'ui.status.noPower': 'Not enough power', 'ui.status.noPeople': 'Not enough footfall', 'ui.status.jammed': 'Paper jam',
  'ui.cat.paper': 'Paper', 'ui.cat.print': 'Print', 'ui.cat.stamp': 'Stamps', 'ui.cat.refine': 'Finishing', 'ui.cat.transport': 'Transport',
  'ui.cat.counter': 'Counters', 'ui.cat.flow': 'Footfall', 'ui.cat.power': 'Power', 'ui.cat.staff': 'Staff & mood', 'ui.cat.fun': 'Nonsense',
  'ui.fail.money': 'Not enough Groschen', 'ui.fail.blocked': 'Something is already there', 'ui.fail.zone': 'Not building land', 'ui.fail.locked': 'Not approved yet',
  'ui.fail.full': 'No room left', 'ui.fail.empty': 'Nothing there', 'ui.fail.invalid': 'Not like that',
};
