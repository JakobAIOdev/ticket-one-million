import { t } from '@/shared/i18n';
import { Icon } from '../icons';
import { Key } from '../kit/kit';

/** Caps: plain text is printed on the key, "@id" is looked up under ui.scr.cap, "#id" is an icon with a text for screen readers. */
type Row = readonly [text: string, ...caps: string[]];
export const KEY_GROUPS: readonly { id: string; rows: readonly Row[] }[] = [
  { id: 'move', rows: [['walk', 'W', 'A', 'S', 'D'], ['look', '#mouse:mouse'], ['sprint', '@shift'], ['jump', '@space']] },
  { id: 'hands', rows: [['use', 'E'], ['take', '@shift', 'E'], ['throw', '#mouseL:left'], ['shove', 'F'], ['drop', 'Q'], ['emote', '1', '-', '5']] },
  { id: 'site', rows: [['place', '#mouseL:left'], ['cancel', '#mouseR:right'], ['rotate', 'R', '/', '@wheel'], ['pipette', '@middle'], ['levelUp', 'U'], ['moveMachine', 'V'], ['link', 'L'], ['demolish', 'G']] },
  { id: 'office', rows: [['build', 'B'], ['research', 'T'], ['permits', 'K'], ['journal', 'Tab'], ['coop', 'M'], ['pause', 'Esc', '/', 'P']] },
];
const SHORT = ['walk', 'sprint', 'jump', 'use', 'throw', 'shove', 'build', 'research', 'demolish'];
function Cap({ c }: { c: string }) {
  if (c === '-') return <span class="to">–</span>;
  if (c === '/') return <span class="to">{t('ui.scr.key.or')}</span>;
  if (c[0] === '#') { const [icon, cap] = c.slice(1).split(':') as [string, string]; return <Icon id={icon} title={t(`ui.scr.cap.${cap}`)} />; }
  return <Key>{c[0] === '@' ? t(`ui.scr.cap.${c.slice(1)}`) : c}</Key>;
}
const Line = ({ row: [text, ...caps] }: { row: Row }) => <div><dt>{caps.map((c) => <Cap c={c} />)}</dt><dd>{t(`ui.scr.key.${text}`)}</dd></div>;
export function KeyList() {
  return <div class="s-keys">{KEY_GROUPS.map((g) => <section key={g.id}><h3>{t(`ui.scr.key.${g.id}`)}</h3><dl>{g.rows.map((r) => <Line key={r[0]} row={r} />)}</dl></section>)}</div>;
}
export function ShortKeys() {
  const rows = KEY_GROUPS.flatMap((g) => g.rows).filter((r) => SHORT.includes(r[0]));
  return <dl class="s-keys short">{rows.map((r) => <Line key={r[0]} row={r} />)}</dl>;
}
