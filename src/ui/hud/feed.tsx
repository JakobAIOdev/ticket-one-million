/** Right side: carbon-copy slips. Bottom right: people served, and the menu keys. */
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { fmt, t } from '@/shared/i18n';
import { ACHIEVEMENTS } from '@/content/achievements';
import { MACHINES } from '@/content/machines';
import { UPGRADE_BY_ID } from '@/content/upgrades';
import { cx, Key } from '../kit/kit';
import { Icon } from '../icons';
import { screen, ui, useEvent, useFrame, useSel } from '../store';
import { KEYS } from './keys';
import { clearToasts, LEAVE, pushToast, tickToasts, toasts } from './toasts';

const ICON_OF = new Map(ACHIEVEMENTS.map((a) => [a.id, a.icon]));
const CHAPTER_DELAY = 5000;
export function Toasts() {
  useEvent('achievement', (e) => pushToast({ kind: 'achievement', icon: ICON_OF.get(e.id) ?? 'trophy', title: t(`achievement.${e.id}.name`), text: t(`achievement.${e.id}.desc`) }));
  useEvent('upgrade', (e) => {
    if (screen.value === 'research') return; // that page shows it itself; this is for purchases by colleagues
    const name = t(`upgrade.${e.id}.name`);
    pushToast({ kind: 'upgrade', icon: UPGRADE_BY_ID.get(e.id)?.icon ?? 'cabinet', title: e.level > 1 ? t('ui.hud.toast.levelled', { name, n: e.level }) : name }, (n) => t('ui.hud.toast.upgradeN', { n }));
  });
  // The chapter card has the stage first.
  const wait = useRef(0); useEffect(() => () => clearTimeout(wait.current), []);
  useEvent('chapter', (e) => {
    clearTimeout(wait.current); wait.current = window.setTimeout(() => {
      const fresh = Object.values(MACHINES).filter((m) => m.chapter === e.chapter).sort((a, b) => a.baseCost - b.baseCost); if (!fresh.length) return;
      pushToast({ kind: 'machines', icon: 'hammer', key: KEYS.build, title: t('ui.hud.toast.machinesN', { n: fresh.length }), text: t('ui.hud.toast.machinesMore', { names: fresh.slice(0, 2).map((m) => t(`machine.${m.id}.name`)).join(', ') }) });
    }, CHAPTER_DELAY);
  });
  const permits = useSel((s) => s.permits), had = useRef(permits);
  useEvent('loaded', () => { had.current = ui.sim.state.permits; clearToasts(); clearTimeout(wait.current); });
  useEffect(() => { if (permits > had.current) pushToast({ kind: 'permit', icon: 'permit', key: KEYS.permits, title: t('ui.hud.permits1'), text: t('ui.hud.toast.permitText') }, (n) => t('ui.hud.permits', { n })); had.current = permits; }, [permits]);
  useFrame(tickToasts);
  return <div class="h-toasts" role="status">{toasts.value.map((o) => <div key={o.id} class={cx('h-toast', o.kind, o.left <= LEAVE && 'out')}>
    <Icon id={o.icon} /><div><span class="k">{t(`ui.hud.toast.${o.kind}`)}</span><strong>{o.title}</strong>{o.text && <p>{o.text}</p>}</div>{o.key && <Key>{o.key}</Key>}</div>)}</div>;
}
let toldSaved = false;
/** For the app: call after saving. Mentioned once per session; the autosave would otherwise nag all the time. */
export function notifySaved(): void { if (toldSaved || screen.value === 'title') return; toldSaved = true; pushToast({ kind: 'save', icon: 'disk', title: t('ui.hud.toast.saveText') }); }

// ---------- Served ----------
interface Row { id: number; people: number; money: number; golden: boolean; left: number }
const ROWS = 3, ROW_LIFE = 1.7;
const rows = signal<Row[]>([]);
export function Served() {
  const sum = useRef({ p: 0, m: 0, gp: 0, gm: 0, wait: 0, busy: 0, id: 1 });
  useEvent('served', (e) => { const s = sum.current; if (e.golden) { s.gp += e.people; s.gm += e.money; } else { s.p += e.people; s.m += e.money; } });
  useFrame((dt) => {
    const s = sum.current; s.wait -= dt; s.busy = Math.max(0, s.busy - dt);
    let list = rows.value, changed = false;
    for (const r of list) { r.left -= dt; if (r.left <= 0) changed = true; }
    if (changed) list = list.filter((r) => r.left > 0);
    if (s.wait <= 0 && (s.p > 0 || s.gp > 0)) {
      if (s.p > 0) list = [...list, { id: s.id++, people: s.p, money: s.m, golden: false, left: ROW_LIFE }];
      if (s.gp > 0) list = [...list, { id: s.id++, people: s.gp, money: s.gm, golden: true, left: ROW_LIFE * 1.4 }];
      s.p = s.m = s.gp = s.gm = 0; changed = true;
      // 250 ms for single deliveries; a steady stream stretches to 750 ms so that the rows stay readable.
      s.busy = Math.min(3, s.busy + 0.6); s.wait = s.busy > 1.2 ? 0.75 : 0.25;
      if (list.length > ROWS) list = list.slice(-ROWS);
    }
    if (changed) rows.value = list;
  });
  return <div class="h-served" aria-hidden="true">{rows.value.map((r) => <div key={r.id} class={cx('num', r.golden && 'golden')}>
    <Icon id={r.golden ? 'star' : 'people'} /><span>{Math.round(r.people) < 2 ? t('ui.hud.plusPerson') : t('ui.hud.plusPeople', { n: fmt(Math.round(r.people)) })}</span><span class="m"><Icon id="coin" />+{fmt(Math.max(1, r.money))}</span></div>)}</div>;
}

// ---------- Menu keys ----------
const MENU = [['build', 'hammer'], ['research', 'cabinet'], ['permits', 'permit'], ['journal', 'book'], ['coop', 'people'], ['pause', 'clipboard']] as const;
const FULL_SECONDS = 40;
let seenFor = 0; // survives the HUD being unmounted by a menu screen
export function setLegendAge(seconds: number): void { seenFor = seconds; }
export function Legend() {
  const [small, setSmall] = useState(seenFor >= FULL_SECONDS);
  useFrame((dt) => { if (screen.value !== 'none' || seenFor >= FULL_SECONDS) return; seenFor += dt; if (seenFor >= FULL_SECONDS) setSmall(true); });
  return <div class={cx('h-legend', small && 'small')}>{MENU.map(([id, icon]) => <span title={t(`ui.hud.key.${id}`)}><Icon id={icon} />{!small && <em>{t(`ui.hud.key.${id}`)}</em>}<Key>{KEYS[id]}</Key></span>)}</div>;
}
