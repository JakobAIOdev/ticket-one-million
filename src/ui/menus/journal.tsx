import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ACHIEVEMENTS } from '@/content';
import type { AchievementData } from '@/content/achievements';
import type { Mods } from '@/content/effects';
import { fmt, fmtFull, t } from '@/shared/i18n';
import { TOTAL_PEOPLE, type GameState } from '@/shared/types';
import { computeMods } from '@/sim/mods';
import type { SimState } from '@/sim/state';
import { Icon } from '../icons';
import { Bar, Btn, Card, Clip, cx, Segmented, Stamp, Tape } from '../kit/kit';
import { go, ui, useSel } from '../store';
import { analyse, type Finding, type Report, type Stage } from './bottleneck';
import { effectText } from './effects';
import { samples } from './history';
import { Head, num, span } from './parts';

export type JournalTab = 'overview' | 'bottleneck' | 'awards';
let lastTab: JournalTab = 'overview';
/** Lets other screens open the journal on a certain section. */
export function openJournalAt(tab: JournalTab): void { lastTab = tab; }

export function JournalPage() {
  const [tab, setTab] = useState(lastTab); const root = useRef<HTMLDivElement>(null);
  const turn = (v: JournalTab) => { lastTab = v; setTab(v); };
  useEffect(() => {
    // The kit's trap focuses the first tab when the binder opens; the sections are the better place to start.
    requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body || document.activeElement === document.querySelector('.k-tab')) focusSection(); });
    const focusSection = () => root.current?.querySelector<HTMLElement>('.k-seg [aria-checked=true]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!dir || !(document.activeElement as HTMLElement | null)?.closest('.m-journal .k-seg')) return;
      const all = [...root.current!.querySelectorAll<HTMLElement>('.k-seg button')], to = all[all.indexOf(document.activeElement as HTMLElement) + dir]; e.preventDefault(); to?.focus(); to?.click();
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  }, []);
  return <div class="m-journal" ref={root}>
    <Head title={t('ui.menu.journal.title')}>
      <Segmented value={tab} label={t('ui.menu.journal.title')} onPick={turn} options={(['overview', 'bottleneck', 'awards'] as const).map((id) => ({ id, label: t(`ui.menu.journal.${id}`) }))} />
    </Head>
    {tab === 'overview' ? <Overview /> : tab === 'bottleneck' ? <Bottleneck /> : <Awards />}
  </div>;
}

// ---------- Overview ----------
function Overview() {
  const v = useSel((s) => ({
    left: Math.ceil(s.remaining), pps: Math.round(s.rates.peoplePerSec * 100) / 100, mps: Math.round(s.rates.moneyPerSec * 100) / 100, chapter: s.chapter,
    ps: Math.floor(s.rates.powerSupply), pd: Math.ceil(s.rates.powerDemand), fs: Math.floor(s.rates.flowSupply), fd: Math.ceil(s.rates.flowDemand), mood: Math.round(s.mood),
  }));
  const f = useSel((s) => { let research = 0; for (const k in s.upgrades) research += s.upgrades[k]!; return { ...s.stats, time: Math.floor(s.time / 60) * 60, standing: s.machines.size, interns: s.interns.length, shift: s.shift + 1, research, permits: s.ownedPermits.length }; });
  const O = (k: string, p?: Record<string, string | number>) => t(`ui.menu.over.${k}`, p);
  const file: [string, string][] = [
    ['time', span(f.time)], ['served', fmtFull(f.served)], ['earned', fmt(f.earned)], ['built', fmt(f.built)], ['standing', fmt(f.standing)], ['interns', fmt(f.interns)], ['research', fmt(f.research)],
    ['stamped', fmt(f.stamped)], ['perfect', fmt(f.perfect)], ['thrown', fmt(f.thrown)], ['shoved', fmt(f.shoved)], ['permits', fmt(f.permits)], ['shift', fmt(f.shift)],
  ];
  return <div class="m-over k-scroll">
    <Card class="queue" clip={-2}>
      <Tape>{O('chapter', { n: v.chapter, name: t(`chapter.${v.chapter}.name`) })}</Tape>
      <strong class="num">{fmtFull(v.left)}</strong><p>{O('waiting')}</p>
      <Bar value={1 - v.left / TOTAL_PEOPLE} color="var(--red)" />
      <p class="eta"><Icon id="clock" />{v.left <= 0 ? O('etaDone') : v.pps > 0 ? O('eta', { t: span(v.left / v.pps) }) : O('etaNever')}</p>
    </Card>
    <Spark />
    <Card class="now" title={O('rates')}>
      <Rate icon="people" label={O('people')} value={v.pps < 1 && v.pps > 0 ? O('perMin', { n: num(v.pps * 60) }) : O('perSec', { n: num(v.pps) })} />
      <Rate icon="coin" label={O('money')} value={v.mps < 1 && v.mps > 0 ? O('perMin', { n: num(v.mps * 60) }) : O('perSec', { n: num(v.mps) })} />
      <Supply icon="power" label={O('power')} have={v.ps} need={v.pd} text={O('powerV', { have: fmt(v.ps), need: fmt(v.pd) })} />
      <Supply icon="flow" label={O('flow')} have={v.fs} need={v.fd} text={O('flowV', { have: fmt(v.fs), need: fmt(v.fd) })} />
      <div class="m-rate"><Icon id={v.mood >= 60 ? 'mood' : v.mood >= 35 ? 'mood-mid' : 'mood-low'} /><span>{O('mood')}<small>{O(v.mood >= 85 ? 'moodHigh' : v.mood >= 35 ? 'moodOk' : 'moodLow')}</small></span><b class="num">{O('moodV', { n: v.mood })}</b><Bar value={v.mood / 100} color={v.mood >= 60 ? 'var(--sage)' : v.mood >= 35 ? 'var(--brass)' : 'var(--red)'} /></div>
    </Card>
    <Card class="m-file" title={O('file')}><dl>{file.map(([k, x]) => <div><dt>{O(k)}</dt><dd class="num">{x}</dd></div>)}</dl></Card>
  </div>;
}
function Rate(p: { icon: string; label: string; value: string }) { return <div class="m-rate"><Icon id={p.icon} /><span>{p.label}</span><b class="num">{p.value}</b></div>; }
/** Supply against demand: the bar is what is needed, filled by what is there. */
function Supply(p: { icon: string; label: string; have: number; need: number; text: string }) {
  const ok = p.have >= p.need, k = p.need <= 0 ? 'unused' : ok ? 'enough' : 'short';
  return <div class={cx('m-rate', !ok && 'short')}><Icon id={p.icon} /><span>{p.label}<small>{t(`ui.menu.over.${k}`)}</small></span><b class="num">{p.text}</b><Bar value={p.need > 0 ? p.have / p.need : 1} color={ok ? 'var(--sage)' : 'var(--red)'} /></div>;
}
function Spark() {
  const n = useSel(() => samples.length ? samples[samples.length - 1]!.t : 0); void n;
  const W = 420, H = 110, max = Math.max(...samples.map((s) => s.v), 1e-6), t0 = samples[0]?.t ?? 0, dt = Math.max(1, (samples[samples.length - 1]?.t ?? 1) - t0);
  const pts = samples.map((s) => `${(((s.t - t0) / dt) * W).toFixed(1)} ${(H - 4 - (s.v / max) * (H - 14)).toFixed(1)}`), last = samples[samples.length - 1];
  return <Card class="spark" title={<>{t('ui.menu.over.spark')}{samples.length > 4 && <small class="num">{t('ui.menu.over.peak', { n: num(max) })}</small>}</>}>
    {samples.length > 4 && last ? <div class="m-plot"><svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><path class="area" d={`M0 ${H}L${pts.join('L')}L${W} ${H}z`} /><path class="line" d={`M${pts.join('L')}`} /></svg></div> : <p>{t('ui.menu.over.sparkWait')}</p>}
  </Card>;
}

// ---------- Bottleneck ----------
const modsOf = (s: Readonly<GameState>): Mods => computeMods(s as unknown as SimState);
function report(): Report { const s = ui.sim.state; return analyse(s, { unlocked: (d) => ui.sim.isUnlocked(d), cost: (d) => ui.sim.costOf(d), mods: modsOf(s) }); }

/** Once per second is plenty, and keeps the text from flickering. */
function useReport(): Report {
  const [r, set] = useState(report);
  useEffect(() => { const i = setInterval(() => set(report()), 1000); return () => clearInterval(i); }, []);
  return r;
}
const F = (k: string, p?: Record<string, string | number>) => t(`ui.menu.find.${k}`, p);
export function describe(f: Finding): { title: string; text: string; advice: string } {
  const stage = f.stage ? t(`ui.menu.stage.${f.stage}`) : '', p = { have: num(f.have), need: num(f.need), n: f.count, stage, pct: f.need ? Math.round((f.have / f.need) * 100) : 100 };
  const own = f.id === 'missing' || f.id === 'stage', titled = own || f.id === 'link' || f.id === 'hand';
  const title = F(titled ? `${f.id}.${f.stage}.t` : `${f.id}.t`);
  const text = own ? F(`${f.id}.${f.stage}.d`, p) : f.id === 'jam' ? F(f.count === 1 ? 'jam.d1' : 'jam.d', p) : f.id === 'hand' || f.id === 'allHand' ? F(f.count > 0 ? `${f.id}.d1` : `${f.id}.d`, p) : F(`${f.id}.d`, p);
  const s = f.suggestion, D = (k: string, q?: Record<string, string | number>) => t(`ui.menu.do.${k}`, q);
  let advice: string;
  if (s.kind === 'text') advice = D(s.key);
  else if (s.kind === 'research') advice = D('research', { name: t(`upgrade.${s.id}.name`) });
  else {
    const q = { name: t(`machine.${s.def}.name`), n: s.n, each: num(s.each) }, one = s.n === 1 ? '1' : '';
    advice = f.id === 'empty' || f.id === 'missing' ? D('first', q) : f.id === 'hand' || f.id === 'allHand' ? D('auto', q) : f.id === 'fine' ? D('grow', q) : f.id === 'power' || f.id === 'flow' ? D(`buildSupply${one}`, q) : D(`build${one}`, q);
    if (s.lacks) advice += ` ${D(`power${one}`, { n: num(s.lacks) })}`;
  }
  return { title, text, advice };
}
function Bottleneck() {
  const r = useReport(), N = (k: string, p?: Record<string, string | number>) => t(`ui.menu.neck.${k}`, p);
  const d = describe(r.head), s = r.head.suggestion, max = Math.max(...r.stages.map((x) => Math.max(x.cap, x.hand)), 1e-6);
  const rates = useSel((g) => ({ ps: Math.floor(g.rates.powerSupply), pd: Math.ceil(g.rates.powerDemand), fs: Math.floor(g.rates.flowSupply), fd: Math.ceil(g.rates.flowDemand) }));
  const slow = r.head.id === 'stage' || r.head.id === 'hand' || r.head.id === 'missing' ? r.head.stage : null;
  const fine = r.head.id === 'fine';
  return <div class="m-neck k-scroll">
    <div class={cx('k-card m-memo', fine && 'fine')}>
      <Clip left={2} />
      <div class="what"><Tape color={fine ? 'var(--green)' : 'var(--terra-d)'}>{N('memo')}</Tape><h3>{d.title}</h3><p>{d.text}</p><small>{r.through > 0 ? N('limit', { n: num(r.through) }) : N('limitNone')}</small></div>
      <div class="todo"><h4>{N('do')}</h4><p>{d.advice}</p>
        {s.kind === 'build' && ui.sim.isUnlocked(s.def) && <Btn tone="blue" onClick={() => { go('none'); ui.host.startBuild(s.def); }} off={ui.sim.state.money < ui.sim.costOf(s.def)}><Icon id="hammer" />{N('place', { name: t(`machine.${s.def}.name`) })}</Btn>}
        {s.kind === 'research' && <Btn tone="blue" onClick={() => go('research')}><Icon id="cabinet" />{N('toResearch')}</Btn>}
      </div>
      {fine && <Stamp class="ok" tone="green" size={1.5} tilt={-7}>{t('ui.menu.approved')}</Stamp>}
    </div>
    <Card class="stages" title={<>{N('stages')}<small>{N('stagesNote')}</small></>}>
      {r.stages.map((x) => <StageRow x={x} max={max} slow={slow === x.id} />)}
    </Card>
    <div class="side">
      <Card class="supply" title={N('supply')}>
        <Supply icon="power" label={t('ui.menu.over.power')} have={rates.ps} need={rates.pd} text={N('powerV', { have: fmt(rates.ps), need: fmt(rates.pd) })} />
        <Supply icon="flow" label={t('ui.menu.over.flow')} have={rates.fs} need={rates.fd} text={N('perSecPeople', { have: fmt(rates.fs), need: fmt(rates.fd) })} />
      </Card>
      <Card class="m-also" title={N('also')}>{!r.rest.length && <p>{N('alsoNone')}</p>}<ul>{r.rest.slice(0, 5).map((f) => <li><Icon id="warn" />{t(`ui.menu.note.${f.id}`, { n: f.count, have: num(f.have), need: num(f.need), stage: f.stage ? t(`ui.menu.stage.${f.stage}`) : '' })}</li>)}</ul></Card>
    </div>
  </div>;
}
const STAGE_ICON = { paper: 'item-paper', print: 'item-form', stamp: 'item-stamped', counter: 'people' } as const;
function StageRow({ x, max, slow }: { x: Stage; max: number; slow: boolean }) {
  const N = (k: string, p?: Record<string, string | number>) => t(`ui.menu.neck.${k}`, p), manual = x.cap === 0 && x.hand > 0, lost = x.cap - x.eff > x.cap * 0.02;
  return <div class={cx('m-stage', slow && 'slow')}>
    <Icon id={STAGE_ICON[x.id]} class="pic" />
    <div class="lb"><b>{t(`ui.menu.stage.${x.id}`)}</b><small>{x.machines === 0 ? N('noMachines') : x.machines === 1 ? N('machinesOne') : N('machines', { n: x.machines })}</small></div>
    <div class="tr"><i class="cap" style={{ transform: `scaleX(${x.cap / max})` }} /><i class={cx('eff', manual && 'hand')} style={{ transform: `scaleX(${(manual ? x.hand : x.eff) / max})` }} /></div>
    <div class="vl"><b class="num">{N('unit', { n: num(manual ? x.hand : x.eff) })}</b><small>{slow && x.machines > 0 && !manual ? N('limitMark') : manual ? N('hand') : lost ? N('lost', { n: num(x.cap) }) : ''}</small></div>
  </div>;
}

// ---------- Achievements ----------
function Awards() {
  const got = useSel((s) => s.achievements.join()), have = new Set(got.split(',')), n = ACHIEVEMENTS.filter((a) => have.has(a.id)).length;
  return <div class="m-awards">
    <div class="m-mile"><span>{t('ui.menu.award.count', { a: n, b: ACHIEVEMENTS.length })}</span><Bar value={n / ACHIEVEMENTS.length} color="var(--brass)" /><b>{t(n ? 'ui.menu.award.bonus' : 'ui.menu.award.none')}</b></div>
    <div class="k-scroll m-wall" tabIndex={0}>{ACHIEVEMENTS.map((a) => <Award key={a.id} a={a} got={have.has(a.id)} />)}</div>
  </div>;
}
function Award({ a, got }: { a: AchievementData; got: boolean }) {
  if (a.hidden && !got) return <div class="m-award secret"><Icon id="lock" class="pic" /><h4>{t('ui.menu.award.secret')}</h4><p>{t('ui.menu.award.secretText')}</p><span class="m-black" aria-hidden="true"><i /><i /></span></div>;
  const body: ComponentChildren = <><Icon id={a.icon} class="pic" /><h4>{t(`achievement.${a.id}.name`)}</h4><p>{t(`achievement.${a.id}.desc`)}</p><small class="num">{a.effects.map(effectText).join(', ')}</small></>;
  return got ? <div class="k-card m-award got">{body}<Stamp tone="green" tilt={-9} class="mark">{t('ui.menu.done')}</Stamp></div> : <div class="m-award">{body}</div>;
}
