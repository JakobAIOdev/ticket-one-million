/**
 * Shared UI context. State is sampled, not pushed: `beat` advances about 10x per second and
 * selectors only re-render their component when the selected value really changed.
 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { AudioApi, Command, CommandResult, GameState, Settings, SfxId, Sim, SimEvents, UiHost } from '@/shared/types';

export type ScreenId =
  | 'none' | 'title' | 'pause' | 'settings' | 'coop' | 'finale' | 'credits'
  | 'build' | 'research' | 'permits' | 'journal';
/** The four pages of the binder; they share one shell with tab dividers. */
export const BINDER = ['build', 'research', 'permits', 'journal'] as const;
export type BinderId = (typeof BINDER)[number];
export const isBinder = (s: ScreenId): s is BinderId => (BINDER as readonly string[]).includes(s);

export interface Ui {
  sim: Sim; host: UiHost; audio: AudioApi;
  play(id: SfxId): void;
  /** Dispatch with buy/deny feedback. Never read sim.state right afterwards. */
  act(cmd: Command, okSound?: SfxId | null): CommandResult;
}
export let ui: Ui;
export function setUi(u: Ui): void { ui = u; }

export const beat = signal(0);
/** Bumped on language change; the app re-renders from the top. */
export const langRev = signal(0);
export const settings = signal<Settings>(null as unknown as Settings);
export const screen = signal<ScreenId>('title');
/** True while the staged ending plays in the world: the HUD leaves the picture. */
export const cinema = signal(false);
/** Where Esc leads from nested screens (settings and co-op open from title and pause). */
const back: ScreenId[] = [];

export function go(id: ScreenId): void {
  const from = screen.value;
  if (id === from) return;
  if ((id === 'settings' || id === 'coop' || id === 'credits') && from !== 'none' && !isBinder(from)) back.push(from); else back.length = 0;
  setScreen(id, id === 'none' ? 'uiClose' : 'uiOpen');
}
export function goBack(): void {
  const s = screen.value;
  if (s === 'title' || s === 'finale') return; // these leave through their own buttons
  setScreen(back.pop() ?? 'none', 'uiClose');
}
function setScreen(id: ScreenId, sfx: SfxId): void {
  screen.value = id; ui.play(sfx); ui.host.setMenuOpen(id !== 'none');
}
export function patchSettings(p: Partial<Settings>): void {
  ui.host.updateSettings(p); settings.value = { ...settings.value, ...p };
}

const same = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};
/** Signal of a value derived from the sim, compared shallowly. */
export function select<T>(fn: (s: Readonly<GameState>) => T): ReadonlySignal<T> {
  let prev: T | undefined;
  return computed(() => { void beat.value; const v = fn(ui.sim.state); if (prev !== undefined && same(prev, v)) return prev; prev = v; return v; });
}
/**
 * `const rich = useSel((s) => s.money >= cost, [cost])`. Return primitives or FRESH small arrays/objects of
 * primitives; the sim mutates in place, so returning s.machines or s.upgrades itself never triggers a render.
 */
export function useSel<T>(fn: (s: Readonly<GameState>) => T, deps: unknown[] = []): T { return useMemo(() => select(fn), deps).value; }

/** Per-frame work that writes to the DOM directly (rings, count-ups, compass). No setState in here. */
const frames = new Set<(dt: number) => void>();
export function useFrame(fn: (dt: number) => void): void {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => { const f = (dt: number) => ref.current(dt); frames.add(f); return () => { frames.delete(f); }; }, []);
}
export function runFrames(dt: number): void { frames.forEach((f) => f(dt)); }

export function useEvent<K extends keyof SimEvents>(type: K, fn: (e: SimEvents[K]) => void): void {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => ui.sim.on(type, (e) => ref.current(e)), [type]);
}
