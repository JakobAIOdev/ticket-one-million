import { t } from '@/shared/i18n';
import { Icon } from '../icons';
import { Btn, Card, Key, Scrim, Stamp } from '../kit/kit';
import { go, goBack, ui, useSel } from '../store';
import { openCertificate } from './finale';
import { ShortKeys } from './keys';
import { duration, inRoom } from './logic';
import { useFlash, useNet } from './parts';

export function PauseScreen() {
  const net = useNet(), online = inRoom(net.status), guest = net.guest;
  const time = useSel((s) => Math.floor(s.time / 60) * 60), chapter = useSel((s) => s.chapter), done = useSel((s) => s.finale === 'done');
  const name = useSel((s) => s.players.get(ui.sim.me)?.name ?? '');
  const [saved, flash] = useFlash<number>(2600);
  const save = () => { ui.host.save(); ui.play('stampOk'); flash(Date.now()); };
  const toTitle = () => { if (!guest) ui.host.save(); go('title'); };
  return <Scrim label={t('ui.scr.pause.title')} onClose={goBack}>
    <Card class="s-pause" clip={-3}>
      <header><h2>{t('ui.scr.pause.title')}</h2><span>{t('ui.scr.pause.form')}</span></header>
      <div class="cols">
        <div class="left">
          <dl class="s-form">
            <div><dt>{t('ui.scr.pause.applicant')}</dt><dd data-clip>{online && name ? name : t('ui.scr.pause.holder')}</dd></div>
            <div><dt>{t('ui.scr.pause.worked')}</dt><dd class="num">{duration(time)}</dd></div>
            <div><dt>{t('ui.scr.ch.no', { n: chapter })}</dt><dd>{t(`chapter.${chapter}.name`)}</dd></div>
            <div><dt>{t('ui.scr.pause.reason')}</dt><dd>{t('ui.scr.pause.reasonValue')}</dd></div>
          </dl>
          <Stamp class="granted" tone="green" slam size={1.5} tilt={-8}>{t('ui.scr.pause.granted')}</Stamp>
          <div class="acts">
            <Btn tone="blue" size="lg" wide autofocus silent onClick={goBack}>{t('ui.scr.pause.resume')} <Key>Esc</Key></Btn>
            {done && <Btn tone="brass" wide onClick={openCertificate}><Icon id="cap" />{t('ui.scr.pause.certificate')}</Btn>}
            <div class="save"><Btn wide off={guest} silent onClick={save}><Icon id="disk" />{t(guest ? 'ui.scr.pause.saveOff' : 'ui.scr.pause.save')}</Btn>
              {saved && <Stamp key={saved} class="filed" tone="blue" slam size={1.15} tilt={7}>{t('ui.scr.pause.saved')}</Stamp>}</div>
            <div class="two"><Btn onClick={() => go('coop')}><Icon id="people" />{t('ui.scr.title.coop')}</Btn><Btn onClick={() => go('settings')}><Icon id="gear" />{t('ui.scr.title.settings')}</Btn></div>
            <Btn wide onClick={toTitle}>{t('ui.scr.pause.toTitle')}</Btn>
          </div>
        </div>
        <div class="right"><h3>{t('ui.scr.pause.keys')}</h3><ShortKeys /></div>
      </div>
      {online && <p class="note"><Icon id="info" />{t('ui.scr.pause.coopNote')}</p>}
    </Card>
  </Scrim>;
}
