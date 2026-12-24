import { memo } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import { UPGRADES, UPGRADE_BY_ID } from '@/content';
import type { UpgradeData } from '@/content/upgrades';
import { fmt, t } from '@/shared/i18n';
import type { GameState, UpgradeBranch } from '@/shared/types';
import { Icon } from '../icons';
import { Bar, cx, Price, Stamp } from '../kit/kit';
import { ui, useEvent, useSel } from '../store';
import { levelSteps } from './effects';
import { Head, span } from './parts';
import { layoutTree, type TreeLayout } from './tree';

export const BRANCHES: readonly UpgradeBranch[] = ['hands', 'machines', 'forms', 'counters', 'people', 'staff'];
const ICON: Record<UpgradeBranch, string> = { hands: 'hand', machines: 'gear', forms: 'item-form', counters: 'counter', people: 'people', staff: 'intern' };
const OF = Object.fromEntries(BRANCHES.map((b) => [b, UPGRADES.filter((u) => u.branch === b)])) as Record<UpgradeBranch, UpgradeData[]>;
const name = (id: string) => t(`upgrade.${id}.name`);

export type CardState = 'done' | 'chapter' | 'needs' | 'poor' | 'buy';
export function stateOf(u: UpgradeData, s: Readonly<Pick<GameState, 'upgrades' | 'chapter' | 'money'>>, cost: number): CardState {
  if ((s.upgrades[u.id] ?? 0) >= u.maxLevel) return 'done';
  if (s.chapter < u.chapter) return 'chapter';
  if (u.requires.some((r) => !s.upgrades[r])) return 'needs';
  return s.money < cost ? 'poor' : 'buy';
}
const missing = (u: UpgradeData, s: Readonly<GameState>) => u.requires.find((r) => !s.upgrades[r]) ?? '';
const live = (u: UpgradeData) => (s: Readonly<GameState>) => {
  const level = s.upgrades[u.id] ?? 0, cost = level < u.maxLevel ? ui.sim.upgradeCost(u.id) : 0;
  return { level, cost, st: stateOf(u, s, cost), need: missing(u, s) };
};

let lastBranch: UpgradeBranch = 'hands';
export function openBranch(b: UpgradeBranch): void { lastBranch = b; }

export function ResearchPage() {
  const [branch, setBranch] = useState<UpgradeBranch>(lastBranch);
  const turn = (b: UpgradeBranch) => { if (b === branch) return; ui.play('uiOpen'); lastBranch = b; setBranch(b); };
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.key.startsWith('Arrow') || e.ctrlKey || e.metaKey || e.altKey) return;
      const at = document.activeElement as HTMLElement | null; if (at?.closest('.k-tabs') && e.key !== 'ArrowDown') return;
      const drawers = [...root.current!.querySelectorAll<HTMLElement>('.m-drawer')], cards = [...root.current!.querySelectorAll<HTMLElement>('.m-ucard')];
      e.preventDefault();
      if (at?.closest('.m-cabinet')) {
        if (e.key === 'ArrowRight') cards[0]?.focus();
        const to = drawers[drawers.indexOf(at) + (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0)]; if (to && to !== at) { to.focus(); to.click(); }
        return;
      }
      const from = cards.find((c) => c === at); if (!from) { cards[0]?.focus(); return; }
      const p = (c: HTMLElement) => [Number(c.dataset.row), Number(c.dataset.col)] as const, [r, c] = p(from);
      const side = e.key === 'ArrowLeft' || e.key === 'ArrowRight', dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      let best: HTMLElement | null = null, min = Infinity;
      for (const x of cards) { const [xr, xc] = p(x), dr = xr - r, dc = xc - c; if (side ? dr !== 0 || dc * dir <= 0 : dr * dir <= 0) continue; const d = Math.abs(dr) * 10 + Math.abs(dc); if (d < min) { min = d; best = x; } }
      if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); } else if (e.key === 'ArrowLeft') root.current!.querySelector<HTMLElement>('.m-drawer[aria-selected=true]')?.focus();
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (!document.activeElement || document.activeElement === document.body) root.current?.querySelector<HTMLElement>('.m-drawer[aria-selected=true]')?.focus({ preventScroll: true }); }, []);
  return <div class="m-research" ref={root}>
    <Head title={t('ui.menu.research.title')} sub={t('ui.menu.research.sub')} />
    <div class="m-rbody">
      <div class="m-cabinet" role="tablist" aria-orientation="vertical">{BRANCHES.map((b) => <Drawer key={b} b={b} open={b === branch} onOpen={() => turn(b)} />)}</div>
      <Branch key={branch} b={branch} />
    </div>
  </div>;
}

function Drawer({ b, open, onOpen }: { b: UpgradeBranch; open: boolean; onOpen: () => void }) {
  const v = useSel((s) => {
    let have = 0, all = 0, buy = 0;
    for (const u of OF[b]) { const l = s.upgrades[u.id] ?? 0; have += l; all += u.maxLevel; if (l < u.maxLevel && stateOf(u, s, ui.sim.upgradeCost(u.id)) === 'buy') buy++; }
    return { have, all, buy };
  }, [b]);
  return <button type="button" role="tab" aria-selected={open} tabIndex={open ? 0 : -1} data-autofocus={open || undefined} class="m-drawer" onPointerEnter={() => ui.play('uiHover')} onClick={onOpen}>
    <span class="lab"><Icon id={ICON[b]} />{t(`branch.${b}`)}</span>
    <span class="pull" />
    <span class="prog"><Bar value={v.have / v.all} color={v.have === v.all ? 'var(--sage)' : 'var(--brass-l)'} /><small class="num">{v.have === v.all ? t('ui.menu.research.allDone') : t('ui.menu.research.progress', { a: v.have, b: v.all })}</small></span>
    {v.buy > 0 && <b class="m-count num" key={v.buy} title={t('ui.menu.research.ready', { n: v.buy })}>{v.buy}</b>}
  </button>;
}

// Card geometry in rem; the SVG lines use the same numbers.
const W = 11.3, H = 5.9, PX = 12.15, PY = 7.75;
const trees = new Map<UpgradeBranch, TreeLayout>();
const treeOf = (b: UpgradeBranch): TreeLayout => { let l = trees.get(b); if (!l) trees.set(b, l = layoutTree(OF[b])); return l; };
function Branch({ b }: { b: UpgradeBranch }) {
  const defs = OF[b], tree = treeOf(b);
  const [cur, setCur] = useState(defs[0]!.id), [slam, setSlam] = useState<{ id: string; n: number } | null>(null);
  const got = useSel((s) => defs.map((u) => (s.upgrades[u.id] ? 1 : 0)).join(''), [b]);
  const has = (id: string) => got[defs.findIndex((u) => u.id === id)] === '1';
  const timer = useRef(0);
  useEvent('upgrade', ({ id }) => {
    if (!defs.some((u) => u.id === id)) return;
    setSlam((s) => ({ id, n: (s?.n ?? 0) + 1 })); clearTimeout(timer.current); timer.current = window.setTimeout(() => setSlam(null), 1100);
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  const width = tree.cols * PX - (PX - W), height = tree.rows * PY - (PY - H);
  const lines = [...tree.edges].sort((a, z) => Number(has(a.from)) - Number(has(z.from)));
  return <div class="m-branch" role="tabpanel">
    <div class="m-tree k-scroll"><div class="in" style={{ width: `${width}rem`, height: `${height}rem` }}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">{lines.map((e) => {
        const a = tree.nodes.get(e.from)!, z = tree.nodes.get(e.to)!, x1 = a.col * PX + W / 2, x2 = z.col * PX + W / 2, y1 = a.row * PY + H, y2 = z.row * PY, y = y2 - 0.6 - e.lane * 0.36;
        const pts: [number, number][] = e.via === null ? [[x1, y1], [x1, y], [x2, y], [x2, y2]] : [[x1, y1], [x1, y1 + 0.4], [(e.via + 1) * PX - (PX - W) / 2, y1 + 0.4], [(e.via + 1) * PX - (PX - W) / 2, y], [x2, y], [x2, y2]];
        return <path class={cx(has(e.from) && 'on', (e.from === cur || e.to === cur) && 'hot')} d={roundPath(pts)} />;
      })}</svg>
      {defs.map((u) => { const p = tree.nodes.get(u.id)!; return <UpCard key={u.id} u={u} row={p.row} col={p.col} on={cur === u.id} slam={slam?.id === u.id ? slam.n : 0} onCur={setCur} />; })}
    </div></div>
    <Folder u={UPGRADE_BY_ID.get(cur) ?? defs[0]!} />
  </div>;
}

/** Right-angled line with soft corners. */
function roundPath(p: readonly [number, number][], radius = 0.35): string {
  let d = `M${p[0]![0]} ${p[0]![1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [ax, ay] = p[i - 1]!, [bx, by] = p[i]!, [cx, cy] = p[i + 1]!, l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by);
    if (!l1 || !l2) continue;
    const r = Math.min(radius, l1 / 2, l2 / 2);
    d += `L${bx - ((bx - ax) / l1) * r} ${by - ((by - ay) / l1) * r}Q${bx} ${by} ${bx + ((cx - bx) / l2) * r} ${by + ((cy - by) / l2) * r}`;
  }
  const e = p[p.length - 1]!; return `${d}L${e[0]} ${e[1]}`;
}

const UpCard = memo(function UpCard(p: { u: UpgradeData; row: number; col: number; on: boolean; slam: number; onCur: (id: string) => void }) {
  const { u } = p, v = useSel(live(u), [u.id]); const [no, setNo] = useState(0);
  const buy = () => { if (v.st === 'buy') ui.act({ type: 'buyUpgrade', id: u.id }); else { ui.play(v.st === 'done' ? 'uiClick' : 'deny'); if (v.st !== 'done') setNo(no + 1); } };
  return <button type="button" class={cx('k-card m-ucard', v.st, p.on && 'on')} data-row={p.row} data-col={p.col} style={{ left: `${p.col * PX}rem`, top: `${p.row * PY}rem`, width: `${W}rem`, height: `${H}rem` }}
    onPointerEnter={() => { ui.play('uiHover'); p.onCur(u.id); }} onFocus={() => p.onCur(u.id)} onClick={buy}>
    <Icon id={u.icon} class="pic" /><span class="nm">{name(u.id)}</span>
    <span class="m-pips" aria-label={t('ui.menu.research.level', { a: v.level, b: u.maxLevel })}>{Array.from({ length: u.maxLevel }, (_, i) => <i class={i < v.level ? 'f' : ''} />)}</span>
    <span class={cx('act', no > 0 && 'no')} key={no}>
      {v.st === 'buy' || v.st === 'poor' ? <span class="k-btn brass sm m-tag" aria-disabled={v.st === 'poor' ? 'true' : undefined}><Price value={v.cost} /></span>
        : v.st === 'needs' ? <small><Icon id="lock" class="sm" />{t('ui.menu.research.needs', { name: name(v.need) })}</small>
          : v.st === 'chapter' ? <small><Icon id="clock" class="sm" />{t('ui.menu.chapter', { n: u.chapter })}</small> : null}
    </span>
    {v.st === 'done' ? <Stamp key={`d${p.slam}`} class="mark" tone="green" tilt={-8} slam={p.slam > 0}>{t('ui.menu.done')}</Stamp>
      : p.slam > 0 && <Stamp key={p.slam} class="mark go" tilt={-8} slam>{t('ui.menu.approved')}</Stamp>}
  </button>;
});

/** The pulled folder at the bottom: everything about the card under the pointer. */
function Folder({ u }: { u: UpgradeData }) {
  const v = useSel(live(u), [u.id]);
  const short = useSel((s) => { const m = ui.sim.upgradeCost(u.id) - s.money; return m > 0 ? { n: Math.ceil(m), sec: s.rates.moneyPerSec > 0 ? Math.ceil(m / s.rates.moneyPerSec) : 0 } : null; }, [u.id]);
  const steps = levelSteps(u.effects, v.level, u.maxLevel), T = (k: string, p?: Record<string, string | number>) => t(`ui.menu.research.${k}`, p);
  const say = v.st === 'done' ? T('sDone') : v.st === 'chapter' ? T('sChapter', { n: u.chapter }) : v.st === 'needs' ? T('sNeeds', { name: name(v.need) }) : v.st === 'buy' || !short ? T('sBuy') : short.sec ? T('sMoney', { n: fmt(short.n), t: span(short.sec) }) : T('sMoneyNever', { n: fmt(short.n) });
  return <div class="m-folder">
    <Icon id={u.icon} class="big" />
    <div class="txt"><h3>{name(u.id)} <small class="num">{T('level', { a: v.level, b: u.maxLevel })}</small></h3><p>{t(`upgrade.${u.id}.desc`)}</p><p class={cx('say', v.st)}>{say}</p></div>
    <div class="steps">{steps ? steps.map((s) => <div class="m-step"><small>{s.label}</small><span class="num"><b>{s.now}</b>{s.next && <><Icon id="arrow" /><b class="nx">{s.next}</b></>}</span></div>) : <p>{T('once')}</p>}</div>
  </div>;
}
