import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { t } from '@/shared/i18n';
import type { Quality, Settings, SfxId } from '@/shared/types';
import { Icon } from '../icons';
import { Btn, Card, Check, Field, Scrim, Segmented, Slider, Stamp } from '../kit/kit';
import { patchSettings, settings, ui } from '../store';
import { KeyList } from './keys';
import { duration, importError, type ImportError } from './logic';
import { Ask, Folder, Portal, copyText, useEscape, useFlash, useNet } from './parts';

const TABS = [
  { id: 'picture', icon: 'eye', color: '#b9cbdc' }, { id: 'sound', icon: 'sound', color: '#ecd08a' },
  { id: 'controls', icon: 'mouse', color: '#c9d6ac' }, { id: 'save', icon: 'disk', color: '#e3b9a0' },
] as const;
export type SettingsTab = (typeof TABS)[number]['id'];
/** Remembered while the page lives, so coming back lands in the same place. */
export const settingsTab = signal<SettingsTab>('picture');

function set(p: Partial<Settings>): void { patchSettings(p); ui.audio.setSettings(settings.value); }

export function SettingsScreen() {
  const tab = settingsTab.value;
  return <Folder class="s-set" label={t('ui.scr.set.title')} tab={tab} onTab={(id) => { settingsTab.value = id; }} tabs={TABS.map((x) => ({ ...x, label: t(`ui.scr.set.${x.id}`) }))}>
    <div class="k-scroll s-body" key={tab}>{tab === 'picture' ? <Picture /> : tab === 'sound' ? <Sound /> : tab === 'controls' ? <Controls /> : <SaveFile />}</div>
  </Folder>;
}
function Row(p: { id: string; children?: ComponentChildren; value?: string }) {
  return <div class="s-row"><div><b>{t(`ui.scr.set.${p.id}`)}</b><p>{t(`ui.scr.set.${p.id}Hint`)}</p></div><div class="ctl">{p.children}{p.value !== undefined && <output class="num">{p.value}</output>}</div></div>;
}
function Range(p: { id: string; k: 'fov' | 'master' | 'music' | 'sfx' | 'sensitivity'; min: number; max: number; step: number; show: (v: number) => string; sample?: SfxId }) {
  const v = settings.value[p.k];
  return <Row id={p.id} value={p.show(v)}><div class="grow" onChange={() => { if (p.sample) ui.play(p.sample); }}>
    <Slider label={t(`ui.scr.set.${p.id}`)} value={v} min={p.min} max={p.max} step={p.step} onInput={(x) => set({ [p.k]: x })} /></div></Row>;
}
const pct = (v: number) => `${Math.round(v * 100)}%`;
function Picture() {
  const s = settings.value;
  return <>
    <Row id="quality"><Segmented<Quality> label={t('ui.scr.set.quality')} value={s.quality} onPick={(quality) => set({ quality })} options={(['low', 'medium', 'high'] as const).map((id) => ({ id, label: t(`ui.scr.set.${id}`) }))} /></Row>
    <Range id="fov" k="fov" min={60} max={105} step={1} show={(v) => `${Math.round(v)}°`} />
    <Row id="motion" value={t(s.reducedMotion ? 'ui.scr.set.on' : 'ui.scr.set.off')}><Check label={t('ui.scr.set.motion')} on={s.reducedMotion} onToggle={(reducedMotion) => set({ reducedMotion })} /></Row>
  </>;
}
function Sound() {
  return <>
    <Range id="master" k="master" min={0} max={1} step={0.01} show={pct} sample="stampOk" />
    <Range id="music" k="music" min={0} max={1} step={0.01} show={pct} />
    <Range id="sfx" k="sfx" min={0} max={1} step={0.01} show={pct} sample="stampPerfect" />
  </>;
}
function Controls() {
  const s = settings.value;
  return <>
    <Range id="sensitivity" k="sensitivity" min={0.2} max={3} step={0.05} show={(v) => `${v.toFixed(2)}x`} />
    <Row id="invert" value={t(s.invertY ? 'ui.scr.set.on' : 'ui.scr.set.off')}><Check label={t('ui.scr.set.invert')} on={s.invertY} onToggle={(invertY) => set({ invertY })} /></Row>
    <KeyList />
  </>;
}

function SaveFile() {
  const { guest } = useNet();
  const [out, setOut] = useState(''); const [text, setText] = useState(''); const [err, setErr] = useState<ImportError | null>(null);
  const [ask, setAsk] = useState<'load' | 'wipe' | null>(null); const [flash, setFlash] = useFlash<'copied' | 'copyFail' | 'loaded' | 'wiped'>(3200);
  const file = useRef<HTMLInputElement>(null), area = useRef<HTMLTextAreaElement>(null);
  const make = (): string => { const s = ui.host.exportSave(); setOut(s); return s; };
  const copy = async () => {
    const ok = await copyText(make()); setFlash(ok ? 'copied' : 'copyFail');
    if (!ok) setTimeout(() => { area.current?.focus(); area.current?.select(); });
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([make()], { type: 'text/plain' })), a = document.createElement('a');
    a.href = url; a.download = 'ticket-1000000.save.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const read = async (f: File | undefined) => { if (!f) return; setErr(null); try { setText(await f.text()); } catch { setErr('file'); ui.play('deny'); } if (file.current) file.current.value = ''; };
  const load = () => {
    setAsk(null); let ok = false; try { ok = ui.host.importSave(text.trim()); } catch { /* treated as refused */ }
    if (ok) { setErr(null); setText(''); setFlash('loaded'); ui.play('stampOk'); } else { setErr(importError(text)); ui.play('deny'); }
  };
  const wipe = () => { setAsk(null); ui.host.wipe(); setOut(''); setFlash('wiped'); ui.play('demolish'); };
  return <div class="s-save">
    <section><h3>{t('ui.scr.set.export')}</h3><p>{t('ui.scr.set.exportHint')}</p>
      <textarea ref={area} class="k-input" readOnly spellcheck={false} rows={3} value={out} aria-label={t('ui.scr.set.exportLabel')} onFocus={(e) => { if (!out) make(); const el = e.currentTarget; setTimeout(() => el.select()); }} />
      <div class="acts"><Btn onClick={() => void copy()}><Icon id="copy" />{t('ui.scr.set.copy')}</Btn><Btn onClick={download}><Icon id="disk" />{t('ui.scr.set.download')}</Btn>
        {flash === 'copied' && <Stamp slam tone="blue" tilt={-4}>{t('ui.scr.set.copied')}</Stamp>}</div>
      {flash === 'copyFail' && <p class="s-err" role="alert"><Icon id="warn" />{t('ui.scr.set.copyFail')}</p>}
    </section>
    <section><h3>{t('ui.scr.set.import')}</h3><p>{t('ui.scr.set.importHint')}</p>
      <textarea class={err ? 'k-input bad' : 'k-input'} spellcheck={false} rows={3} value={text} disabled={guest} placeholder={t('ui.scr.set.importPlaceholder')} aria-label={t('ui.scr.set.importLabel')} aria-invalid={err ? 'true' : undefined} onInput={(e) => { setText(e.currentTarget.value); setErr(null); }} />
      <div class="acts"><Btn tone="blue" off={guest} onClick={() => { if (text.trim()) setAsk('load'); else { setErr('empty'); ui.play('deny'); } }}>{t('ui.scr.set.load')}</Btn><Btn off={guest} onClick={() => file.current?.click()}><Icon id="box" />{t('ui.scr.set.file')}</Btn>
        <input ref={file} type="file" accept=".txt,.save,.json,text/plain,application/json" hidden onChange={(e) => void read(e.currentTarget.files?.[0])} />
        {flash === 'loaded' && <Stamp slam tone="green" tilt={-4}>{t('ui.scr.set.loaded')}</Stamp>}</div>
      {err && <p class="s-err" role="alert"><Icon id="warn" />{t(`ui.scr.set.err.${err}`)}</p>}
    </section>
    <section class="wide"><div><h3>{t('ui.scr.set.wipe')}</h3><p>{t(guest ? 'ui.scr.set.guest' : 'ui.scr.set.wipeHint')}</p></div>
      {flash === 'wiped' && <Stamp slam tilt={-4}>{t('ui.scr.set.wiped')}</Stamp>}<Btn tone="red" off={guest} onClick={() => setAsk('wipe')}><Icon id="bin" class="on-dark" />{t('ui.scr.set.wipeBtn')}</Btn></section>
    {ask === 'load' && <Portal><Ask title={t('ui.scr.set.loadTitle')} text={t('ui.scr.set.loadText')} yes={t('ui.scr.set.loadYes')} no={t('ui.scr.set.loadNo')} danger onYes={load} onNo={() => setAsk(null)} /></Portal>}
    {ask === 'wipe' && <Portal><Wipe onYes={wipe} onNo={() => setAsk(null)} /></Portal>}
  </div>;
}
function Wipe({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  useEscape(onNo);
  const [v, setV] = useState(''); const word = t('ui.scr.set.wipeWord'), ok = v.trim().toUpperCase() === word;
  return <Scrim label={t('ui.scr.set.wipeTitle')} onClose={onNo}><Card class="k-dialog s-wipe" clip={2} title={t('ui.scr.set.wipeTitle')}>
    <p>{t('ui.scr.set.wipeText', { time: duration(ui.sim.state.time), word })}</p>
    <Field label={t('ui.scr.set.wipeLabel')}><input class="k-input" data-autofocus maxLength={12} autocomplete="off" value={v} placeholder={word} onInput={(e) => setV(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && ok) onYes(); }} /></Field>
    <div class="acts end"><Btn onClick={onNo}>{t('ui.scr.set.wipeNo')}</Btn><Btn tone="red" off={!ok} onClick={onYes}>{t('ui.scr.set.wipeYes')}</Btn></div>
  </Card></Scrim>;
}
