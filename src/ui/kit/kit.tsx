/** The stationery cupboard: every screen is assembled from these parts. */
import type { ComponentChildren, CSSProperties } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { fmt, t } from '@/shared/i18n';
import type { ItemKind } from '@/shared/types';
import { ui } from '../store';
import { Icon } from '../icons';

export const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');

export function Card(p: { children?: ComponentChildren; class?: string; title?: ComponentChildren; ruled?: boolean; clip?: number; style?: CSSProperties }) {
  return <div class={cx('k-card', p.ruled && 'ruled', p.class)} style={p.style}>
    {p.clip !== undefined && <Clip left={p.clip} />}
    {p.title && <div class="k-head">{p.title}</div>}
    {p.children}
  </div>;
}
/** Brass paper clip hanging over the top edge; `left` in rem, negative counts from the right. */
export function Clip({ left }: { left: number }) {
  return <svg class="k-clip" style={left >= 0 ? { left: `${left}rem` } : { right: `${-left}rem` }} viewBox="0 0 12 28" fill="none" stroke-linecap="round" aria-hidden="true">
    <path d="M9.6 9v11.2a3.7 3.7 0 0 1-7.4 0V6.4a2.7 2.7 0 0 1 5.4 0v12.4a1.2 1.2 0 0 1-2.4 0V9" stroke="#8a6212" stroke-width="1.9" /><path d="M9.4 9v11a3.6 3.6 0 0 1-7.1 0V6.4a2.6 2.6 0 0 1 5.2 0v12.4" stroke="#f3cf77" stroke-width=".8" />
  </svg>;
}
/** Embossed label tape. */
export function Tape(p: { children?: ComponentChildren; color?: string; class?: string }) {
  return <span class={cx('k-tape', p.class)} style={p.color ? { '--tape': p.color } as CSSProperties : undefined}>{p.children}</span>;
}
export function Stamp(p: { children?: ComponentChildren; tone?: 'red' | 'blue' | 'green'; tilt?: number; slam?: boolean; size?: number; class?: string }) {
  return <span class={cx('k-stamp', p.tone, p.slam && 'slam', p.class)} style={{ '--tilt': `${p.tilt ?? -7}deg`, fontSize: p.size ? `${p.size}rem` : undefined } as CSSProperties}>{p.children}</span>;
}
export interface BtnProps { children?: ComponentChildren; onClick?: () => void; tone?: 'blue' | 'brass' | 'red'; size?: 'sm' | 'lg'; wide?: boolean; off?: boolean; label?: string; class?: string; autofocus?: boolean; silent?: boolean }
/** `off` keeps the button focusable so its reason stays readable; it then plays `deny`. */
export function Btn(p: BtnProps) {
  return <button type="button" class={cx('k-btn', p.tone, p.size, p.wide && 'wide', p.class)} aria-disabled={p.off ? 'true' : undefined} aria-label={p.label} data-autofocus={p.autofocus || undefined}
    onPointerEnter={() => ui.play('uiHover')} onClick={() => { if (p.off) { ui.play('deny'); return; } if (!p.silent) ui.play('uiClick'); p.onClick?.(); }}>{p.children}</button>;
}
export function Key({ children }: { children?: ComponentChildren }) { return <kbd class="k-key">{children}</kbd>; }
export function Bar(p: { value: number; color?: string; class?: string; label?: string }) {
  const v = Math.min(1, Math.max(0, p.value || 0));
  return <div class={cx('k-bar', p.class)} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-label={p.label}><i style={{ transform: `scaleX(${v})`, '--c': p.color } as CSSProperties} /></div>;
}
export function Price({ value, class: c }: { value: number; class?: string }) { return <span class={cx('k-price', c)}><Icon id="coin" />{fmt(value)}</span>; }
export function Slider(p: { value: number; min: number; max: number; step: number; onInput: (v: number) => void; label: string }) {
  return <input class="k-range" type="range" min={p.min} max={p.max} step={p.step} value={p.value} aria-label={p.label}
    style={{ '--p': `${((p.value - p.min) / (p.max - p.min)) * 100}%` } as CSSProperties} onInput={(e) => p.onInput(Number(e.currentTarget.value))} />;
}
export function Segmented<T extends string>(p: { value: T; options: readonly { id: T; label: string }[]; onPick: (v: T) => void; label: string; autofocus?: boolean }) {
  const step = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return;
    e.preventDefault(); const i = (p.options.findIndex((o) => o.id === p.value) + d + p.options.length) % p.options.length;
    ui.play('uiClick'); p.onPick(p.options[i]!.id); ((e.currentTarget as HTMLElement).children[i] as HTMLElement).focus();
  };
  return <div class="k-seg" role="radiogroup" aria-label={p.label} onKeyDown={step}>{p.options.map((o) =>
    <button type="button" role="radio" aria-checked={o.id === p.value} tabIndex={o.id === p.value ? 0 : -1} data-autofocus={(p.autofocus && o.id === p.value) || undefined} onClick={() => { ui.play('uiClick'); p.onPick(o.id); }}>{o.label}</button>)}</div>;
}
export function Check(p: { on: boolean; onToggle: (v: boolean) => void; label: string }) {
  return <button type="button" class="k-check" role="switch" aria-checked={p.on} aria-label={p.label} onClick={() => { ui.play('uiClick'); p.onToggle(!p.on); }}>{p.on && <Icon id="tick" />}</button>;
}
export function Field(p: { label: string; children?: ComponentChildren }) { return <label class="k-field"><span>{p.label}</span>{p.children}</label>; }
/** paper / form / stamped as the player sees them on the belts. */
export function ItemGlyph({ kind, class: c }: { kind: ItemKind; class?: string }) { return <Icon id={`item-${kind}`} class={c} title={t(`ui.item.${kind}`)} />; }

/** Keeps focus inside a menu, focuses [data-autofocus] or the first control, restores on close. */
export function useTrap() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!; const prev = document.activeElement as HTMLElement | null;
    const all = () => [...el.querySelectorAll<HTMLElement>('button,input,textarea,select,[tabindex="0"]')].filter((n) => n.offsetParent && n.tabIndex >= 0);
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? all()[0])?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const n = all(); if (!n.length) return;
      const a = document.activeElement as HTMLElement; const i = n.indexOf(a);
      if (e.shiftKey ? i <= 0 : i === n.length - 1 || i < 0) { e.preventDefault(); n[e.shiftKey ? n.length - 1 : 0]!.focus(); }
    };
    el.addEventListener('keydown', key);
    return () => { el.removeEventListener('keydown', key); prev?.focus?.({ preventScroll: true }); };
  }, []);
  return ref;
}
/** Dimmed desk with one centred thing on it. Clicking the desk closes. */
export function Scrim(p: { children?: ComponentChildren; onClose?: () => void; label: string; class?: string }) {
  const ref = useTrap();
  return <div ref={ref} class={cx('k-scrim', p.class)} role="dialog" aria-modal="true" aria-label={p.label} onPointerDown={(e) => { if (e.target === e.currentTarget) p.onClose?.(); }}>{p.children}</div>;
}
/** In-game replacement for window.confirm. */
export function Confirm(p: { title: string; text: string; yes: string; no: string; danger?: boolean; onYes: () => void; onNo: () => void }) {
  return <Scrim label={p.title} onClose={p.onNo}><Card class="k-dialog" clip={2} title={p.title}>
    <p style={{ padding: '1rem .3rem 1.4rem', fontSize: '1.05rem' }}>{p.text}</p>
    <div style={{ display: 'flex', gap: '.8rem', justifyContent: 'flex-end' }}><Btn autofocus onClick={p.onNo}>{p.no}</Btn><Btn tone={p.danger ? 'red' : 'blue'} onClick={p.onYes}>{p.yes}</Btn></div>
  </Card></Scrim>;
}
