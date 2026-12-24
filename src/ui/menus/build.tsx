import { COUNTER_COVER } from '@/content/machines';
import { memo } from 'preact/compat';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fmt, t } from '@/shared/i18n';
import type { Dir, MachineDef, MachineId } from '@/shared/types';
import { Icon } from '../icons';
import { cx, ItemGlyph, Key, Price, Tape } from '../kit/kit';
import { go, ui, useSel } from '../store';
import { catalog, CATEGORIES, search, WANTED, type Divider } from './catalog';
import { signed } from './effects';
import { firstSentence, Head, num, span, text, Thumb } from './parts';

const CAT_ICON: Record<Divider, string> = { all: 'layers', paper: 'paper', print: 'printer', stamp: 'stamp', refine: 'seal', transport: 'belt', counter: 'counter', flow: 'flow', power: 'power', staff: 'coffee', fun: 'confetti' };
const name = (id: MachineId) => t(`machine.${id}.name`);
const hint = (id: MachineId) => text(`machine.${id}.hint`) || t(`machine.${id}.desc`);

// Last divider survives closing the menu; seen cards survive the session.
let lastDivider: Divider = 'all';
const SEEN = 'wn.seen';
const seen = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[]; } catch { return []; } })());
function markSeen(ids: readonly string[]): void {
  const n = seen.size; ids.forEach((i) => seen.add(i)); if (seen.size === n) return;
  try { localStorage.setItem(SEEN, JSON.stringify([...seen])); } catch { /* private mode: the mark simply comes back */ }
}
const NONE: readonly MachineId[] = [];
const isNew = (d: MachineDef) => d.chapter > 1 && !seen.has(d.id);

function pick(d: MachineDef): void {
  if (ui.sim.state.money < ui.sim.costOf(d.id)) { ui.play('deny'); return; }
  markSeen([d.id]); go('none'); ui.host.startBuild(d.id);
}

const Card = memo(function BuildCard(p: { d: MachineDef; owned: number; hot: number; fresh: boolean; task: boolean; on: boolean; onCur: (id: MachineId) => void }) {
  const { d } = p;
  const cost = useSel(() => ui.sim.costOf(d.id), [d.id]), rich = useSel((s) => s.money >= ui.sim.costOf(d.id), [d.id]);
  const [no, setNo] = useState(0);
  return <button type="button" class={cx('k-card m-bcard', p.on && 'on', !rich && 'poor')} data-id={d.id} data-autofocus={p.on || undefined} tabIndex={p.on ? 0 : -1}
    onPointerEnter={() => { ui.play('uiHover'); p.onCur(d.id); }} onFocus={() => p.onCur(d.id)} onClick={() => { if (!rich) setNo(no + 1); pick(d); }}>
    <span class="top">
      <Thumb id={d.id} />
      <span class="nm">{name(d.id)}</span>
      {p.hot > 0 && <Key>{p.hot}</Key>}
      {p.task ? <Tape class="fresh" color="var(--red)">{t('ui.menu.build.task')}</Tape> : p.fresh && <Tape class="fresh" color="var(--terra-d)">{t('ui.menu.new')}</Tape>}
    </span>
    <span class="fx">{firstSentence(hint(d.id))}</span>
    <Facts d={d} />
    <span class="foot">
      <span class="own">{p.owned ? t('ui.menu.build.owned', { n: fmt(p.owned) }) : ''}</span>
      <span key={no} class={cx('k-btn brass sm m-tag', no > 0 && 'no')} aria-disabled={rich ? undefined : 'true'}><Price value={cost} /></span>
    </span>
  </button>;
});
/** Goods, speed, power, flow and mood in one line of small signs. */
function Facts({ d }: { d: MachineDef }) {
  const io = d.consumes || d.produces;
  return <span class="m-facts">
    {io && <span class="io">{d.consumes && <ItemGlyph kind={d.consumes} />}<Icon id="arrow" class="sm" />{d.produces ? <ItemGlyph kind={d.produces} /> : <Icon id="people" />}</span>}
    {d.cycle > 0 && io && <span class="num">{t('ui.menu.build.rate', { n: num(1 / d.cycle) })}</span>}
    {d.manual && <span title={t('ui.menu.build.hand')}><Icon id="hand" /></span>}
    {d.flow > 0 && <span class="num up"><Icon id="flow" />{signed(d.flow)}</span>}
    {d.mood !== 0 && <span class={cx('num', d.mood > 0 ? 'up' : 'down')}><Icon id={d.mood > 0 ? 'mood' : 'mood-low'} />{signed(d.mood)}</span>}
    {d.power !== 0 && <span class={cx('num', d.power > 0 && 'up')}><Icon id="power" />{signed(d.power)}</span>}
    <span class="num sz">{t('ui.menu.build.size', { w: d.w, h: d.h })}</span>
  </span>;
}

export function BuildPage() {
  const chapter = useSel((s) => s.chapter);
  const counts = useSel((s) => { const o: Partial<Record<MachineId, number>> = {}; for (const m of s.machines.values()) o[m.def] = (o[m.def] ?? 0) + 1; return o; });
  const [divider, setDivider] = useState<Divider>(lastDivider), [q, setQ] = useState(''), [cur, setCur] = useState<MachineId | null>(null);
  const task = useSel((s) => s.objective?.id ?? ''), wanted = WANTED[task] ?? NONE;
  const [, bump] = useState(0);
  const root = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null);
  const unlocked = (id: MachineId) => ui.sim.isUnlocked(id);

  const cat = useMemo(() => catalog(divider, chapter, unlocked), [divider, chapter]);
  const hits = useMemo(() => q.trim() ? search(q, (d) => [name(d.id), `${t(`machine.${d.id}.desc`)} ${text(`machine.${d.id}.hint`)} ${t(`ui.cat.${d.category}`)}`]) : null, [q]);
  const list = hits ? hits.filter((d) => unlocked(d.id)) : cat.open;
  const hidden = hits ? hits.length - list.length : 0;
  const active = list.find((d) => d.id === cur) ?? list.find((d) => wanted.includes(d.id)) ?? list[0] ?? null;

  const choose = (d: Divider) => {
    if (d === divider && !hits) return;
    if (divider !== 'all') { markSeen(cat.open.map((x) => x.id)); bump((n) => n + 1); }
    ui.play('uiClick'); lastDivider = d; setDivider(d); setQ(''); setCur(null); if (grid.current) grid.current.scrollTop = 0;
  };
  useEffect(() => () => { if (lastDivider !== 'all') markSeen(catalog(lastDivider, ui.sim.state.chapter, unlocked).open.map((x) => x.id)); }, []);

  const focusCard = (id: MachineId | undefined) => { const el = id && grid.current?.querySelector<HTMLElement>(`[data-id="${id}"]`); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); } };
  useEffect(() => { if (!document.activeElement || document.activeElement === document.body) focusCard(active?.id); }, []);
  // Rebound every render so that it always sees the current list.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = document.activeElement === field.current;
      if (e.key === '/' && !typing) { e.preventDefault(); field.current?.focus(); field.current?.select(); return; }
      if (!typing && /^Digit[1-9]$/.test(e.code)) { const d = list[Number(e.code[5]) - 1]; if (d) { e.preventDefault(); setCur(d.id); pick(d); } return; }
      if (typing) {
        if (e.key === 'ArrowDown') { e.preventDefault(); focusCard(list[0]?.id); }
        if (e.key === 'Enter' && list[0]) { e.preventDefault(); pick(list[0]); }
        return;
      }
      if (!e.key.startsWith('Arrow')) return;
      const at = document.activeElement as HTMLElement | null;
      if (at?.closest('.k-tabs')) { if (e.key === 'ArrowDown') { e.preventDefault(); focusCard(active?.id); } return; }
      e.preventDefault();
      if (at?.closest('.m-cats')) {
        if (e.key === 'ArrowRight') { focusCard(active?.id); return; }
        const all = [...root.current!.querySelectorAll<HTMLElement>('.m-cats button')], i = all.indexOf(at) + (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0);
        const to = all[i]; if (to && to !== at) { to.focus(); to.click(); }
        return;
      }
      const cards = [...grid.current!.querySelectorAll<HTMLElement>('[data-id]')], from = cards.find((c) => c === at) ?? cards.find((c) => c.dataset.id === active?.id); if (!from) return;
      const to = neighbour(from, cards, e.key);
      if (to) focusCard(to.dataset.id as MachineId); else if (e.key === 'ArrowLeft') root.current!.querySelector<HTMLElement>('.m-cats [aria-current=true]')?.focus();
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  });

  const onCur = useMemo(() => (id: MachineId) => { setCur(id); if (lastDivider === 'all') markSeen([id]); }, []);
  const cards = (ds: MachineDef[], from: number) => ds.map((d, i) => <Card key={d.id} d={d} owned={counts[d.id] ?? 0} hot={from + i < 9 ? from + i + 1 : 0} fresh={isNew(d)} task={wanted.includes(d.id)} on={active?.id === d.id} onCur={onCur} />);
  // A handful of cards needs no headings.
  const grouped = !hits && divider === 'all' && list.length > 9;
  let n = 0;

  return <div class="m-build" ref={root}>
    <Head title={t('ui.menu.build.title')} sub={t('ui.menu.build.sub')}>
      <label class="m-search"><Icon id="search" />
        <input ref={field} class="k-input" type="text" value={q} maxLength={40} placeholder={t('ui.menu.build.search')} aria-label={t('ui.menu.build.search')} onInput={(e) => { setQ(e.currentTarget.value); setCur(null); }}
          onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); e.preventDefault(); setQ(''); } }} />
        {q ? <button type="button" class="x" aria-label={t('ui.menu.build.clear')} onClick={() => { setQ(''); field.current?.focus(); }}><Icon id="cross" /></button> : <Key>/</Key>}
      </label>
    </Head>
    <div class={cx('m-bbody', !active && 'alone')}>
      <nav class="m-cats k-scroll">{(['all', ...CATEGORIES] as const).map((c) => {
        const o = catalog(c, chapter, unlocked).open, fresh = c !== 'all' && o.some(isNew);
        return <button type="button" class={cx('m-cat', !o.length && 'empty')} aria-current={!hits && c === divider} tabIndex={!hits && c === divider ? 0 : -1} style={{ '--cc': `var(--m-${c})` }} onPointerEnter={() => ui.play('uiHover')} onClick={() => choose(c)}>
          <Icon id={CAT_ICON[c]} /><span>{c === 'all' ? t('ui.menu.build.all') : t(`ui.cat.${c}`)}</span>
          {fresh && <i class="dot" title={t('ui.menu.build.newMark')} />}{o.length ? <b class="num">{o.length}</b> : <Icon id="lock" class="lk" />}
        </button>;
      })}</nav>
      <div class="m-bgrid k-scroll" ref={grid}>
        {grouped ? CATEGORIES.map((c) => { const ds = list.filter((d) => d.category === c); if (!ds.length) return null; const from = n; n += ds.length; return <section><h3>{t(`ui.cat.${c}`)}</h3><div class="g">{cards(ds, from)}</div></section>; })
          : list.length > 0 && <div class="g">{cards(list, 0)}</div>}
        {hits && !list.length && <div class="m-none"><Icon id="cabinet" /><h3>{t('ui.menu.build.noHit', { q: q.trim() })}</h3><p>{t('ui.menu.build.noHitText')}</p></div>}
        {hits && hidden > 0 && <p class="m-later">{hidden === 1 ? t('ui.menu.build.lockedHitOne') : t('ui.menu.build.lockedHit', { n: hidden })}</p>}
        {!hits && !list.length && !cat.teased.length && <div class="m-none"><Icon id="lock" /><h3>{t('ui.menu.build.emptyCat')}</h3><p>{t('ui.menu.build.emptyCatText', { n: cat.firstChapter })}</p></div>}
        {!hits && cat.teased.length > 0 && <section>{list.length > 0 && <h3>{t('ui.menu.chapter', { n: chapter + 1 })}</h3>}
          <div class="g">{cat.teased.map((d) => <div key={d.id} class="m-tease"><Thumb id={d.id} dark /><span><Tape color="var(--ink-2)"><Icon id="lock" class="sm" />{t('ui.menu.chapter', { n: d.chapter })}</Tape><small>{t(`ui.cat.${d.category}`)}. {t('ui.menu.build.teaser')}</small></span></div>)}</div></section>}
        {!hits && cat.later > 0 && (list.length > 0 || cat.teased.length > 0) && <p class="m-later">{cat.later === 1 ? t('ui.menu.build.laterOne') : t('ui.menu.build.later', { n: cat.later })}</p>}
      </div>
      {active && <aside class="m-bside"><Details d={active} owned={counts[active.id] ?? 0} />
        <p class="m-keys"><span><Key>←</Key><Key>→</Key> {t('ui.menu.build.keys')}</span><span><Key>Enter</Key> {t('ui.menu.build.keysBuild')}</span><span><Key>1</Key>–<Key>9</Key> {t('ui.menu.build.keysPick')}</span></p>
      </aside>}
    </div>
  </div>;
}
/** Nearest card in the direction of the arrow key, by position on screen; works across sections. */
function neighbour(from: HTMLElement, all: HTMLElement[], key: string): HTMLElement | null {
  const a = from.getBoundingClientRect(); let best: HTMLElement | null = null, min = Infinity;
  for (const el of all) {
    if (el === from) continue;
    const b = el.getBoundingClientRect(), dx = b.left - a.left, dy = b.top - a.top, row = Math.abs(dy) < a.height / 2;
    const ok = key === 'ArrowLeft' ? row && dx < 0 : key === 'ArrowRight' ? row && dx > 0 : key === 'ArrowUp' ? !row && dy < 0 : !row && dy > 0;
    const d = Math.abs(dy) * 4 + Math.abs(dx); if (ok && d < min) { min = d; best = el; }
  }
  return best;
}

function Details({ d, owned }: { d: MachineDef; owned: number }) {
  const cost = useSel(() => ui.sim.costOf(d.id), [d.id]);
  const money = useSel((s) => { const miss = ui.sim.costOf(d.id) - s.money; return miss <= 0 ? null : { miss: Math.ceil(miss), sec: s.rates.moneyPerSec > 0 ? Math.ceil(miss / s.rates.moneyPerSec) : -1 }; }, [d.id]);
  const grid = useSel((s) => d.power < 0 && s.rates.powerDemand - d.power > s.rates.powerSupply ? { have: Math.floor(s.rates.powerSupply), need: Math.ceil(s.rates.powerDemand - d.power) } : null, [d.id]);
  const row = (k: string, v: preact.ComponentChildren, c?: string) => <><dt>{t(`ui.menu.build.${k}`)}</dt><dd class={cx('num', c)}>{v}</dd></>;
  return <div class="k-card m-det">
    <div class="k-head">{name(d.id)}</div>
    <div class="pic"><Thumb id={d.id} /><Footprint d={d} /></div>
    <p class="how">{hint(d.id)}</p>
    {text(`machine.${d.id}.hint`) && <p class="wink">{t(`machine.${d.id}.desc`)}</p>}
    <dl>
      {(d.consumes || d.produces) && row(d.produces ? 'makes' : 'takes', <><ItemGlyph kind={(d.produces ?? d.consumes)!} />{t(`ui.item.${(d.produces ?? d.consumes)!}`)}</>)}
      {d.cycle > 0 && (d.consumes || d.produces) && row('speed', t('ui.menu.build.speedV', { n: num(1 / d.cycle) }))}
      {COUNTER_COVER[d.id] !== undefined && row('cover', t('ui.menu.build.coverV', { n: num(COUNTER_COVER[d.id]!) }))}
      {d.power !== 0 && row('power', t(`ui.menu.build.${d.power > 0 ? 'powerMake' : 'powerUse'}`, { n: Math.abs(d.power) }), d.power > 0 ? 'up' : '')}
      {d.flow !== 0 && row('flow', t('ui.menu.build.flowV', { n: signed(d.flow) }), 'up')}
      {d.mood !== 0 && row('mood', signed(d.mood), d.mood > 0 ? 'up' : 'down')}
      {d.bufferIn + d.bufferOut > 0 && row('holds', t('ui.menu.build.holdsV', { n: d.bufferIn + d.bufferOut }))}
      {row('room', t('ui.menu.build.roomV', { w: d.w, h: d.h }))}
      {row('use', owned ? fmt(owned) : t('ui.menu.build.none'))}
    </dl>
    {grid && <p class="m-warn"><Icon id="warn" />{t('ui.menu.build.powerWarn', grid)}</p>}
    <div class="buy"><button type="button" tabIndex={-1} class="k-btn brass wide" aria-disabled={money ? 'true' : undefined} onClick={() => pick(d)}>{t('ui.menu.build.place')} <Price value={cost} /></button>
      <small>{money ? <>{t('ui.menu.build.missing', { n: fmt(money.miss) })}{money.sec > 0 && <>. {t('ui.menu.build.wait', { t: span(money.sec) })}</>}</> : t('ui.menu.build.affordable')}</small></div>
  </div>;
}
/** Plan view of the cells with arrows where goods go in (blue) and come out (red). */
function Footprint({ d }: { d: MachineDef }) {
  const S = 10, ROT: Record<Dir, number> = { 0: 0, 1: 90, 2: 180, 3: 270 };
  const arrow = (p: MachineDef['inputs'][number], out: boolean) => {
    const cx = (p.dx + 0.5) * S, cy = (p.dy + 0.5) * S;
    return <path class={out ? 'out' : 'in'} transform={`rotate(${ROT[p.side]} ${cx} ${cy})`} d={out ? `M${cx} ${cy - 4}v-6m-2.400 2.400 2.400-2.400 2.400 2.400` : `M${cx} ${cy - 10}v6m-2.400-2.400 2.400 2.400 2.400-2.400`} />;
  };
  const size = Math.max(d.w, d.h, 2) * S + 14;
  return <svg class="m-plan" viewBox={`${(d.w * S - size) / 2} ${(d.h * S - size) / 2} ${size} ${size}`} role="img" aria-label={t('ui.menu.build.roomV', { w: d.w, h: d.h })}>
    {Array.from({ length: d.w * d.h }, (_, i) => <rect x={(i % d.w) * S + 0.4} y={Math.floor(i / d.w) * S + 0.4} width={S - 0.8} height={S - 0.8} rx="1" />)}
    {d.inputs.map((p) => arrow(p, false))}{d.outputs.map((p) => arrow(p, true))}
  </svg>;
}
