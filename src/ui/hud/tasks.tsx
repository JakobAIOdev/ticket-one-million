/** Top left: the one current objective, and below it whatever is happening right now. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { fmt, t } from '@/shared/i18n';
import type { EventId } from '@/shared/types';
import { Bar, Card, cx, Stamp } from '../kit/kit';
import { Icon } from '../icons';
import { ui, useEvent, useSel } from '../store';
import { KEYS } from './keys';
import { Compass, Do, tx } from './parts';

/** Keys that lead to the goal, shown on the card until it is done. */
type Way = readonly [keys: string | readonly string[], text: string];
const BY_BUILDING: readonly Way[] = [[KEYS.build, 'ui.hud.key.build']], BY_RESEARCH: readonly Way[] = [[KEYS.research, 'ui.hud.key.research']];
const WAYS: Record<string, readonly Way[]> = {
  pullPaper: [[['W', 'A', 'S', 'D'], 'ui.hud.do.walk'], ['mouse', 'ui.hud.do.look'], [KEYS.use, 'ui.hud.do.use']],
  throwForms: [[KEYS.primary, 'ui.hud.do.throw']], levelMachine: [[KEYS.levelUp, 'ui.hud.do.upgrade']],
  firstUpgrade: BY_RESEARCH, autoBin: BY_RESEARCH, callPeople: [...BY_BUILDING, ...BY_RESEARCH], tubeOrCannon: [...BY_BUILDING, [KEYS.link, 'ui.hud.do.link']],
};
for (const id of ['hamster', 'paperTree', 'printer', 'stampBot', 'firstBelt', 'realCounter', 'secondLine', 'internOffice', 'paperMill', 'windmill', 'goodMood', 'stampHammer', 'laminate', 'doubleCounter',
  'peopleFlow', 'rotaryPress', 'furnace', 'driveIn', 'bindForms', 'peopleCannon', 'pulpPlant', 'stampCarousel', 'goldSeal', 'megaCounter']) WAYS[id] = BY_BUILDING;

const DONE_MS = 1700, RESULT_MS = 3600;

export function ObjectiveCard() {
  const o = useSel((s) => (s.objective ? { id: s.objective.id, cur: Math.min(s.objective.current, s.objective.target), target: s.objective.target, spot: !!s.objective.marker } : null));
  const [done, setDone] = useState<{ id: string; target: number } | null>(null);
  const last = useRef(o);
  useEvent('loaded', () => { last.current = null; setDone(null); });
  useLayoutEffect(() => { const p = last.current; last.current = o; if (p && p.id !== o?.id) setDone({ id: p.id, target: p.target }); }, [o?.id]);
  useEffect(() => { if (!done) return; const h = setTimeout(() => setDone(null), DONE_MS); return () => clearTimeout(h); }, [done]);
  const v = done ? { ...done, cur: done.target, spot: false } : o;
  if (!v) return null;
  const hint = tx([`objective.${v.id}.hint`, `objective.${v.id}.desc`]);
  return <Card key={v.id} class={cx('h-task', done && 'done')} clip={1.1}>
    <div class="head"><h3>{tx([`objective.${v.id}.name`, `objective.${v.id}`], { target: v.target.toLocaleString('en-US') }) || v.id}</h3></div>
    <div class="body">
      <div class="txt">{hint && <p>{hint}</p>}
        {!done && WAYS[v.id] && <div class="ways">{WAYS[v.id]!.map(([k, text]) => <Do k={k}>{t(text)}</Do>)}</div>}
        {v.target > 1 && <div class="prog"><Bar value={v.cur / v.target} /><span class="num">{t('ui.hud.of', { a: fmt(v.cur), b: fmt(v.target) })}</span></div>}</div>
      {v.spot && <Compass at={() => ui.sim.state.objective?.marker} />}
      {done && <Stamp class="mark" tone="green" slam size={1.5} tilt={-9}>{t('ui.hud.done')}</Stamp>}
    </div>
  </Card>;
}

export function EventCard() {
  const e = useSel((s) => (s.event && !s.event.done ? { id: s.event.id, sec: Math.ceil(s.event.remaining), p: Math.round((s.event.remaining / s.event.duration) * 200) / 200 } : null));
  const [res, setRes] = useState<{ id: EventId; ok: boolean } | null>(null);
  useEvent('eventEnd', (x) => setRes({ id: x.id, ok: x.success }));
  useEvent('eventStart', () => setRes(null));
  useEvent('loaded', () => setRes(null));
  useEffect(() => { if (!res) return; const h = setTimeout(() => setRes(null), RESULT_MS); return () => clearTimeout(h); }, [res]);
  const id = res?.id ?? e?.id; if (!id) return null;
  return <Card key={id} class={cx('h-task', 'event', res && 'done')}>
    <div class="head"><Icon id={id} /><h3>{t(`event.${id}.name`)}</h3>{res && <Stamp class="mark" tone={res.ok ? 'green' : 'red'} slam size={1.1} tilt={-5}>{t(res.ok ? 'ui.hud.eventWon' : 'ui.hud.eventLost')}</Stamp>}{!res && e && <span class={cx('sec num', e.sec <= 10 && 'hurry')}><Icon id="clock" />{t('ui.hud.seconds', { n: e.sec })}</span>}</div>
    <div class="body">
      <div class="txt"><p>{res ? t(`event.${id}.${res.ok ? 'win' : 'lose'}`) : t(`event.${id}.desc`)}</p>
        {!res && e && <><strong><Icon id="arrow" />{t(`event.${id}.action`)}</strong><Bar value={e.p} color={e.sec <= 10 ? 'var(--red)' : 'var(--brass)'} /></>}</div>
      {!res && <Compass at={() => ui.sim.state.event} />}
    </div>
  </Card>;
}
