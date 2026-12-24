import type { CSSProperties, JSX } from 'preact';
import { t } from '@/shared/i18n';
import { Icon } from './icons';
import { Btn, Key, Scrim } from './kit/kit';
import { BINDER, go, goBack, ui, type BinderId } from './store';
import { BuildPage, JournalPage, PermitsPage, ResearchPage } from './menus';

const META: Record<BinderId, { icon: string; key: string; color: string; page: () => JSX.Element }> = {
  build: { icon: 'hammer', key: 'B', color: '#e3b9a0', page: BuildPage },
  research: { icon: 'cabinet', key: 'T', color: '#c9d6ac', page: ResearchPage },
  permits: { icon: 'permit', key: 'K', color: '#b9cbdc', page: PermitsPage },
  journal: { icon: 'book', key: 'Tab', color: '#ecd08a', page: JournalPage },
};
export function Binder({ id }: { id: BinderId }) {
  const Page = META[id].page;
  return <Scrim label={t(`ui.tab.${id}`)} onClose={goBack}>
    <div class="k-binder">
      <div class="k-tabs" role="tablist">
        {BINDER.map((b) => <button type="button" role="tab" aria-selected={b === id} class="k-tab" style={{ '--tc': META[b].color } as CSSProperties}
          onPointerEnter={() => ui.play('uiHover')} onClick={() => go(b)}><Icon id={META[b].icon} />{t(`ui.tab.${b}`)} <Key>{META[b].key}</Key></button>)}
      </div>
      <Btn class="k-x" size="sm" label={t('ui.close')} onClick={goBack}><Icon id="cross" /><Key>Esc</Key></Btn>
      <div class="back" />
      <div class="page" role="tabpanel"><Page key={id} /></div>
    </div>
  </Scrim>;
}
