import './hud.css';
import { t } from '@/shared/i18n';
import { Card } from '../kit/kit';
import { Icon } from '../icons';
import { screen, useSel } from '../store';
import { Crosshair, HintSlip, StampRing } from './aim';
import { Crew } from './crew';
import { Legend, Served, Toasts } from './feed';
import { Hands } from './hands';
import { player } from './keys';
import { EventCard, ObjectiveCard } from './tasks';
import { Counter, Money, PermitSlip } from './top';
export { notifySaved } from './feed';

/** Everything that belongs to playing rather than reading; gone while a menu is open. */
function Play() {
  const locked = useSel(() => player().locked);
  return <>
    {locked ? <div class="h-centre"><Crosshair /><StampRing /><HintSlip /></div>
      : <Card class="h-back" clip={1.4}><Icon id="mouseL" /><div><h3>{t('ui.hud.unlocked')}</h3><p>{t('ui.hud.unlockedText')}</p></div></Card>}
    <div class="h-bottom"><Hands /></div>
  </>;
}
export function Hud() {
  return <div class="h-hud">
    <Counter />
    <div class="h-left"><ObjectiveCard /><EventCard /></div>
    <div class="h-right"><Money /><PermitSlip /><Toasts /></div>
    <Crew />
    <div class="h-corner"><Served /><Legend /></div>
    {screen.value === 'none' && <Play />}
  </div>;
}
