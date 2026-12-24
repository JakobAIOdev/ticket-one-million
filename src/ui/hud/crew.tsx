/** Bottom left: who else is in the office. Only while a room is open. */
import { useEffect, useState } from 'preact/hooks';
import { PLAYER_COLORS } from '@/shared/render';
import { t } from '@/shared/i18n';
import { Card, cx } from '../kit/kit';
import { Icon } from '../icons';
import { ui, useEvent, useSel } from '../store';

/** `color` is an index into PLAYER_COLORS; larger numbers are taken as RGB. */
const css = (c: number): string => `#${(c < PLAYER_COLORS.length ? PLAYER_COLORS[c]! : c).toString(16).padStart(6, '0')}`;
export function Crew() {
  const [rev, bump] = useState(0);
  useEffect(() => ui.host.net.onChange(() => bump((n) => n + 1)), []);
  useEvent('players', () => bump((n) => n + 1));
  const net = useSel(() => { const n = ui.host.net; return { status: n.status, room: n.room, ping: Math.round(n.pingMs / 5) * 5 }; }, [rev]);
  const crew = useSel((s) => [...s.players.values()].filter((p) => p.online).flatMap((p) => [p.id, p.name, p.color]), [rev]);
  if (net.status !== 'hosting' && net.status !== 'joined' && net.status !== 'reconnecting') return null;
  const lost = net.status === 'reconnecting', list: { id: string; name: string; color: number }[] = [];
  for (let i = 0; i < crew.length; i += 3) list.push({ id: crew[i] as string, name: crew[i + 1] as string, color: crew[i + 2] as number });
  return <Card class={cx('h-crew', lost && 'lost')}>
    <div class="top"><Icon id="people" /><b data-clip title={net.room ? t('ui.hud.room', { code: net.room }) : undefined}>{net.room ? net.room.slice(0, 12) : t('ui.hud.key.coop')}</b>{!lost && <span class={cx('num', net.ping > 180 && 'slow')}>{t('ui.hud.ping', { n: net.ping })}</span>}</div>
    {lost && <p class="wait"><Icon id="plug" />{t('ui.hud.reconnecting')}</p>}
    <ul>{list.map((p) => <li key={p.id}><i style={{ background: css(p.color) }} /><span class="nm" data-clip>{p.name.slice(0, 60)}</span>{p.id === ui.sim.me && <span class="you">{t('ui.hud.you')}</span>}</li>)}</ul>
  </Card>;
}
