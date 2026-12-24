import './kit/tokens.css';
import './kit/kit.css';
import { render, type JSX } from 'preact';
import { onLang } from '@/shared/i18n';
import type { AudioApi, Sim, UiHost } from '@/shared/types';
import { Binder } from './binder';
import { Hud } from './hud';
import { registerUiText } from './i18n';
import { ChapterCard, CoopScreen, CreditsScreen, FinaleScreen, PauseScreen, SettingsScreen, TitleScreen } from './screens';
import { beat, cinema, go, goBack, isBinder, langRev, runFrames, screen, setUi, settings, type ScreenId } from './store';

const SCREENS: Partial<Record<ScreenId, () => JSX.Element>> = {
  title: TitleScreen, pause: PauseScreen, settings: SettingsScreen, coop: CoopScreen, finale: FinaleScreen, credits: CreditsScreen,
};
function App() {
  const id = screen.value; const S = SCREENS[id];
  return <div class={settings.value.reducedMotion ? 'wn still' : 'wn'} key={langRev.value}>
    {id !== 'title' && id !== 'finale' && id !== 'credits' && <div class={id === 'none' && !cinema.value ? 'k-hud' : 'k-hud away'}><Hud /></div>}
    <ChapterCard />
    {S ? <S /> : isBinder(id) ? <Binder id={id} /> : null}
  </div>;
}

const PAUSING: ReadonlySet<ScreenId> = new Set<ScreenId>(['title', 'pause', 'settings', 'coop', 'credits']);
const typing = (e: KeyboardEvent): boolean => {
  const n = e.target as HTMLElement; return n.tagName === 'TEXTAREA' || (n.tagName === 'INPUT' && (n as HTMLInputElement).type !== 'range');
};
const HOTKEYS: Record<string, ScreenId> = { KeyB: 'build', KeyT: 'research', KeyK: 'permits', KeyM: 'coop', KeyP: 'pause' };

export interface UiHandle { update(dt: number): void; dispose(): void; /** A form that means "not now" is open; alone, the office waits. */ readonly paused: boolean; /** For tests and the dev page. */ open(id: ScreenId): void }

export function mountUi(root: HTMLElement, sim: Sim, host: UiHost, audio: AudioApi): UiHandle {
  registerUiText();
  setUi({
    sim, host, audio, play: (id) => audio.play(id),
    act(cmd, ok = 'buy') { const r = sim.dispatch(cmd); if (!r.ok) audio.play('deny'); else if (ok) audio.play(ok); return r; },
  });
  settings.value = { ...host.settings };
  screen.value = 'title'; host.setMenuOpen(true);

  // Everything is authored in rem on a 1600x900 desk and grows with the window.
  const scale = () => { document.documentElement.style.fontSize = `${16 * Math.min(2.6, Math.max(0.84, Math.min(innerWidth / 1600, innerHeight / 900)))}px`; };
  scale();
  /** Esc first puts the tool away, then it means pause. */
  const leave = () => { if (host.player.mode === 'walk') go('pause'); else host.player.cancelMode(); };
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const s = screen.value;
    if (e.code === 'Escape') { e.preventDefault(); if (s === 'none') leave(); else goBack(); return; }
    if (typing(e) || s === 'title' || s === 'finale' || s === 'credits' || s === 'settings') return;
    if (e.code === 'Tab') { if (s === 'none') { e.preventDefault(); go('journal'); } return; } // inside menus Tab moves the focus
    const to = HOTKEYS[e.code]; if (!to) return;
    e.preventDefault(); if (s === to) goBack(); else go(to);
  };
  // Esc releases the pointer lock before any key event arrives, so losing the lock is what opens the pause form.
  const onLock = () => { if (!document.pointerLockElement && screen.value === 'none') leave(); };
  addEventListener('resize', scale); addEventListener('keydown', onKey); document.addEventListener('pointerlockchange', onLock);
  const offLang = onLang(() => { langRev.value++; });
  const offLoaded = sim.on('loaded', () => { beat.value++; });
  render(<App />, root);

  let acc = 0;
  return {
    update(dt) { acc += dt; if (acc >= 0.1) { acc %= 0.1; beat.value++; } runFrames(dt); },
    dispose() {
      removeEventListener('resize', scale); removeEventListener('keydown', onKey); document.removeEventListener('pointerlockchange', onLock);
      offLang(); offLoaded(); render(null, root); document.documentElement.style.fontSize = '';
    },
    get paused() { return PAUSING.has(screen.value); },
    open: go,
  };
}
