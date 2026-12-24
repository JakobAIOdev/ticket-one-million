import { useEffect, useState } from 'preact/hooks';
import { t } from '@/shared/i18n';
import { Tape, cx } from '../kit/kit';
import { go, screen, ui, useEvent, useFrame } from '../store';
import { Subtitles, act, skipped, stage } from './finale';
import { CHAPTER_NEWS, CardQueue, Director } from './logic';

const queue = new CardQueue();

/** Always mounted: chapter cards, and the listener that opens the finale when a dialogue is due. */
export function ChapterCard() {
  const [view, setView] = useState<{ n: number; out: boolean } | null>(null);
  const [director] = useState(() => new Director()); const [acc] = useState({ t: 0 });
  useEffect(() => () => queue.clear(), []);
  useEvent('chapter', (e) => queue.push(e.chapter));
  useEvent('loaded', () => {
    const s = ui.sim.state;
    queue.keepOnly(s.chapter); director.reset();
    if (s.time < 1 && s.chapter === 1) queue.push(1); // new game, new shift
  });
  useFrame((dt) => {
    const free = screen.value === 'none', phase = queue.step(dt, free);
    const n = phase ? queue.current : null;
    if (n === null) { if (view) setView(null); } else if (!view || view.n !== n || view.out !== (phase === 'out')) setView({ n, out: phase === 'out' });
    acc.t += dt; if (acc.t < 0.1) return; acc.t = 0;
    const s = ui.sim.state, m = s.objective?.marker, p = ui.host.player.position;
    const due = director.sample(s.finale, s.objective?.id ?? null, !m || Math.hypot(m.x - p.x, m.z - p.z) < 9);
    if (skipped.value && free) { skipped.value = false; director.close(); act.value = 'ending'; go('finale'); return; }
    if (due === 'ending' && stage.scene !== 'over') return; // the clerk is still waving
    if (due && free && ui.host.player.mode === 'walk') { director.taken(); act.value = due; go('finale'); }
  });
  return <><Subtitles />{view && <Card n={view.n} out={view.out} key={view.n} />}</>;
}
function Card({ n, out }: { n: number; out: boolean }) {
  useEffect(() => { ui.play('chapter'); }, []);
  const news = CHAPTER_NEWS[n] ?? [];
  return <div class={cx('s-chapter', out && 'out')} role="status">
    <div class="tab">{t('ui.scr.ch.no', { n })}</div>
    <div class="cover">
      <div class="no" aria-hidden="true">{n}</div>
      <div class="sheet"><h2>{t(`chapter.${n}.name`)}</h2><p>{t(`chapter.${n}.intro`)}</p>
        {news.length ? <><Tape>{t('ui.scr.ch.new')}</Tape><ul>{news.map((id) => <li key={id}><img src={ui.host.icon(id)} alt="" />{t(`machine.${id}.name`)}</li>)}</ul></> : <p class="none">{t('ui.scr.ch.none')}</p>}</div>
    </div>
  </div>;
}
