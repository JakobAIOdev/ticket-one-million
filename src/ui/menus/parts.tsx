/** Small parts shared by the four binder pages. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { fmt, t } from '@/shared/i18n';
import type { MachineId } from '@/shared/types';
import { Icon } from '../icons';
import { Price } from '../kit/kit';
import { ui, useSel } from '../store';

export function Head(p: { title: string; sub?: ComponentChildren; children?: ComponentChildren }) {
  return <header class="k-pagehead m-head"><div><h2>{p.title}</h2>{p.sub && <p>{p.sub}</p>}</div><div class="end">{p.children}<Wallet /></div></header>;
}
export function Wallet() {
  const money = useSel((s) => Math.floor(s.money));
  return <span class="m-wallet" title={t('ui.menu.wallet')} aria-label={t('ui.menu.wallet')}><Price value={money} /></span>;
}
/** 0.42 -> "0.42", 12.34 -> "12.3", large numbers short. */
export function num(n: number): string {
  if (n >= 100 || Number.isInteger(n)) return fmt(n);
  return n.toLocaleString('en-US', { maximumFractionDigits: n < 1 ? 2 : 1 });
}
export function span(sec: number): string {
  const T = (k: string, p?: Record<string, number>) => t(`ui.menu.time.${k}`, p);
  if (!Number.isFinite(sec) || sec > 3.2e9) return T('long');
  if (sec < 90) return T('s', { n: Math.max(1, Math.ceil(sec)) });
  const m = Math.ceil(sec / 60); if (m < 60) return T('m', { n: m });
  if (sec < 48 * 3600) return T('hm', { h: Math.floor(m / 60), m: m % 60 });
  const d = Math.round(sec / 86400); return d < 700 ? T('d', { n: d }) : T('y', { n: Math.round(d / 365) });
}
/** Hint in the content texts: one or more plain sentences; the first one is the effect. */
export const text = (key: string): string => { const s = t(key); return s === key ? '' : s; };
export const firstSentence = (s: string): string => /^.*?[.](?=\s|$)/.exec(s)?.[0] ?? s;

// ---- thumbnails: rendered from the real 3D model, so one per frame and only for visible cards ----
const thumbs = new Map<MachineId, string>();
interface Want { id: MachineId; done: (url: string) => void }
const wanted: Want[] = [];
let running = false;
function pump(): void {
  const w = wanted.shift(); if (!w) { running = false; return; }
  running = true;
  let url = thumbs.get(w.id) ?? '';
  if (!url) { url = ui.host.icon(w.id); if (url) thumbs.set(w.id, url); }
  w.done(url); requestAnimationFrame(pump);
}
export function Thumb({ id, dark }: { id: MachineId; dark?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null); const [url, setUrl] = useState(thumbs.get(id) ?? '');
  useEffect(() => {
    const have = thumbs.get(id); if (have) { setUrl(have); return; }
    setUrl('');
    let alive = true, timer = 0, tries = 0;
    const mine: Want = { id, done: (u) => { if (!alive) return; if (u) setUrl(u); else if (tries++ < 8) timer = window.setTimeout(ask, 600); } };
    const ask = () => {
      wanted.push(mine);
      if (!running) { running = true; requestAnimationFrame(pump); }
    };
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); ask(); } }, { rootMargin: '120px' });
    io.observe(ref.current!);
    return () => { alive = false; clearTimeout(timer); io.disconnect(); const i = wanted.indexOf(mine); if (i >= 0) wanted.splice(i, 1); };
  }, [id]);
  return <span ref={ref} class={dark ? 'm-thumb dark' : 'm-thumb'}>{url ? <img src={url} alt="" draggable={false} /> : <Icon id="box" />}</span>;
}
