import { useEffect, useRef, useState } from 'preact/hooks';
import { PERMITS, PERMIT_BY_ID, PERMIT_MILESTONES } from '@/content';
import type { PermitData } from '@/content/permits';
import { fmt, t } from '@/shared/i18n';
import { Icon } from '../icons';
import { Bar, Btn, Confirm, cx, Stamp } from '../kit/kit';
import { ui, useEvent, useSel } from '../store';
import { effectLine } from './effects';
import { Head } from './parts';

const name = (id: string) => t(`permit.${id}.name`);
const T = (k: string, p?: Record<string, string | number>) => t(`ui.menu.permits.${k}`, p);

/** Either/or partners next to each other, everything else on its own. */
export function sortPermits(all: readonly PermitData[]): { pairs: [PermitData, PermitData][]; free: PermitData[] } {
  const pairs: [PermitData, PermitData][] = [], free: PermitData[] = [], done = new Set<string>();
  for (const p of all) {
    if (done.has(p.id)) continue; done.add(p.id);
    const q = p.excludes.map((id) => all.find((x) => x.id === id)).find((x) => x && !done.has(x.id));
    if (q) { done.add(q.id); pairs.push([p, q]); } else free.push(p);
  }
  return { pairs, free };
}
export function nextMilestone(served: number): { at: number; from: number } | null {
  const i = PERMIT_MILESTONES.findIndex((m) => m > served);
  return i < 0 ? null : { at: PERMIT_MILESTONES[i]!, from: PERMIT_MILESTONES[i - 1] ?? 0 };
}
type PermitState = 'owned' | 'out' | 'needs' | 'poor' | 'open';

const { pairs, free } = sortPermits(PERMITS);

export function PermitsPage() {
  const v = useSel((s) => ({ permits: s.permits, owned: s.ownedPermits.join() }));
  const served = useSel((s) => Math.floor(s.stats.served));
  const [ask, setAsk] = useState<PermitData | null>(null), [slam, setSlam] = useState('');
  useEvent('permit', ({ id }) => setSlam(id));
  // Esc answers the question first; the binder only closes when nothing is being asked.
  useEffect(() => {
    if (!ask) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setAsk(null); } };
    addEventListener('keydown', onKey, true); return () => removeEventListener('keydown', onKey, true);
  }, [ask]);

  const owned = v.owned.split(',');
  const stateOf = (p: PermitData): PermitState => owned.includes(p.id) ? 'owned' : p.excludes.some((x) => owned.includes(x)) ? 'out' : p.requires.some((x) => !owned.includes(x)) ? 'needs' : v.permits < p.cost ? 'poor' : 'open';
  const all = [...pairs.flat(), ...free], first = (all.find((p) => stateOf(p) === 'open') ?? all.find((p) => stateOf(p) === 'poor'))?.id;
  const box = (p: PermitData) => <Box key={p.id} p={p} st={stateOf(p)} short={p.cost - v.permits} slam={slam === p.id} first={p.id === first} onApply={() => setAsk(p)} />;
  const next = nextMilestone(served);
  const other = ask?.excludes[0];
  const root = useRef<HTMLDivElement>(null);
  // Opened by its hotkey from another page: the old focus is gone, so start at the first form.
  useEffect(() => { if (!document.activeElement || document.activeElement === document.body) root.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true }); }, []);
  return <div class="m-permits" ref={root}>
    <Head title={t('ui.menu.permits.title')} sub={T('sub')}><span class={cx('m-balance', v.permits > 0 && 'some')}><Icon id="permit" />{v.permits === 1 ? T('haveOne') : T('have', { n: v.permits })}</span></Head>
    <div class="m-mile">{next ? <><span>{T('nextAt', { n: fmt(next.at) })}</span><Bar value={(served - next.from) / (next.at - next.from)} color="var(--brass)" label={T('nextAt', { n: fmt(next.at) })} /><b class="num">{T('nextNow', { a: fmt(served), b: fmt(next.at) })}</b></> : <span>{T('nextLast')}</span>}</div>
    <div class="m-pbody">
      <section class="k-scroll pairs"><h3>{T('pairs')} <small>{T('pairsText')}</small></h3>
        {pairs.map(([a, b]) => { const key = `ui.menu.pair.${a.id}`, ti = t(key); return <div class="k-card m-form"><div class="k-head">{ti === key ? t('ui.menu.pair.other') : ti}</div><div class="two">{box(a)}<i>{T('or')}</i>{box(b)}</div></div>; })}
      </section>
      <section class="k-scroll free"><h3>{T('free')} <small>{T('freeText')}</small></h3>
        {free.map((p) => <div class="k-card m-form">{box(p)}</div>)}
      </section>
    </div>
    {ask && <Confirm title={T(other ? 'askTitle' : 'askFreeTitle')} text={T(other ? 'askText' : 'askFreeText', { name: name(ask.id), n: ask.cost, have: v.permits, other: other ? name(other) : '' })} yes={T(other ? 'askYes' : 'apply')} no={T('askNo')}
      onNo={() => setAsk(null)} onYes={() => { ui.act({ type: 'buyPermit', id: ask.id }); setAsk(null); }} />}
  </div>;
}

function Box({ p, st, short, slam, first, onApply }: { p: PermitData; st: PermitState; short: number; slam: boolean; first: boolean; onApply: () => void }) {
  const need = p.requires.map((r) => PERMIT_BY_ID.get(r)).find(Boolean);
  return <div class={cx('m-box', st)}>
    <span class="tick">{st === 'owned' && <Icon id="tick" />}{st === 'out' && <Icon id="cross" />}</span>
    <Icon id={p.icon} class="pic" />
    <h4>{name(p.id)}</h4>
    <ul>{p.effects.map((e) => { const l = effectLine(e); return <li class={l.good ? 'up' : 'down'}><Icon id={l.good ? 'tick' : 'cross'} class="sm" /><span>{l.amount && <b class="num">{l.amount} </b>}{l.label}</span></li>; })}</ul>
    <div class="end">
      {st === 'owned' ? <Stamp size={1} tilt={-6} slam={slam}>{t('ui.menu.approved')}</Stamp>
        : st === 'out' ? <span class="note">{T('out')}</span>
          : st === 'needs' ? <span class="note"><Icon id="lock" class="sm" />{T('needs', { name: need ? name(need.id) : '' })}</span>
            : <Btn size="sm" tone="blue" autofocus={first} off={st === 'poor'} onClick={onApply} label={`${T('apply')}: ${name(p.id)}. ${st === 'poor' ? (short === 1 ? T('shortOne') : T('short', { n: short })) : T('cost', { n: p.cost })}`}>{T('apply')}<span class="cost" aria-hidden="true">{p.cost}<Icon id="permit" /></span></Btn>}
    </div>
  </div>;
}
