/** Small shared pieces of the HUD. */
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { fmt, t } from '@/shared/i18n';
import { cx, Key } from '../kit/kit';
import { Icon } from '../icons';
import { ui, useFrame } from '../store';

/** Text of the first key that exists; the last one is the fallback either way. */
export function tx(keys: string[], params?: Record<string, string | number>): string {
  for (const k of keys) { const s = t(k, params); if (s !== k) return s; }
  return '';
}
/** 0.4, 6.2, 48, 18.7K */
export const rate = (n: number): string => (n < 10 ? String(Math.round(n * 10) / 10) : fmt(n));

/** One key or mouse button. */
export function K({ k }: { k: string }) { return k.startsWith('mouse') ? <Icon id={k} class="h-mouse" /> : <Key>{k}</Key>; }
export function Do(p: { k: string | readonly string[]; children?: ComponentChildren; off?: boolean; minor?: boolean }) {
  return <span class={cx('h-do', p.off && 'off', p.minor && 'minor')}>{(typeof p.k === 'string' ? [p.k] : p.k).map((k) => <K k={k} />)}<span>{p.children}</span></span>;
}

export interface Spot { x: number; z: number }
const ARRIVED = 3;
/** Clockwise angle from the view direction to the spot. Yaw 0 looks north (-Z) and grows to the left. */
export function bearing(from: Spot, yaw: number, to: Spot): number {
  const dx = to.x - from.x, dz = to.z - from.z, s = Math.sin(yaw), c = Math.cos(yaw);
  return Math.atan2(dx * c - dz * s, -dx * s - dz * c);
}
/** Little desk compass: the needle points to the spot, the distance stands below. Written per frame. */
export function Compass({ at }: { at: () => Spot | null | undefined }) {
  const root = useRef<HTMLDivElement>(null), needle = useRef<SVGGElement>(null), text = useRef<HTMLSpanElement>(null), last = useRef(-2);
  useFrame(() => {
    const p = at(), el = root.current; if (!el || !p) return;
    const me = ui.host.player, d = Math.hypot(p.x - me.position.x, p.z - me.position.z), n = d < ARRIVED ? -1 : Math.round(d);
    if (n !== last.current) { last.current = n; el.classList.toggle('here', n < 0); text.current!.textContent = n < 0 ? t('ui.hud.here') : t('ui.hud.metres', { n }); }
    if (n >= 0) needle.current!.setAttribute('transform', `rotate(${((bearing(me.position, me.yaw, p) * 180) / Math.PI).toFixed(1)} 24 24)`);
  });
  return <div ref={root} class="h-compass">
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="21.500" fill="#fffdf5" stroke="#a87a1e" stroke-width="3.500" /><circle cx="24" cy="24" r="22.900" fill="none" stroke="#5b4212" stroke-width=".8" />
      <path d="M24 5.500v3.500M24 39v3.500M5.500 24H9M39 24h3.500" stroke="#5b5147" stroke-width="1.600" stroke-linecap="round" />
      <g ref={needle} class="needle"><path d="M24 8 30.500 26h-13z" fill="#b8322a" /><path d="M24 40 17.500 26h13z" fill="#d8ccb0" /><path d="M24 8 30.500 26 24 40 17.500 26z" fill="none" stroke="#2b2a33" stroke-width="1.500" stroke-linejoin="round" /><circle cx="24" cy="26" r="2.200" fill="#2b2a33" /></g>
      <g class="spot"><circle cx="24" cy="24" r="10" fill="#d8574a" stroke="#2b2a33" stroke-width="1.500" /><circle cx="24" cy="24" r="4" fill="#fffaf0" stroke="#2b2a33" stroke-width="1.500" /></g>
    </svg>
    <span ref={text} class="num" />
  </div>;
}
