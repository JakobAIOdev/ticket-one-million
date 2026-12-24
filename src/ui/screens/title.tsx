import { useEffect, useState } from 'preact/hooks';
import { fmtFull, t } from '@/shared/i18n';
import { Icon } from '../icons';
import { Btn, Stamp } from '../kit/kit';
import { go, ui, useSel } from '../store';
import { duration, hasRun, inRoom } from './logic';
import { Ask, Barcode, Ticket, useNet } from './parts';

/** The office crest: the tower, the queue around it and the light at the top. */
function Crest() {
  return <svg class="s-crest" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <circle cx="24" cy="24" r="22" /><path d="M11 38h26M14 38v-7h20v7M17 31v-7h14v7M20 24v-7h8v7" /><path d="M22.500 17v-4h3v4M24 9.500V8M19 11l-1.200-1M29 11l1.200-1" /><path d="M17 34.500l14-1.500M20 27.500l8-1" stroke-width="1.600" />
  </svg>;
}

export function TitleScreen() {
  const time = useSel((s) => Math.floor(s.time)), left = useSel((s) => Math.ceil(s.remaining)), chapter = useSel((s) => s.chapter), over = useSel((s) => s.finale === 'done');
  const net = useNet(), online = inRoom(net.status) || net.guest, run = hasRun(time) || online;
  const [ask, setAsk] = useState(false);
  useEffect(() => { document.querySelector<HTMLElement>('.s-go')?.focus({ preventScroll: true }); }, []); // Enter starts without reaching for the mouse
  useEffect(() => {
    const unlock = () => ui.audio.unlock();
    addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
    return () => { removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); };
  }, []);
  const begin = () => { ui.audio.unlock(); go('none'); };
  const fresh = () => { ui.host.wipe(); begin(); };
  const ahead = fmtFull(Math.min(999_999, left));
  return <div class="s-title">
    <div class="s-dispenser"><div class="plate"><Icon id="hand" />{t('ui.scr.title.plate')}</div><div class="slot" /></div>
    <div class="s-title-feed">
      <Ticket class="s-title-ticket">
        <div class="next" aria-hidden="true">{t('ui.scr.title.next')}</div>
        <div class="tear" />
        <div class="head"><Crest /><div><b>{t('ui.scr.title.office')}</b><span>{t('ui.scr.title.dept')}</span></div></div>
        <Stamp class="state" size={1.35} tilt={9} tone={left > 0 ? 'blue' : 'green'}>{t(left > 0 ? 'ui.scr.title.waiting' : 'ui.scr.cert.stamp')}</Stamp>
        <h1><span>{t('ui.scr.title.word')}</span> <em>{t('ui.scr.title.number')}</em></h1>
        <dl>
          <div><dt>{t('ui.scr.title.ahead')}</dt><i /><dd class="num">{ahead}</dd></div>
          <div><dt>{t('ui.scr.title.wait')}</dt><i /><dd>{t(left > 0 ? 'ui.scr.title.waitValue' : 'ui.scr.title.waitDone')}</dd></div>
        </dl>
        <div class="foot"><Barcode seed={1_000_000} /><p>{t('ui.scr.title.fine')}</p></div>
      </Ticket>
    </div>
    <nav class="s-title-menu">
      {run && <Btn tone="blue" size="lg" wide autofocus onClick={begin} class="s-go"><Icon id="play" /><span><b>{t('ui.scr.title.continue')}</b>
        <small class="num">{over ? t('ui.scr.title.continueDone') : t('ui.scr.title.continueSub', { n: chapter, name: t(`chapter.${chapter}.name`), left: fmtFull(left) })}</small></span></Btn>}
      {!run && <Btn tone="blue" size="lg" wide autofocus onClick={fresh} class="s-go"><Icon id="ticket" /><span><b>{t('ui.scr.title.start')}</b><small>{t('ui.scr.title.startSub')}</small></span></Btn>}
      <div class="row">
        {run && <Btn off={online} onClick={() => setAsk(true)}>{t(online ? 'ui.scr.title.newOff' : 'ui.scr.title.start')}</Btn>}
        <Btn onClick={() => go('coop')}><Icon id="people" />{t('ui.scr.title.coop')}</Btn>
        <Btn onClick={() => go('settings')}><Icon id="gear" />{t('ui.scr.title.settings')}</Btn>
        <Btn onClick={() => go('credits')}>{t('ui.scr.title.credits')}</Btn>
      </div>
    </nav>
    {ask && <Ask title={t('ui.scr.title.newTitle')} text={t('ui.scr.title.newText', { left: fmtFull(left), time: duration(time) })} yes={t('ui.scr.title.newYes')} no={t('ui.scr.title.newNo')} danger onYes={fresh} onNo={() => setAsk(false)} />}
  </div>;
}
