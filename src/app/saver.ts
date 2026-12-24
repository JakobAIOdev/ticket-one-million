/**
 * Decides when the one solo slot is written. Rules:
 *   - A tab that only shows the title never writes: it holds an old copy of the game and has nothing to add.
 *   - A guest world is never written. The own game is flushed once at the moment of joining and then left alone.
 *   - Several tabs share the slot. Whoever hosts always writes. Any other tab that finds a newer game from another
 *     tab in the slot takes that game over instead of overwriting it.
 */
import type { Net } from '@/net';

export interface SaverDeps {
  net: Pick<Net, 'world' | 'status' | 'adoptions' | 'ownSave' | 'onChange' | 'sim'>;
  read(): string | null;
  write(save: string): boolean;
  /** Called after every successful write. */
  saved?(): void;
}
export interface Saver {
  /** From the first step out of the title screen on this tab may write by itself. */
  play(): void;
  /** Regular save. `force`: the player explicitly replaced the game (import, wipe, keeping a guest world). */
  save(force?: boolean): void;
  /** The tab came back to the front. */
  shown(): void;
  /** Never write again. */
  stop(): void;
}

/** `known` is what the slot held when this tab loaded its game. */
export function createSaver(d: SaverDeps, known: string | null): Saver {
  const { net } = d;
  let playing = false, stopped = false, world = net.world, adoptions = net.adoptions;
  const hosting = (): boolean => net.world === 'own' && (net.status === 'hosting' || net.status === 'reconnecting');

  function write(): void {
    const s = net.ownSave();
    if (d.write(s)) { known = s; d.saved?.(); }
  }
  /** Another tab wrote since we last looked: load its game. */
  function takeOver(): boolean {
    const slot = d.read();
    if (slot === null || slot === known || !net.sim.load(slot)) return false;
    known = slot;
    return true;
  }
  function save(force = false): void {
    if (stopped || net.world === 'guest') return;
    if (force || hosting()) return write();
    if (playing && !takeOver()) write();
  }

  net.onChange(() => {
    if (net.adoptions !== adoptions) { adoptions = net.adoptions; world = net.world; save(true); return; }
    if (net.world === world) return;
    world = net.world;
    if (stopped) return;
    if (world === 'own') { takeOver(); return; } // back home, where another tab may have played on
    const slot = d.read();
    if (playing && (slot === null || slot === known)) write(); // ownSave() is the game that was just set aside
  });
  return { play() { playing = true; }, save, shown() { if (!stopped && net.world === 'own' && !hosting()) takeOver(); }, stop() { stopped = true; } };
}
