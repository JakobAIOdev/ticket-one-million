/** Centre: crosshair, stamp ring, and the slip that says what the thing in front of you is and wants. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { fmt, t } from '@/shared/i18n';
import type { Command, FailReason, GameState, ItemKind, MachineId, MachineStatus, StampGrade } from '@/shared/types';
import { MACHINES } from '@/content/machines';
import { Card, cx, ItemGlyph, Price, Stamp, Tape } from '../kit/kit';
import { Icon } from '../icons';
import { settings, ui, useEvent, useFrame, useSel } from '../store';
import { KEYS, player, type Action } from './keys';
import { Do, tx } from './parts';

const LINKS: ReadonlySet<MachineId> = new Set<MachineId>(['tunnel', 'tubeMail', 'formCannon']);
const TOP_LEVEL = 5;
const can = (c: Parameters<typeof ui.sim.validate>[0]): boolean => ui.sim.validate(c, ui.sim.me).ok;

// ---------- Crosshair ----------
export function Crosshair() {
  const kind = useSel(() => { const p = player(); return p.mode === 'walk' ? p.target?.kind ?? 'none' : p.mode; });
  return <svg class={`h-cross ${kind}`} viewBox="-20 -20 40 40" aria-hidden="true">
    {(['o', 'i'] as const).map((c) => <g class={c}>
      <circle class="dot" r="2" />
      {kind === 'machine' && <path d="M-11-6v-5h5M11-6v-5H6M-11 6v5h5M11 6v5H6" />}
      {kind === 'queue' && <path d="M0-12v5M0 12V7M-12 0h5M12 0H7" />}
      {(kind === 'event' || kind === 'finale') && <path d="M0-12 12 0 0 12-12 0z" />}
      {(kind === 'player' || kind === 'link') && <circle r="10" />}
      {kind === 'build' && <path d="M-9 0h18M0-9V9" />}
      {kind === 'demolish' && <path d="m-8-8 16 16M8-8-8 8" />}
    </g>)}
  </svg>;
}

// ---------- Stamp ring ----------
const OUTER = 90, INNER = 34;
const radius = (at: number): number => OUTER - (OUTER - INNER) * Math.min(1, Math.max(0, at));
export function StampRing() {
  const svg = useRef<SVGSVGElement>(null), zone = useRef<SVGCircleElement>(null), edge = useRef<SVGCircleElement>(null), ink = useRef<SVGCircleElement>(null), ring = useRef<SVGCircleElement>(null);
  const width = useRef(-1), was = useRef(false), clicked = useRef(false);
  const [word, setWord] = useState<{ grade: StampGrade; n: number } | null>(null);
  const say = (grade: StampGrade) => setWord((w) => ({ grade, n: (w?.n ?? 0) + 1 }));
  useEvent('stamped', (e) => { if (e.player === ui.sim.me) { clicked.current = false; say(e.grade); } });
  useEffect(() => { if (!word) return; const h = setTimeout(() => setWord(null), 800); return () => clearTimeout(h); }, [word]);
  // A swing that misses never reaches the sim, so the early click is noticed here.
  useEffect(() => {
    const f = (e: MouseEvent) => { const r = ui.host.player.stampRing; if (e.button === 0 && r && r.t < 1 - r.window - 0.02) clicked.current = true; };
    addEventListener('mousedown', f, true); return () => removeEventListener('mousedown', f, true);
  }, []);
  useFrame(() => {
    const r = ui.host.player.stampRing, el = svg.current!;
    if (!!r !== was.current) { was.current = !!r; el.classList.toggle('on', !!r); if (!r && clicked.current) say('miss'); clicked.current = false; }
    if (!r) return;
    if (r.window !== width.current) {
      width.current = r.window; const a = radius(1), b = radius(1 - r.window);
      zone.current!.setAttribute('r', String((a + b) / 2)); zone.current!.setAttribute('stroke-width', String(b - a)); edge.current!.setAttribute('r', String((a + b) / 2)); edge.current!.setAttribute('stroke-width', String(b - a + 5));
    }
    const s = radius(r.t).toFixed(1); ring.current!.setAttribute('r', s); ink.current!.setAttribute('r', s);
    el.classList.toggle('hit', r.t >= 1 - r.window);
  });
  const help = useSel((s) => s.stats.perfect < 5);
  return <>
    <svg ref={svg} class="h-ring" viewBox="-100 -100 200 200" aria-hidden="true">
      <circle ref={edge} class="edge" /><circle ref={zone} class="zone" /><circle ref={ink} class="ink" /><circle ref={ring} class="run" />
    </svg>
    {help && <span class="h-ringhelp">{t('ui.hud.ringHelp')}</span>}
    {word && <div class="h-word" key={word.n}><Stamp slam size={word.grade === 'perfect' ? 2 : 1.5} tilt={-6} tone={word.grade === 'perfect' ? 'green' : word.grade === 'ok' ? 'blue' : 'red'}>{t(`ui.hud.grade.${word.grade}`)}</Stamp></div>}
  </>;
}

// ---------- Hint slip ----------
type S = Readonly<GameState>;
interface MachineHint {
  kind: 'machine'; key: string; def: MachineId; level: number; leveled: boolean; status: MachineStatus; quiet: boolean;
  inKind: ItemKind | null; inN: number; outKind: ItemKind | null; outN: number;
  act: Action; actKind: ItemKind | null; takeToo: boolean; full: boolean; up: number; rich: boolean; link: 'no' | 'open' | 'made';
}
/** Same order as the player module; only used until it reports its own `action`. */
function guess(uid: number, def: MachineId, status: MachineStatus, carrying: boolean): Action {
  if (status === 'jammed' && can({ type: 'fix', uid })) return 'fix';
  if (carrying && can({ type: 'put', uid, max: 1 })) return 'put';
  if (can({ type: 'take', uid, max: 1 })) return 'take';
  if (MACHINES[def].manual && can({ type: 'operate', uid, grade: 'ok' })) return 'operate';
  return def === 'slide' || def === 'peopleCannon' ? 'ride' : null;
}
const refused = (c: Command): FailReason | null => { const r = ui.sim.validate(c, ui.sim.me); return r.ok ? null : r.reason; };
/** The missing partner is the whole story then, no second warning needed. */
const alone = (m: { status: MachineStatus; link: number | null; def: MachineId }): boolean => LINKS.has(m.def) && m.link === null;
function machineHint(s: S, uid: number): MachineHint | null {
  const m = s.machines.get(uid); if (!m) return null;
  const d = MACHINES[m.def], carry = s.players.get(ui.sim.me)?.carry ?? [], a = player().action;
  const act = a === undefined ? guess(uid, m.def, m.status, carry.length > 0) : a;
  const out = d.produces ?? m.output[m.output.length - 1]?.kind ?? null;
  const up = m.level < TOP_LEVEL ? ui.sim.validate({ type: 'levelUp', uid }, ui.sim.me) : null;
  const cost = up && (up.ok || up.reason === 'money') ? ui.sim.levelCost(uid) : 0;
  const line = d.category === 'transport';
  return {
    kind: 'machine', key: `m${uid}`, def: m.def, level: m.level, leveled: cost > 0 || m.level > 1, status: m.status, quiet: alone(m) || m.status === 'ok' && (line || d.cycle === 0) || m.status === 'idle' && !d.manual && d.cycle === 0,
    inKind: d.consumes ?? m.input[0]?.kind ?? null, inN: m.input.length, outKind: out, outN: m.output.length,
    act, actKind: act === 'put' ? d.consumes ?? carry[carry.length - 1]?.kind ?? null : act === 'take' ? out : null,
    takeToo: act === 'put' && can({ type: 'take', uid, max: 1 }),
    full: !act && !line && m.output.length > 0 && refused({ type: 'take', uid, max: 1 }) === 'full',
    up: cost, rich: !!up?.ok, link: !LINKS.has(m.def) ? 'no' : m.link === null ? 'open' : 'made',
  };
}
type Hint = MachineHint
  | { kind: 'queue'; key: string; throwable: boolean; carrying: boolean }
  | { kind: 'event'; key: string; id: string; act: boolean }
  | { kind: 'finale'; key: string; label: string }
  | { kind: 'player'; key: string; name: string; carrying: boolean };
function readHint(s: S): Hint | null {
  const p = player(), g = p.target; if (!g || p.mode !== 'walk') return null;
  const carrying = (s.players.get(ui.sim.me)?.carry.length ?? 0) > 0;
  switch (g.kind) {
    case 'machine': return machineHint(s, g.uid);
    case 'queue': return { kind: 'queue', key: 'q', throwable: carrying && can({ type: 'throwHit', people: 1 }), carrying };
    case 'event': return s.event && !s.event.done ? { kind: 'event', key: 'e', id: s.event.id, act: can({ type: 'eventAction' }) } : null;
    case 'finale': return { kind: 'finale', key: 'f', label: s.finale === 'need27B' && s.objective?.id === 'finalePrint' ? 'finalePrint' : s.finale };
    case 'player': return { kind: 'player', key: `p${g.id}`, name: s.players.get(g.id)?.name ?? t('ui.hud.colleague'), carrying };
  }
}

const BAD: ReadonlySet<MachineStatus> = new Set<MachineStatus>(['noInput', 'outputBlocked', 'noPower', 'noPeople', 'jammed']);
const STATUS_ICON: Record<MachineStatus, string> = { ok: 'tick', idle: 'hand', noInput: 'warn', outputBlocked: 'tray', noPower: 'power', noPeople: 'flow', jammed: 'jam' };
function statusText(h: MachineHint): string {
  const d = MACHINES[h.def];
  if (h.status === 'noInput') return d.consumes ? t('ui.status.noInput', { item: t(`ui.item.${d.consumes}`) }) : t('ui.hud.noGoods');
  if (h.status === 'idle' && !d.manual) return t('ui.hud.nothing');
  return tx(h.status === 'noPeople' ? ['status.noPeople', 'ui.status.noPeople'] : [`ui.status.${h.status}`]); // the gauge and the objectives say "flow"
}
function useLabel(h: MachineHint): ComponentChildren {
  const d = MACHINES[h.def];
  if (h.act === 'operate') return t(h.def === 'gong' || h.def === 'confettiCannon' ? `ui.hud.do.${h.def}` : d.category === 'paper' || d.category === 'print' || d.category === 'stamp' ? `ui.hud.do.${d.category}` : 'ui.hud.do.operate');
  if (h.act === 'ride') return t(`ui.hud.do.${h.def}`);
  if (h.act === 'fix') return t('ui.hud.do.fix');
  return <>{t(h.act === 'put' ? 'ui.hud.do.put' : 'ui.hud.do.take')}{h.actKind && <ItemGlyph kind={h.actKind} />}</>;
}
function Slip(p: { name: ComponentChildren; right?: ComponentChildren; color?: string; children?: ComponentChildren }) {
  return <Card class="h-slip"><div class="name"><Tape color={p.color}>{p.name}</Tape>{p.right}</div>{p.children}</Card>;
}
function MachineSlip({ h }: { h: MachineHint }) {
  const stock = h.inN > 0 || h.outN > 0;
  return <Slip name={t(`machine.${h.def}.name`)} right={h.leveled && <span class="pips" role="img" aria-label={t('ui.level', { n: h.level })}>{Array.from({ length: TOP_LEVEL }, (_, i) => <i class={i < h.level ? 'on' : ''} />)}</span>}>
    {(!h.quiet || stock) && <div class="stat">
      {!h.quiet && <span class={cx('st', BAD.has(h.status) && 'bad')}><Icon id={STATUS_ICON[h.status]} />{statusText(h)}</span>}
      {stock && <span class="stock num">{h.inKind && h.inN > 0 && <><ItemGlyph kind={h.inKind} />{h.inN}</>}{h.outN > 0 && <><Icon id="arrow" class="to" />{h.outKind && <ItemGlyph kind={h.outKind} />}{h.outN}</>}</span>}
    </div>}
    {h.link === 'open' && <p class="note"><Icon id="warn" />{t(`ui.hud.link.${h.def}`)}</p>}
    {h.full && <p class="note"><Icon id="hand" />{t('ui.hud.fullHands')}</p>}
    <div class="acts">
      {h.full && <Do k={KEYS.drop}>{t('ui.hud.do.drop')}</Do>}
      {h.act && <Do k={KEYS.use}>{useLabel(h)}</Do>}
      {h.takeToo && <Do k={[KEYS.force, KEYS.use]}>{t('ui.hud.do.takeInstead')}</Do>}
      {h.link !== 'no' && h.def !== 'tunnel' && <Do k={KEYS.link} minor={h.link === 'made'}>{t(h.link === 'open' ? 'ui.hud.do.link' : 'ui.hud.do.relink')}</Do>}
      {h.up > 0 && <Do k={KEYS.levelUp} off={!h.rich}>{t('ui.hud.do.levelUp', { n: h.level + 1 })}<Price value={h.up} class={h.rich ? 'rich' : 'poor'} /></Do>}
      <Do k={KEYS.move} minor>{t('ui.hud.do.move')}</Do>
    </div>
  </Slip>;
}
export function HintSlip() {
  const h = useSel(readHint), ringing = useRinging();
  if (!h || ringing) return null;
  return <div class="h-hint" key={h.key}>{h.kind === 'machine' ? <MachineSlip h={h} />
    : h.kind === 'queue' ? <Slip name={t('ui.hud.queue')} color="var(--terra-d)">
      {h.carrying && !h.throwable && <p class="note">{t('ui.hud.queueNote')}</p>}
      <div class="acts">{h.throwable && <Do k={KEYS.primary}>{t('ui.hud.do.throw')}</Do>}<Do k={KEYS.shove}>{t('ui.hud.do.shove')}</Do></div></Slip>
    : h.kind === 'event' ? <Slip name={t(`event.${h.id}.name`)} color="var(--red)"><div class="acts"><Do k={KEYS.use} off={!h.act}>{t(`event.${h.id}.action`)}</Do></div></Slip>
    : h.kind === 'finale' ? <Slip name={t('ui.hud.official')} color="var(--brass-d)"><div class="acts"><Do k={KEYS.use}>{t(`ui.hud.do.${h.label}`)}</Do></div></Slip>
    : <Slip name={<span class="who" data-clip>{h.name}</span>} color="var(--green)">{h.carrying ? <div class="acts"><Do k={KEYS.use}>{t('ui.hud.do.give')}</Do></div> : <p class="note">{t('ui.hud.emptyHands')}</p>}</Slip>}</div>;
}
/** True while stamping, with a short tail so that the slip does not flash between two swings. */
function useRinging(): boolean {
  const until = useRef(0);
  return useSel(() => { const n = performance.now(); if (ui.host.player.stampRing) until.current = n + 350; return n < until.current && !settings.value.reducedMotion || !!ui.host.player.stampRing; });
}
