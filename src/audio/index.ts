import type { AudioApi, Settings, Sim } from '@/shared/types';
import { createEngine, type Engine } from './engine';
import type { Listener } from './space';

const DEFAULTS: Settings = { lang: 'en', quality: 'medium', master: 0.8, music: 0.5, sfx: 0.8, sensitivity: 1, fov: 75, invertY: false, reducedMotion: false };
/**
 * Sound of the game. Silent until unlock() is called from a user gesture; without WebAudio it stays a quiet no-op.
 * A hidden tab suspends the context, so nothing piles up and nothing bursts out on return.
 */
export function createAudio(sim: Sim): AudioApi {
  let ctx: AudioContext | null = null, engine: Engine | null = null, dead = false, settings: Settings = DEFAULTS, timer = 0; const ear: Listener = { x: 0, y: 1.7, z: 30, yaw: 0 };
  const hidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const guard = (f: () => void): void => { try { f(); } catch (err) { console.warn('audio off:', err); dead = true; engine = null; clearInterval(timer); void ctx?.close().catch(() => {}); ctx = null; } };
  const resume = (): void => { if (!ctx || !engine || hidden() || ctx.state === 'running' || ctx.state === 'closed') return; void ctx.resume().then(() => { const g = engine?.mixer.fade.gain; if (!g || !ctx) return; g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(1, ctx.currentTime, 0.12); }).catch(() => {}); };
  const visibility = (): void => {
    if (!ctx || !engine) return; if (!hidden()) { resume(); return; }
    const g = engine.mixer.fade.gain; g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => { if (hidden()) void ctx?.suspend().catch(() => {}); }, 120);
  };
  const start = (): void => {
    const Ctx = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!Ctx) { dead = true; return; }
    ctx = new Ctx({ latencyHint: 'interactive' }); engine = createEngine(ctx, sim, settings, (Date.now() ^ (Math.random() * 1e9)) >>> 0);
    engine.mixer.fade.gain.value = 0; engine.mixer.fade.gain.setTargetAtTime(1, ctx.currentTime + 0.05, 0.4); Object.assign(engine.listener, ear);
    // Phones interrupt the context for calls; the next touch or key brings it back.
    for (const k of ['pointerdown', 'keydown', 'touchend']) addEventListener(k, resume, { passive: true }); document.addEventListener('visibilitychange', visibility);
    timer = window.setInterval(() => { if (engine && ctx?.state === 'running') guard(() => engine!.pump()); }, 80);
  };
  return {
    unlock() { if (dead) return; if (!ctx) guard(start); resume(); },
    setSettings(s) { settings = { ...s }; if (engine) guard(() => engine!.setSettings(settings)); },
    update(_dt, l) { ear.x = l.x; ear.y = l.y; ear.z = l.z; ear.yaw = l.yaw; if (engine && ctx?.state === 'running') guard(() => engine!.update(ear)); },
    play(id, at) { if (engine && ctx?.state === 'running') guard(() => { engine!.play(id, at); }); },
  };
}
