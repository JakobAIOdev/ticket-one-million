/** Bottom centre: what you carry, or the tool you are holding instead. */
import { useRef } from 'preact/hooks';
import { t } from '@/shared/i18n';
import type { FailReason, MachineId } from '@/shared/types';
import { STAT_BASE } from '@/content/effects';
import { Card, cx, Price, Tape } from '../kit/kit';
import { Icon } from '../icons';
import { ui, useEvent, useSel } from '../store';
import { KEYS, player } from './keys';
import { Do, tx } from './parts';

const SHEETS = 9;
/** `layers`: one letter per drawn sheet, bottom to top; p paper, f form, s stamped, g golden. */
function Stack({ layers }: { layers: string }) {
  const n = layers.length;
  return <svg class="h-stack" viewBox="0 0 48 40" aria-hidden="true">
    {[...layers].map((c, i) => { const y = 30 - i * 2.6, x = (i * 7) % 3 - 1; return <g transform={`translate(${x} ${y})`}>
      <path d="M3 0 24-8 45 0 24 8z" fill={c === 'g' ? '#f5c02c' : i % 2 ? '#fffdf5' : '#f1e6ca'} stroke="#2b2a33" stroke-width="1.300" stroke-linejoin="round" />
      {i === n - 1 && c !== 'p' && <path d="m15-2 10-3.800M19 0 29-3.800M23 2l5-1.900" stroke="#2b2a33" stroke-width="1.200" stroke-linecap="round" />}
      {i === n - 1 && (c === 's' || c === 'g') && <ellipse cx="33.500" cy="0" rx="4.600" ry="2.200" fill="#d8574a" stroke="#2b2a33" stroke-width="1" />}
    </g>; })}
  </svg>;
}
function Carry() {
  const c = useSel((s) => {
    const items = s.players.get(ui.sim.me)?.carry ?? []; let gold = 0, kind = '', layers = '';
    for (const i of items) { if (i.golden) gold++; kind = !kind || kind === i.kind ? i.kind : 'mixed'; }
    const k = Math.min(SHEETS, items.length); for (let i = 0; i < k; i++) { const it = items[k === 1 ? items.length - 1 : Math.round((i * (items.length - 1)) / (k - 1))]!; layers += it.golden ? 'g' : it.kind[0]; }
    return { n: items.length, max: s.player.carryMax, gold, kind, layers };
  });
  if (!c.n) return null;
  const full = c.n >= c.max;
  return <Card class="h-carry">
    <Stack layers={c.layers} />
    <div class="cnt num"><b>{c.n}</b> / {c.max}</div>
    <div class="what"><span>{t(`ui.hud.${c.n === 1 ? 'one' : 'many'}.${c.kind}`)}</span>
      <span class="sub">{c.gold > 0 && <span class="gold"><Icon id="star" />{t('ui.hud.golden', { n: c.gold })}</span>}{full && <span class="full">{t('ui.hud.full')}</span>}{!full && !c.gold && <Do k={KEYS.drop} minor>{t('ui.hud.do.drop')}</Do>}</span></div>
  </Card>;
}

const LINE: ReadonlySet<string> = new Set(['belt', 'fastBelt', 'rope']);
export function Hands() {
  const mode = useSel(() => player().mode);
  return mode === 'walk' ? <Carry /> : mode === 'build' ? <BuildBar /> : mode === 'demolish' ? <DemolishBar /> : <LinkBar />;
}
function BuildBar() {
  // The player module names the ghost through `build`. Without it, the last thing placed is the best guess.
  const last = useRef<MachineId | null>(null);
  useEvent('built', (e) => { if (e.player === ui.sim.me) last.current = ui.sim.state.machines.get(e.uid)?.def ?? null; });
  const b = useSel((s) => {
    const p = player().build, def = p?.def ?? last.current, moving = p?.moving ?? false; if (!def) return null;
    const cost = moving ? 0 : ui.sim.costOf(def), short = s.money < cost;
    return { def, moving, cost, short, reason: (short ? 'money' : p?.reason ?? null) as FailReason | null };
  });
  return <Card class="h-mode">
    <div class="id"><Tape>{b ? t(`machine.${b.def}.name`) : t('ui.hud.mode.build')}</Tape>{b && b.cost > 0 && <Price value={b.cost} class={b.short ? 'poor' : 'rich'} />}{b?.moving && <span class="note">{t('ui.hud.mode.move')}</span>}
      {b?.reason && <span class="why"><Icon id="warn" />{tx([`fail.${b.reason}`, `ui.fail.${b.reason}`])}</span>}</div>
    <div class="acts"><Do k={KEYS.primary} off={!!b?.reason}>{t(b && !b.moving && LINE.has(b.def) ? 'ui.hud.do.lay' : 'ui.hud.do.place')}</Do><Do k={KEYS.rotate}>{t('ui.hud.do.rotate')}</Do><Do k={KEYS.cancel}>{t('ui.hud.do.cancel')}</Do></div>
  </Card>;
}
function DemolishBar() {
  const d = useSel((s) => { const g = player().target, m = g?.kind === 'machine' ? s.machines.get(g.uid) : undefined; return { def: m?.def ?? null, all: (s.upgrades.salvage ?? 0) > 0 }; });
  return <Card class="h-mode red">
    <div class="id"><Tape color="var(--red)">{d.def ? t(`machine.${d.def}.name`) : t('ui.hud.mode.demolish')}</Tape><span class="note">{!d.def ? t('ui.hud.aimMachine') : d.all ? t('ui.hud.refundAll') : t('ui.hud.refund', { n: Math.round(STAT_BASE.refund * 100) })}</span></div>
    <div class="acts"><Do k={KEYS.primary} off={!d.def}>{t('ui.hud.do.tearDown')}</Do><Do k={KEYS.demolish}>{t('ui.hud.do.leave')}</Do></div>
  </Card>;
}
function LinkBar() {
  const l = useSel((s) => {
    const p = player(), g = p.target, m = g?.kind === 'machine' ? s.machines.get(g.uid) : undefined, f = p.linkFrom != null ? s.machines.get(p.linkFrom) : undefined;
    return { known: p.linkFrom !== undefined, from: f?.def ?? null, to: m && m.uid !== f?.uid ? m.def : null };
  });
  return <Card class="h-mode">
    <div class="id"><Tape>{l.from ? t(`machine.${l.from}.name`) : t('ui.hud.mode.link')}</Tape>{l.from && l.to && <><Icon id="arrow" /><Tape>{t(`machine.${l.to}.name`)}</Tape></>}<span class={cx('note', l.from && l.to && 'gone')}>{t(l.from ? 'ui.hud.linkTo' : 'ui.hud.linkStart')}</span></div>
    <div class="acts"><Do k={KEYS.primary}>{t(l.from ? 'ui.hud.do.pickTo' : 'ui.hud.do.pickFrom')}</Do><Do k={KEYS.link}>{t('ui.hud.do.cancel')}</Do></div>
  </Card>;
}
