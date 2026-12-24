import { t } from '@/shared/i18n';
import { Btn, Card, Key, Scrim, Stamp } from '../kit/kit';
import { go } from '../store';
import { useEscape } from './parts';

/** Signatures nobody can read, as is proper. */
const SCRIBBLES = [
  'M4 26c8-20 14-22 12-6s8-10 14-10-4 16 4 14 8-14 14-12-2 14 6 12 10-10 16-10 20 4 34-4', 'M6 14c10-10 20-6 12 6S8 34 24 18s16-12 14 0 14-10 18-4 6 10 14 4 12-8 40-2',
  'M4 28 18 6l8 20M10 18h14c10-2 12-8 18-6s-4 14 4 12 12-12 18-10 2 12 12 8 14-8 34-8', 'M8 8c-6 22 10 24 14 8s8-8 8 0 8 6 12-2 10-6 10 2 12 4 18-4 14 8 38-2',
  'M4 20c6-16 18-16 14-2s14 8 18-4 10 0 8 8 16 2 20-6 6 12 16 6 18-2 28-8',
];
const back = () => go('title');
export function CreditsScreen() {
  useEscape(back);
  return <Scrim label={t('ui.scr.cred.title')} onClose={back}><Card class="s-credits" clip={2.4}>
    <header><h2>{t('ui.scr.cred.title')}</h2><p>{t('ui.scr.cred.sub')}</p></header>
    <table><thead><tr><th>{t('ui.scr.cred.dept')}</th><th>{t('ui.scr.cred.did')}</th><th>{t('ui.scr.cred.sign')}</th></tr></thead>
      <tbody>{[1, 2, 3, 4, 5, 6].map((i) => <tr key={i}><td>{t(`ui.scr.cred.d${i}`)}</td><td>{t(`ui.scr.cred.w${i}`)}</td>
        <td class="sig">{SCRIBBLES[i - 1] ? <svg viewBox="0 0 112 36" aria-hidden="true"><path d={SCRIBBLES[i - 1]} /></svg> : <i>{t('ui.scr.cred.open')}</i>}</td></tr>)}</tbody></table>
    <footer><p>{t('ui.scr.cred.tech')}</p><Btn tone="blue" autofocus silent onClick={back}>{t('ui.back')} <Key>Esc</Key></Btn></footer>
    <Stamp class="circ" size={1.7} tilt={-9} slam>{t('ui.scr.cred.stamp')}</Stamp>
  </Card></Scrim>;
}
