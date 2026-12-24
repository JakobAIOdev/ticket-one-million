/** Top centre: the number. Top right: money, gauges, permits. */
import { useRef } from 'preact/hooks';
import { fmt, t } from '@/shared/i18n';
import { CHAPTER_END } from '@/shared/queuePath';
import { TOTAL_PEOPLE } from '@/shared/types';
import { MACHINES } from '@/content/machines';
import { Bar, Card, cx, Key, Tape } from '../kit/kit';
import { Icon } from '../icons';
import { settings, ui, useEvent, useFrame, useSel } from '../store';
import { FlapCounter } from './flap';
import { KEYS } from './keys';
import { rate } from './parts';

function chapterProgress(chapter: number, remaining: number): number {
  const to = CHAPTER_END[chapter - 1] ?? 0, from = chapter > 1 ? CHAPTER_END[chapter - 2]! : TOTAL_PEOPLE;
  return Math.round(Math.min(1, Math.max(0, (from - remaining) / (from - to))) * 500) / 500;
}
export function Counter() {
  const s = useSel((g) => ({ ch: g.chapter, p: chapterProgress(g.chapter, g.remaining), r: rate(g.rates.peoplePerSec) }));
  return <div class="h-top">
    <div class="h-board">
      <s /><s /><s /><s />
      <FlapCounter />
      <div class="plate">{t('ui.hud.ahead')}</div>
    </div>
    <div class="h-strip">
      <div class="row"><Tape color="var(--terra-d)">{t('ui.hud.chapter', { n: s.ch, name: t(`chapter.${s.ch}.name`) })}</Tape><span class="num" title={t('ui.hud.served')}><Icon id="people" />{t('ui.perSec', { n: s.r })}</span></div>
      <Bar value={s.p} color="var(--terra)" />
    </div>
  </div>;
}

export function Wallet() {
  const num = useRef<HTMLSpanElement>(null), icon = useRef<HTMLSpanElement>(null);
  const shown = useRef(-1), text = useRef(''), seen = useRef(ui.sim.state.money), rest = useRef(0);
  const income = useSel((g) => rate(g.rates.moneyPerSec));
  useEvent('loaded', () => { shown.current = -1; seen.current = ui.sim.state.money; });
  useFrame((dt) => {
    const m = ui.sim.state.money, still = settings.value.reducedMotion;
    if (shown.current < 0 || still) shown.current = m;
    const d = m - shown.current; shown.current = Math.abs(d) < 0.5 ? m : shown.current + d * (1 - Math.exp(-9 * dt));
    const s = fmt(shown.current + 1e-6); if (s !== text.current) num.current!.textContent = text.current = s;
    // Pulse for money that stands out against the running income, at most once a second.
    rest.current -= dt; const gain = m - seen.current; seen.current = m;
    if (!still && rest.current <= 0 && gain > 1 && gain > m * 0.02 && gain > ui.sim.state.rates.moneyPerSec * 1.5) {
      rest.current = 1; icon.current!.animate([{ transform: 'none' }, { transform: 'scale(1.35) rotate(-14deg)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.25,1.15)' });
    }
  });
  return <div class="h-wallet"><span ref={icon} class="coin"><Icon id="coin" /></span><span ref={num} class="sum num" /><span class="inc num">{t('ui.hud.income', { n: income })}</span></div>;
}

function Gauge(p: { icon: string; label: string; value: number; text: string; bad: boolean; color: string }) {
  return <div class={cx('h-gauge', p.bad && 'bad')}><Icon id={p.icon} /><span class="l">{p.label}</span><Bar value={p.value} color={p.bad ? 'var(--red)' : p.color} label={p.label} /><span class="v num">{p.text}</span></div>;
}
/** Share of the supply in use; a full red bar means more is wanted than there is. */
const load = (supply: number, demand: number): number => Math.round((supply > 0 ? Math.min(1, demand / supply) : demand > 0 ? 1 : 0) * 100) / 100;
export function Gauges() {
  const s = useSel((g) => {
    const r = g.rates; let staff = g.chapter >= 3;
    if (!staff) for (const m of g.machines.values()) if (MACHINES[m.def].mood !== 0) { staff = true; break; }
    return {
      power: r.powerSupply > 0 || r.powerDemand > 0, ps: fmt(r.powerSupply), pd: fmt(r.powerDemand), pv: load(r.powerSupply, r.powerDemand), pb: r.powerSupply < r.powerDemand,
      mood: staff, m: Math.round(g.mood),
      flow: g.chapter >= 2 && g.remaining > 0, fs: rate(r.flowSupply), fd: rate(r.flowDemand), fv: load(r.flowSupply, r.flowDemand), fb: r.flowSupply < r.flowDemand,
    };
  });
  if (!s.power && !s.mood && !s.flow) return null;
  return <div class="h-gauges">
    {s.power && <Gauge icon="power" label={t('ui.hud.power')} value={s.pv} text={t('ui.hud.of', { a: s.pd, b: s.ps })} bad={s.pb} color="var(--brass)" />}
    {s.flow && <Gauge icon="flow" label={t('ui.hud.flow')} value={s.fv} text={t('ui.hud.of', { a: s.fd, b: s.fs })} bad={s.fb} color="var(--blue)" />}
    {s.mood && <Gauge icon={s.m >= 65 ? 'mood' : s.m >= 40 ? 'mood-mid' : 'mood-low'} label={t('ui.hud.mood')} value={s.m / 100} text={String(s.m)} bad={s.m < 30} color="var(--sage)" />}
  </div>;
}
export function PermitSlip() {
  const n = useSel((g) => g.permits);
  if (n <= 0) return null;
  return <div class="h-permit"><Icon id="permit" /><span>{n === 1 ? t('ui.hud.permits1') : t('ui.hud.permits', { n })}</span><Key>{KEYS.permits}</Key></div>;
}
export function Money() { return <Card class="h-money"><Wallet /><Gauges /></Card>; }
