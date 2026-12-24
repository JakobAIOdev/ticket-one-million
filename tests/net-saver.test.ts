/** The solo slot: no path may lose the player's own game. Two "tabs" share one storage. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSaver, type Saver } from '@/app/saver';
import { createSim } from '@/sim';
import type { Relay } from '../server/relay';
import { memoryStorage, peer, stopAll, testRelay, until, type Peer } from './net-helpers';

let relay: Relay, url = '';
beforeAll(async () => { relay = await testRelay({ hostGraceMs: 300 }); url = `ws://127.0.0.1:${relay.port}`; });
afterAll(async () => { stopAll(); await relay.close(); });

class Slot { value: string | null = null; writes = 0; }
interface Tab { p: Peer; saver: Saver; money(): number }
/** Opens the page: loads the slot, creates net and saver in the order of the app. */
function tab(slot: Slot, storage = memoryStorage()): Tab {
  const sim = createSim(Math.floor(slot.writes) + 1), saved = slot.value;
  if (saved) expect(sim.load(saved)).toBe(true);
  const p = peer(sim, { storage, every: 1e9 });
  const saver = createSaver({ net: p.net, read: () => slot.value, write: (s) => { slot.value = s; slot.writes++; return true; } }, saved);
  return { p, saver, money: () => p.local.state.money };
}
const earn = (t: Tab, n: number): void => { (t.p.local.state as { money: number }).money = n; };
const moneyIn = (slot: Slot): number => (JSON.parse(slot.value!) as { money: number }).money;
/** Everything the browser may fire at any time. */
const storm = (t: Tab): void => { for (let i = 0; i < 3; i++) { t.saver.save(); t.saver.shown(); } };

describe('solo slot', () => {
  it('is never touched by a guest world and comes back complete', async () => {
    const theirs = new Slot(), mine = new Slot();
    const h = tab(theirs), g = tab(mine);
    h.saver.play(); g.saver.play();
    earn(h, 777); earn(g, 42); g.saver.save();
    await h.p.net.host(url, 'H', 1);
    earn(g, 43); // earned since the last autosave
    await g.p.net.join(url, h.p.net.room!, 'G', 2);
    expect(moneyIn(mine)).toBe(43); // flushed when it was set aside, so not even a crash loses it
    const writes = mine.writes;
    storm(g);
    g.p.line.cut(); storm(g); // interrupted
    await until('back', () => g.p.net.status === 'joined'); storm(g);
    h.saver.save(); expect(moneyIn(theirs)).toBe(777);
    h.p.net.leave();
    await until('host left', () => g.p.net.error === 'hostLeft'); storm(g);
    expect(g.money()).toBe(777); // still standing in their factory
    expect(mine.writes).toBe(writes);
    g.p.net.leave();
    expect(g.money()).toBe(43); storm(g);
    expect(moneyIn(mine)).toBe(43);
    h.p.stop(); g.p.stop();
  });

  it('survives host and guest in two tabs of one browser', async () => {
    const slot = new Slot(), storage = memoryStorage();
    const first = tab(slot, storage); first.saver.play(); earn(first, 100); first.saver.save();
    const second = tab(slot, storage); // opened later, holds a copy from now on
    storm(second); second.saver.save();
    await first.p.net.host(url, 'H', 1);
    earn(first, 5000); first.saver.save();
    await second.p.net.join(url, first.p.net.room!, 'G', 2); second.saver.play();
    storm(second);
    earn(first, 9000); first.saver.save();
    second.p.net.leave(); // would bring the copy with 100 back
    expect(second.money()).toBe(9000);
    storm(second);
    expect(moneyIn(slot)).toBe(9000);
    earn(first, 9500); storm(second); first.saver.save(); storm(second);
    expect(moneyIn(slot)).toBe(9500);
    first.p.stop(); second.p.stop();
  });

  it('takes a kept guest world only on request', async () => {
    const theirs = new Slot(), mine = new Slot(), h = tab(theirs), g = tab(mine);
    h.saver.play(); g.saver.play(); earn(h, 777); earn(g, 42);
    await h.p.net.host(url, 'H', 1);
    await g.p.net.join(url, h.p.net.room!, 'G', 2);
    h.p.stop();
    await until('host left', () => g.p.net.error === 'hostLeft');
    expect(moneyIn(mine)).toBe(42);
    expect(g.p.net.adoptWorld()).toBe(true);
    expect(moneyIn(mine)).toBe(777);
    storm(g); expect(g.money()).toBe(777);
    g.p.stop();
  });

  it('leaves a title screen out of it, forced saves always go through', () => {
    const slot = new Slot(), a = tab(slot);
    a.saver.save(); expect(slot.writes).toBe(0);
    a.saver.save(true); expect(slot.writes).toBe(1);
    a.saver.stop(); a.saver.save(true); expect(slot.writes).toBe(1);
    a.p.stop();
  });
});
