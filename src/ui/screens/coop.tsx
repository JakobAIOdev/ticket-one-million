import type { CSSProperties } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { t } from '@/shared/i18n';
import { cleanName } from '@/net/protocol';
import { PLAYER_COLORS } from '@/shared/render';
import { MAX_PLAYERS } from '@/shared/types';
import { Icon } from '../icons';
import { Btn, Card, Field, Stamp, cx } from '../kit/kit';
import { go, ui, useFrame, useSel } from '../store';
import { BADGES, colorIndex, defaultUrl, isLocalUrl, loadPrefs, savePrefs, validRoom, validUrl, type CoopPrefs, type NetPlus } from './logic';
import { Ask, Barcode, Folder, Portal, Ticket, copyText, useFlash, useNet } from './parts';

const TABS = [{ id: 'host', icon: 'house', color: '#e3b9a0' }, { id: 'join', icon: 'door', color: '#b9cbdc' }] as const;
type Tab = (typeof TABS)[number]['id'];
export const coopTab = signal<Tab>('host');
const store = () => localStorage;
/** Played from a website: its relay is always running, and visitors have no game folder. */
const hosted = () => location.protocol === 'https:';
/** VITE_RELAY_URL: for builds on a site without its own relay, such as itch.io. */
const standardUrl = () => (import.meta.env.VITE_RELAY_URL as string | undefined) || defaultUrl(location.protocol === 'https:' ? location.host : location.hostname, location.protocol === 'https:');
/** Room code as typed, kept for this tab so that neither "try again" nor a reload loses it. */
const ROOM_KEY = 'ticket.room';
const roomInput = signal((() => { try { return validRoom(sessionStorage.getItem(ROOM_KEY)) ?? ''; } catch { return ''; } })());

/** Name badge: colour ring plus a symbol, so nobody has to tell teammates apart by colour alone. */
export function Badge({ color, class: c }: { color: number; class?: string }) {
  const i = colorIndex(color, PLAYER_COLORS);
  return <span class={cx('s-badge', c)} style={{ '--pc': `#${PLAYER_COLORS[i]!.toString(16).padStart(6, '0')}` } as CSSProperties}><Icon id={BADGES[i]!} /></span>;
}

export function CoopScreen() {
  const net = useNet(), tab = coopTab.value;
  const [prefs, setPrefs] = useState<CoopPrefs>(() => loadPrefs(store, standardUrl(), Math.floor(Math.random() * BADGES.length)));
  const [bad, setBad] = useState<'url' | 'room' | null>(null);
  const [ask, setAsk] = useState(false); const [edit, setEdit] = useState(false);
  const patch = (p: Partial<CoopPrefs>) => { const n = { ...prefs, ...p }; setPrefs(n); savePrefs(store, n); setBad(null); };

  const start = () => {
    ui.audio.unlock();
    const url = prefs.url.trim() || standardUrl(), name = prefs.name.trim() || t('ui.scr.coop.namePlaceholder');
    if (!validUrl(url)) { setEdit(true); setBad('url'); ui.play('deny'); return; }
    setEdit(false);
    if (tab === 'host') { ui.host.net.host(url, name, PLAYER_COLORS[prefs.color]!).catch(() => { /* shown through status and error */ }); return; }
    const room = validRoom(roomInput.value); if (!room) { setEdit(true); setBad('room'); ui.play('deny'); return; }
    try { sessionStorage.setItem(ROOM_KEY, room); } catch { /* blocked */ }
    ui.host.net.join(url, room, name, PLAYER_COLORS[prefs.color]!).catch(() => { /* same */ });
  };
  const leave = () => { setAsk(false); ui.host.net.leave(); };
  useEffect(() => { savePrefs(store, prefs); }, []); // the badge drawn above stays the same from now on
  const locked = net.status === 'connecting' || net.status === 'hosting' || net.status === 'joined' || net.status === 'reconnecting';
  // Once connected there is only one page; the dividers follow the role.
  const shown: Tab = net.status === 'hosting' ? 'host' : net.status === 'joined' ? 'join' : tab;
  const tabs = TABS.filter((x) => !locked || x.id === shown).map((x) => ({ ...x, label: t(`ui.scr.coop.${x.id}`) }));
  return <>
    <Folder class={cx('s-coop', (net.status === 'hosting' || net.status === 'joined') && 'live')} label={t('ui.scr.coop.title')} tabs={tabs} tab={shown} onTab={(id) => { coopTab.value = id; setBad(null); setEdit(true); }}>
      {net.status === 'connecting' || net.status === 'reconnecting' ? <Waiting kind={net.status} onCancel={net.status === 'connecting' ? leave : () => setAsk(true)} />
        : net.status === 'hosting' ? <Hosting room={net.room ?? '...'} url={prefs.url} onLeave={() => setAsk(true)} />
        : net.status === 'joined' ? <Joined room={net.room ?? '...'} onLeave={() => setAsk(true)} />
        : net.guest ? <HostGone onOwn={leave} />
        : net.error && !edit ? <Problem error={net.error} url={prefs.url} onRetry={start} onEdit={() => setEdit(true)} />
        : <Form tab={tab} prefs={prefs} patch={patch} bad={bad} clear={() => setBad(null)} onGo={start} />}
    </Folder>
    {ask && <Ask title={t(net.status === 'hosting' ? 'ui.scr.coop.closeTitle' : 'ui.scr.coop.leaveTitle')} text={t(net.status === 'hosting' ? 'ui.scr.coop.closeText' : 'ui.scr.coop.leaveText')}
      yes={t(net.status === 'hosting' ? 'ui.scr.coop.close' : 'ui.scr.coop.leave')} no={t('ui.scr.coop.stay')} danger onYes={leave} onNo={() => setAsk(false)} />}
  </>;
}

function Form(p: { tab: Tab; prefs: CoopPrefs; patch: (p: Partial<CoopPrefs>) => void; bad: 'url' | 'room' | null; clear: () => void; onGo: () => void }) {
  const enter = (e: KeyboardEvent) => { if (e.key === 'Enter') p.onGo(); };
  const host = p.tab === 'host';
  return <div class="s-coop-form">
    <Card class="card" clip={1.6}>
      <h3>{t('ui.scr.coop.you')}</h3>
      <div class="who"><Badge color={p.prefs.color} class="big" /><Field label={t('ui.scr.coop.name')}><input class="k-input" maxLength={20} autocomplete="off" spellcheck={false} value={p.prefs.name} placeholder={t('ui.scr.coop.namePlaceholder')} onInput={(e) => p.patch({ name: e.currentTarget.value })} onKeyDown={enter} /></Field></div>
      <div class="lab">{t('ui.scr.coop.color')}<b>{t(`ui.scr.coop.c${p.prefs.color}`)}</b></div>
      <div class="colors" role="radiogroup" aria-label={t('ui.scr.coop.color')}>{BADGES.map((_, i) => <button type="button" role="radio" key={i} aria-checked={i === p.prefs.color} aria-label={t(`ui.scr.coop.c${i}`)} onClick={() => { ui.play('uiClick'); p.patch({ color: i }); }}><Badge color={i} /></button>)}</div>
    </Card>
    <div class="right">
      <h2>{t(host ? 'ui.scr.coop.hostHead' : 'ui.scr.coop.joinHead')}</h2>
      <p>{t(host ? 'ui.scr.coop.hostText' : 'ui.scr.coop.joinText')}</p>
      <Field label={t('ui.scr.coop.url')}><input class={cx('k-input', p.bad === 'url' && 'bad')} maxLength={200} autocomplete="off" spellcheck={false} value={p.prefs.url} placeholder={standardUrl()} aria-invalid={p.bad === 'url' ? 'true' : undefined} onInput={(e) => p.patch({ url: e.currentTarget.value })} onKeyDown={enter} /></Field>
      {!host && <Field label={t('ui.scr.coop.room')}><input class={cx('k-input', 'code', p.bad === 'room' && 'bad')} maxLength={12} autocomplete="off" autocapitalize="characters" spellcheck={false} value={roomInput.value} placeholder={t('ui.scr.coop.roomPlaceholder')} aria-invalid={p.bad === 'room' ? 'true' : undefined} onInput={(e) => { roomInput.value = e.currentTarget.value.toUpperCase(); p.clear(); }} onKeyDown={enter} /></Field>}
      {p.bad && <p class="s-err" role="alert"><Icon id="warn" />{p.bad === 'url' ? t('ui.scr.coop.badUrl', { example: standardUrl() }) : t('ui.scr.coop.badRoom')}</p>}
      <Btn tone="blue" size="lg" onClick={p.onGo}>{t(host ? 'ui.scr.coop.hostGo' : 'ui.scr.coop.joinGo')}</Btn>
      {host && !hosted() && <p class="relay">{t('ui.scr.coop.relay')} <code>npm run relay</code></p>}
    </div>
  </div>;
}

function Waiting({ kind, onCancel }: { kind: 'connecting' | 'reconnecting'; onCancel: () => void }) {
  return <div class="s-coop-mid"><div class="s-desks" aria-hidden="true"><Icon id="tray" /><Icon id="tray" /><Icon id="tray" /><i><Icon id="item-form" /></i></div>
    <h2>{t(`ui.scr.coop.${kind}`)}</h2><p>{t(`ui.scr.coop.${kind}Text`)}</p><Btn autofocus onClick={onCancel}>{t(kind === 'connecting' ? 'ui.cancel' : 'ui.scr.coop.leave')}</Btn></div>;
}
function Problem(p: { error: string; url: string; onRetry: () => void; onEdit: () => void }) {
  const wrongCode = p.error === 'roomNotFound' || p.error === 'hostLeft';
  return <div class="s-coop-mid"><Stamp slam size={1.9} tilt={-5}>{t(`ui.scr.coop.err.${p.error}`)}</Stamp>
    <p class="next" role="alert">{t(`ui.scr.coop.err.${p.error}.next`)}</p>
    {p.error === 'unreachable' && <div class="cmd"><code data-clip>{p.url}</code>{!hosted() && <code>npm run relay</code>}</div>}
    <div class="acts"><Btn tone={wrongCode ? 'blue' : undefined} autofocus={wrongCode} onClick={p.onEdit}>{t('ui.scr.coop.edit')}</Btn><Btn tone={wrongCode ? undefined : 'blue'} autofocus={!wrongCode} onClick={p.onRetry}>{t('ui.scr.coop.retry')}</Btn></div></div>;
}

/** The host left, but their run is still loaded here. The own run is waiting in the background. */
function HostGone({ onOwn }: { onOwn: () => void }) {
  const [ask, setAsk] = useState(false);
  return <div class="s-coop-mid"><Stamp slam size={1.9} tilt={-5}>{t('ui.scr.coop.err.hostLeft')}</Stamp><p class="next">{t('ui.scr.coop.gone')}</p>
    <div class="acts"><Btn onClick={() => go('none')}>{t('ui.scr.coop.goneStay')}</Btn><Btn onClick={() => setAsk(true)}>{t('ui.scr.coop.goneKeep')}</Btn><Btn tone="blue" autofocus onClick={onOwn}>{t('ui.scr.coop.goneOwn')}</Btn></div>
    {ask && <Portal><Ask title={t('ui.scr.coop.keepTitle')} text={t('ui.scr.coop.keepText')} yes={t('ui.scr.coop.goneKeep')} no={t('ui.cancel')} danger onYes={() => { setAsk(false); (ui.host.net as NetPlus).adoptWorld?.(); }} onNo={() => setAsk(false)} /></Portal>}</div>;
}

/** Names come from other people: text only, shortened by CSS. */
function Roster() {
  const raw = useSel((s) => JSON.stringify([...s.players.values()].filter((p) => p.online || p.id === ui.sim.me).slice(0, MAX_PLAYERS).map((p) => [p.id, p.name, p.color, p.online])));
  const list = JSON.parse(raw) as [string, string, number, boolean][];
  return <section class="s-roster"><h3>{t('ui.scr.coop.roster')}<span class="num">{t('ui.scr.coop.count', { n: list.length, max: MAX_PLAYERS })}</span></h3>
    <ul>{list.map(([id, name, color]) => <li key={id}><Badge color={color} /><span class="name" data-clip>{cleanName(name) || t('ui.scr.coop.unnamed')}</span>{id === ui.sim.me && <em>{t('ui.scr.coop.me')}</em>}</li>)}
      {Array.from({ length: MAX_PLAYERS - list.length }, (_, i) => <li class="free" key={i} />)}</ul></section>;
}
function CodeTicket({ room }: { room: string }) {
  let seed = 7; for (const c of room) seed = seed * 31 + c.charCodeAt(0);
  return <Ticket class="s-code"><span>{t('ui.scr.coop.roomIs')}</span><b data-clip>{room}</b><Barcode seed={(seed % 1e9) + 1} /></Ticket>;
}
function Hosting({ room, url, onLeave }: { room: string; url: string; onLeave: () => void }) {
  const [copied, flash] = useFlash<boolean>();
  return <div class="s-coop-live">
    <div class="left"><CodeTicket room={room} />
      <div class="acts"><Btn onClick={() => void copyText(room).then(flash)}><Icon id="copy" />{t('ui.scr.coop.copy')}</Btn>{copied && <Stamp slam tone="blue" tilt={-4}>{t('ui.scr.coop.copied')}</Stamp>}</div>
      <h3>{t('ui.scr.coop.how')}</h3>
      <ol><li>{t('ui.scr.coop.how1')}</li><li>{t('ui.scr.coop.how2', { url })}{isLocalUrl(url) && <small>{t('ui.scr.coop.localhost')}</small>}</li><li>{t('ui.scr.coop.how3')}</li></ol>
    </div>
    <div class="right"><Roster /><div class="acts end"><Btn onClick={onLeave}>{t('ui.scr.coop.close')}</Btn><Btn tone="blue" autofocus onClick={() => go('none')}>{t('ui.scr.coop.work')}</Btn></div></div>
  </div>;
}
function Joined({ room, onLeave }: { room: string; onLeave: () => void }) {
  const [ping, setPing] = useState(() => Math.round(ui.host.net.pingMs)); const [acc] = useState({ t: 0 });
  useFrame((dt) => { acc.t += dt; if (acc.t > 1) { acc.t = 0; setPing(Math.round(ui.host.net.pingMs)); } });
  return <div class="s-coop-live">
    <div class="left"><CodeTicket room={room} /><h2>{t('ui.scr.coop.joinedHead')}</h2><p>{t('ui.scr.coop.joinedText')}</p><p class="num ping"><Icon id="plug" />{t('ui.scr.coop.ping', { n: ping })}</p></div>
    <div class="right"><Roster /><div class="acts end"><Btn onClick={onLeave}>{t('ui.scr.coop.leave')}</Btn><Btn tone="blue" autofocus onClick={() => go('none')}>{t('ui.scr.coop.work')}</Btn></div></div>
  </div>;
}
