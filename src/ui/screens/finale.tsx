import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { fmt, fmtFull, t } from '@/shared/i18n';
import { Icon } from '../icons';
import { Btn, Card, Key, Scrim, Stamp } from '../kit/kit';
import { cinema, go, screen, settings, ui, useEvent, useFrame, useSel } from '../store';
import { Booth } from './clerk';
import { SCRIPT, duration, type Act, type Step } from './logic';
import { StageClock } from '@/audio/stage';
import { SHIFT_MONEY, SHIFT_SPEED, SHIFT_START_MONEY } from '@/sim';
import { useEscape } from './parts';

/** Which part of the finale the screen plays; set before go('finale'). */
export const act = signal<Act>('need27B');
export function openCertificate(): void { act.value = 'certificate'; go('finale'); }

export function FinaleScreen() {
  const steps = SCRIPT[act.value]; const [i, setI] = useState(0);
  const step = steps[Math.min(i, steps.length - 1)]!;
  // The new shift, or a run loaded by the host: this ending is over for everybody.
  useEvent('loaded', () => { if (ui.sim.state.finale === 'none') go('none'); });
  // A colleague was faster: the talk about a finished step makes way for the next one.
  useEvent('finale', (e) => { if ((act.value === 'need27B' || act.value === 'stamp27B') && e.phase !== act.value) go('none'); });
  const next = () => { if (i + 1 < steps.length) setI(i + 1); else go('none'); };
  /** Skipping goes to the next thing that is more than talk. */
  const skip = () => { const k = steps.findIndex((s, n) => n > i && s.kind !== 'say'); if (k < 0) go('none'); else setI(k); };
  switch (step.kind) {
    case 'certificate': return <Certificate />;
    case 'dark': return <Dark onNext={next} />;
    default: return <Talk steps={steps} i={i} step={step} onNext={next} onSkip={skip} />;
  }
}

const SPEED = 46; // characters per second
function Talk({ steps, i, step, onNext, onSkip }: { steps: readonly Step[]; i: number; step: Step; onNext: () => void; onSkip: () => void }) {
  const text = t(step.kind === 'say' ? step.key : '');
  const a = useRef<HTMLSpanElement>(null), b = useRef<HTMLSpanElement>(null), box = useRef<HTMLDivElement>(null); const run = useRef({ n: 0, text: '' });
  const show = (n: number) => { run.current.n = n; const k = Math.floor(n); if (a.current && b.current) { a.current.textContent = text.slice(0, k); b.current.textContent = text.slice(k); } box.current?.classList.toggle('talk', n < text.length && step.kind === 'say'); };
  useEffect(() => { run.current.text = text; show(settings.value.reducedMotion ? text.length : 0); if (step.kind === 'say' && step.pose === 'stamp') { const h = setTimeout(() => ui.play('stampPerfect'), 420); return () => clearTimeout(h); } return undefined; }, [i]);
  useFrame((dt) => { const r = run.current; if (r.n < text.length) show(Math.min(text.length, r.n + dt * (/[.,?!]/.test(text[Math.floor(r.n) - 1] ?? '') ? SPEED / 5 : SPEED))); });
  /** First press completes the line, the second one goes on. */
  const press = () => { if (run.current.n < text.length) { show(text.length); return; } ui.play('uiClick'); onNext(); };
  useEscape(onSkip);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.repeat || (e.code !== 'KeyE' && e.code !== 'ArrowRight')) return; e.preventDefault(); pressRef.current(); };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  useFocusMain(0);
  const pressRef = useRef(press); pressRef.current = press;
  const talk = steps.filter((s) => s.kind === 'say'), last = i === steps.length - 1;
  const speaker = step.kind === 'say';
  return <div class="s-finale" ref={box} role="dialog" aria-modal="true" aria-label={t('ui.scr.fin.label')} onClick={press}>
    <div class="s-talk">
      <div class="frame">{step.kind === 'say' && <Booth pose={step.pose} />}</div>
      <Card class="words" clip={-2.4}>
        <div class={speaker ? 'who' : 'who none'}>{speaker ? t('ui.scr.fin.clerk') : ''}{speaker && <span class="num">{t('ui.scr.fin.page', { a: Math.min(i + 1, talk.length), b: talk.length })}</span>}</div>
        <p class={speaker ? 'line' : 'line note'} aria-label={text}><span ref={a} aria-hidden="true" /><span ref={b} class="rest" aria-hidden="true" /></p>
        <div class="acts end" onClick={(e) => e.stopPropagation()}>
          {!last && <Btn size="sm" onClick={onSkip}>{t('ui.scr.fin.skip')} <Key>Esc</Key></Btn>}
          <Btn tone="blue" autofocus silent onClick={press}>{last ? t(`ui.scr.fin.go.${act.value}`) : t('ui.scr.fin.next')} <Key>E</Key></Btn>
        </div>
      </Card>
    </div>
  </div>;
}

/** Shared with ChapterCard, which waits for the stage to be empty before it brings the certificate. */
export const stage = new StageClock();
/** While the world stages the ending: its lines along the bottom edge, nothing in front of the picture. */
/** Set when the player skips the farewell; ChapterCard then opens the last part at once. */
export const skipped = signal(false);
export function Subtitles() {
  const [view, setView] = useState<{ key: string | null; on: boolean; skip: boolean }>({ key: null, on: false, skip: false }); const shown = useRef(0);
  useEvent('loaded', () => { stage.reset(); });
  useEffect(() => () => { cinema.value = false; stage.reset(); }, []);
  useFrame((dt) => {
    const scene = stage.step(Math.min(dt, 0.25), ui.sim.state.finale), on = scene === 'hand' || scene === 'farewell';
    cinema.value = on; shown.current = on ? shown.current + dt : 0;
    const key = stage.line(), skip = on && shown.current > 4;
    if (key !== view.key || on !== view.on || skip !== view.skip) setView({ key, on, skip });
  });
  useEffect(() => {
    if (!view.skip) return undefined;
    const key = (e: KeyboardEvent) => { if (e.repeat || e.code !== 'Enter' || screen.value !== 'none') return; e.preventDefault(); ui.play('uiClick'); stage.finish(); skipped.value = true; };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [view.skip]);
  if (screen.value !== 'none' || !view.on) return null;
  const note = view.key?.startsWith('ui.');
  return <div class="s-subs">
    <div aria-live="polite">{view.key && <p key={view.key} class={note ? 'k-card note' : 'k-card'}>{!note && <b>{t('ui.scr.fin.clerk')}</b>}{t(view.key)}</p>}</div>
    {view.skip && <span class="k-card skip">{t('ui.scr.fin.skipAll')} <Key>Enter</Key></span>}
  </div>;
}

/** These two have no focus trap; Enter should still go on. */
const useFocusMain = (when: unknown) => useEffect(() => { document.querySelector<HTMLElement>('.s-finale [data-autofocus]')?.focus({ preventScroll: true }); }, [when]);
function Dark({ onNext }: { onNext: () => void }) {
  const [ready, setReady] = useState(false); const line = useRef<HTMLParagraphElement>(null); const s = useRef({ t: 0, n: 0 });
  const text = t('finale.ending.6');
  useFrame((dt) => {
    const c = s.current; c.t += dt;
    const n = settings.value.reducedMotion ? text.length : Math.min(text.length, Math.max(0, Math.floor((c.t - 1.9) / 0.09)));
    if (n !== c.n) { c.n = n; if (line.current) line.current.textContent = text.slice(0, n); }
    if (c.t > 4 && !ready) setReady(true);
  });
  const done = () => { if (s.current.t > 0.6) onNext(); };
  useFocusMain(ready);
  useEscape(done);
  return <div class="s-finale dark on-dark" role="dialog" aria-modal="true" aria-label={text} onClick={done}>
    <p ref={line} class="next-please" aria-hidden="true" />
    <div class={ready ? 'go ready' : 'go'} onClick={(e) => e.stopPropagation()}><Btn autofocus onClick={done}>{t('ui.scr.fin.next')}</Btn></div>
  </div>;
}

function Certificate() {
  const s = useSel((g) => ({ ...g.stats })), time = useSel((g) => Math.floor(g.time)), shift = useSel((g) => g.shift), done = useSel((g) => g.finale === 'done'), team = useSel((g) => g.players.size - 1);
  const [ask, setAsk] = useState(false); const [guest, setGuest] = useState(ui.host.net.status === 'joined');
  useEffect(() => ui.host.net.onChange(() => setGuest(ui.host.net.status === 'joined')), []);
  useEffect(() => { const h = setTimeout(() => ui.play('stampPerfect'), 500); return () => clearTimeout(h); }, []);
  const keep = () => go('none');
  useEscape(() => { if (!ask) keep(); });
  const rank = (n: number) => t(`rank.${Math.min(9, n)}`);
  const rows: [string, string][] = [
    ['time', duration(time)], ['served', fmtFull(Math.floor(s.served))], ['stamped', fmtFull(Math.floor(s.stamped))], ['perfect', fmtFull(Math.floor(s.perfect))],
    ['thrown', fmtFull(Math.floor(s.thrown))], ['shoved', fmtFull(Math.floor(s.shoved))], ['built', fmtFull(Math.floor(s.built))], ['earned', fmt(s.earned)],
  ];
  return <div class="s-finale dark still-dark"><Scrim label={t('ui.scr.cert.title')} class="bare">
    <Card class="s-cert">
      <div class="border">
        <Icon id="crown" class="crest" />
        <h2>{t('ui.scr.cert.title')}</h2><p class="sub">{t('ui.scr.cert.sub')}</p>
        <p class="text">{team > 0 ? t('ui.scr.cert.team', { n: team }) : t('ui.scr.cert.text')}</p>
        <dl>{rows.map(([k, v]) => <div key={k}><dt>{t(`ui.scr.cert.${k}`)}</dt><i /><dd class="num">{v}</dd></div>)}</dl>
        <div class="foot"><div class="sig"><svg viewBox="0 0 150 40" aria-hidden="true"><path d="M6 28c14-26 24-26 18-4s14-14 22-14-6 20 8 16 12-20 20-14-2 16 8 12 12-14 20-10 0 12 40-4" /></svg><span>{t('ui.scr.cert.sign')}</span></div>
          <div class="rank"><span>{t('ui.scr.cert.rank')}</span><b>{rank(shift)}</b></div></div>
        <Stamp slam size={2.2} tilt={-11} class="served">{t('ui.scr.cert.stamp')}</Stamp>
      </div>
      <p class="postcard">{t('finale.done.0')}</p>
      <div class="acts end"><Btn off={!done || guest} onClick={() => setAsk(true)}><Icon id="ticket" />{t(!done ? 'ui.scr.cert.shiftWait' : guest ? 'ui.scr.cert.shiftHost' : 'ui.scr.cert.shift')}</Btn><Btn tone="blue" size="lg" autofocus onClick={keep}>{t('ui.scr.cert.keep')}</Btn></div>
    </Card></Scrim>
    {ask && <ShiftForm next={shift + 1} rank={rank(shift + 1)} onNo={() => setAsk(false)} />}
  </div>;
}
function ShiftForm({ next, rank, onNo }: { next: number; rank: string; onNo: () => void }) {
  useEscape(onNo);
  // Only the `loaded` event of the new shift closes the screen: in co-op it arrives a few ticks later.
  const start = () => { ui.act({ type: 'newShift' }, 'stampPerfect'); };
  return <Scrim label={t('ui.scr.shift.title', { n: next + 1 })} onClose={onNo}><Card class="k-dialog s-shift" clip={2} title={t('ui.scr.shift.title', { n: next + 1 })}>
    <p>{t('ui.scr.shift.text')}</p>
    <div class="cols">
      <section><h3><Icon id="tick" />{t('ui.scr.shift.keeps')}</h3><ul><li>{t('ui.scr.shift.keep1')}</li><li>{t('ui.scr.shift.keep2', { rank })}</li><li>{t('ui.scr.shift.keep3', { speed: Math.round(SHIFT_SPEED * 100 * next) })}</li><li>{t('ui.scr.shift.keep4', { money: Math.round(SHIFT_MONEY * 100 * next) })}</li><li>{t('ui.scr.shift.keep5', { n: SHIFT_START_MONEY * next })}</li></ul></section>
      <section><h3><Icon id="recycle" />{t('ui.scr.shift.resets')}</h3><ul>{[1, 2, 3, 4].map((i) => <li key={i}>{t(`ui.scr.shift.reset${i}`)}</li>)}</ul></section>
    </div>
    <div class="acts end"><Btn autofocus onClick={onNo}>{t('ui.scr.shift.no')}</Btn><Btn tone="brass" silent onClick={start}>{t('ui.scr.shift.yes')}</Btn></div>
  </Card></Scrim>;
}
