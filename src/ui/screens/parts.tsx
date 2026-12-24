/** Pieces shared by the full screens. */
import type { ComponentChildren } from 'preact';
import { createPortal } from 'preact/compat';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '@/shared/i18n';
import type { NetError, NetStatus } from '@/shared/types';
import { Icon } from '../icons';
import { Btn, Confirm, Key, Scrim, cx } from '../kit/kit';
import { goBack, ui } from '../store';
import type { NetPlus } from './logic';

/** Queue ticket with punched edges. */
export function Ticket(p: { children?: ComponentChildren; class?: string }) {
  return <div class={cx('s-ticket', p.class)}><div class="s-ticket-paper">{p.children}</div></div>;
}
/** Bar pattern of a ticket number; decoration only. */
export function Barcode({ seed, class: c }: { seed: number; class?: string }) {
  const bars: string[] = []; let x = 0, r = seed;
  while (x < 196) { r = (r * 48271) % 2147483647; const w = 1 + (r % 3), gap = 1 + ((r >> 5) % 3); bars.push(`M${x} 0h${w}v24h-${w}z`); x += w + gap; }
  return <svg class={cx('s-barcode', c)} viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true"><path d={bars.join('')} fill="currentColor" /></svg>;
}

/** Esc belongs to the topmost dialog, not to the screen below it. */
export function useEscape(fn: () => void): void {
  const ref = useRef(fn); ref.current = fn;
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); ref.current(); };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, []);
}
/** For dialogs inside a folder: over everything instead of inside the clipped page. */
export function Portal({ children }: { children?: ComponentChildren }) { return createPortal(<>{children}</>, document.querySelector('.wn')!); }
export function Ask(p: Parameters<typeof Confirm>[0]) { useEscape(p.onNo); return <Confirm {...p} />; }

/** Binder-like folder with its own dividers. */
export function Folder<T extends string>(p: { label: string; class?: string; tabs: readonly { id: T; label: string; icon: string; color: string }[]; tab: T; onTab: (id: T) => void; children?: ComponentChildren }) {
  return <Scrim label={p.label} onClose={goBack}>
    <div class={cx('k-binder', 's-folder', p.class)}>
      <div class="k-tabs" role="tablist">
        {p.tabs.map((x) => <button type="button" role="tab" aria-selected={x.id === p.tab} class="k-tab" data-autofocus={x.id === p.tab || undefined} style={{ '--tc': x.color } as never} key={x.id}
          onPointerEnter={() => ui.play('uiHover')} onClick={() => { if (x.id !== p.tab) { ui.play('uiClick'); p.onTab(x.id); } }}><Icon id={x.icon} />{x.label}</button>)}
      </div>
      <Btn class="k-x" size="sm" label={t('ui.back')} silent onClick={goBack}><Icon id="cross" /><Key>Esc</Key></Btn>
      <div class="back" />
      <div class="page" role="tabpanel">{p.children}</div>
    </div>
  </Scrim>;
}

export interface NetView { status: NetStatus; error: NetError | null; room: string | null; /** The loaded run belongs to somebody else. */ guest: boolean }
export function useNet(): NetView {
  const read = (): NetView => { const n = ui.host.net as NetPlus; return { status: n.status, error: n.error, room: n.room, guest: n.world ? n.world === 'guest' : n.status === 'joined' || n.status === 'reconnecting' }; };
  const [v, set] = useState(read);
  useEffect(() => { set(read()); return ui.host.net.onChange(() => set(read())); }, []);
  return v;
}

export async function copyText(s: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(s); return true; } catch { /* plain http or no permission: old way */ }
  const el = document.createElement('textarea'); el.value = s; el.style.cssText = 'position:fixed;opacity:0'; document.body.append(el); el.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { el.remove(); }
}
/** A label that shows for a moment, e.g. "Copied". */
export function useFlash<T>(ms = 2200): [T | null, (v: T) => void] {
  const [v, set] = useState<T | null>(null); const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [v, (x) => { set(() => x); clearTimeout(timer.current); timer.current = window.setTimeout(() => set(null), ms); }];
}
