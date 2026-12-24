import type { Settings } from '@/shared/types';

const SAVE = 'ticket.save', BACKUP = 'ticket.save.broken', SETTINGS = 'ticket.settings';
export const DEFAULT_SETTINGS: Settings = {
  lang: 'en', quality: 'medium', master: 0.8, music: 0.5, sfx: 0.8,
  sensitivity: 1, fov: 75, invertY: false, reducedMotion: false,
};
const get = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string): boolean => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

export const readSave = (): string | null => get(SAVE);
export const writeSave = (s: string): boolean => set(SAVE, s);
/** A save that cannot be read is set aside instead of being overwritten by the next autosave. */
export const keepBroken = (s: string): void => { set(BACKUP, s); };

export function readSettings(): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches };
  try { return cleanSettings(out, JSON.parse(get(SETTINGS) ?? '{}') as Partial<Settings>); } catch { return out; }
}
export const writeSettings = (s: Settings): void => { set(SETTINGS, JSON.stringify(s)); };

/** Takes over only known keys with sane values. */
export function cleanSettings(base: Settings, patch: Partial<Settings>): Settings {
  const num = (v: unknown, lo: number, hi: number, old: number): number => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : old;
  const bool = (v: unknown, old: boolean): boolean => typeof v === 'boolean' ? v : old;
  return {
    lang: 'en',
    quality: patch.quality === 'low' || patch.quality === 'medium' || patch.quality === 'high' ? patch.quality : base.quality,
    master: num(patch.master, 0, 1, base.master), music: num(patch.music, 0, 1, base.music), sfx: num(patch.sfx, 0, 1, base.sfx),
    sensitivity: num(patch.sensitivity, 0.05, 5, base.sensitivity), fov: num(patch.fov, 50, 110, base.fov),
    invertY: bool(patch.invertY, base.invertY), reducedMotion: bool(patch.reducedMotion, base.reducedMotion),
  };
}
