/** Co-op with the real simulation over the real relay: long games, identities, old worlds. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { idFromKey, loadKey, roomKey } from '@/net/identity';
import { LOCAL_PLAYER, SIM_DT, type Command, type Sim } from '@/shared/types';
import { createSim } from '@/sim';
import type { Relay } from '../server/relay';
import { memoryStorage, peer, stopAll, testRelay, until, type Peer, type PeerOptions } from './net-helpers';
import { Player, checkInvariants, goods, rng, sandbox, st } from './sim-kit';

let relay: Relay, url = '';
beforeAll(async () => { vi.spyOn(console, 'error').mockImplementation(() => {}); relay = await testRelay(); url = `ws://127.0.0.1:${relay.port}`; });
afterAll(async () => { stopAll(); await relay.close(); });

const online = (s: Sim): string[] => [...s.state.players.values()].filter((p) => p.online).map((p) => p.id).sort();
async function host(sim: Sim, o: PeerOptions = {}): Promise<Peer> { const p = peer(sim, { every: 1e9, ...o }); await p.net.host(url, 'Host', 1); return p; }
async function guest(room: string, o: PeerOptions = {}): Promise<Peer> { const p = peer(createSim(99), { every: 1e9, ...o }); await p.net.join(url, room, 'Guest', 2); return p; }
const ticks = (s: Sim): number => st(s).tick;

describe('identity', () => {
  it('shows a host only a key that is worthless in any other room', async () => {
    const storage = memoryStorage(), secret = loadKey(storage), sent: string[] = [];
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      const h = await host(createSim(i + 1)), room = h.net.room!;
      const g = peer(createSim(9), { storage, every: 1e9 });
      g.line.tamper = (f) => { sent.push(f); return f; };
      await g.net.join(url, room, 'Ada', 1);
      expect(g.net.sim.me).toBe(idFromKey(roomKey(secret, room)));
      ids.push(g.net.sim.me);
      g.stop(); h.stop();
    }
    expect(ids[0]).not.toBe(ids[1]);
    expect(sent.some((f) => f.includes('"t":"hi"'))).toBe(true);
    expect(sent.filter((f) => f.includes(secret))).toEqual([]);
  });

  it('gives the seat and the goods back after a reload of the page', async () => {
    const h = await host(sandbox(3).sim), storage = memoryStorage();
    const a = await guest(h.net.room!, { storage }), id = a.net.sim.me;
    const uid = [...h.local.state.machines.values()][0]?.uid;
    expect(uid).toBeUndefined();
    h.net.sim.dispatch({ type: 'build', def: 'wasteBin', x: 0, y: 8, dir: 0 });
    await until('bin', () => a.local.state.machines.size === 1);
    const bin = [...a.local.state.machines.keys()][0]!;
    await until('paper in hand', () => {
      a.net.sim.dispatch({ type: 'operate', uid: bin, grade: 'ok' }); a.net.sim.dispatch({ type: 'take', uid: bin, max: 1 });
      return a.local.state.players.get(id)!.carry.length > 0;
    });
    a.stop();
    await until('gone', () => !online(h.local).includes(id));
    const b = await guest(h.net.room!, { storage });
    expect(b.net.sim.me).toBe(id);
    expect(b.local.state.players.get(id)!.carry.length).toBeGreaterThan(0);
    h.stop(); b.stop();
  });
});

describe('seats', () => {
  it('are taken from connections that never introduce themselves', async () => {
    const h = await host(createSim(1), { speed: 20 }), silent: WebSocket[] = [];
    let closed = 0;
    for (let i = 0; i < 7; i++) {
      const w = new WebSocket(url);
      w.onopen = () => w.send(JSON.stringify({ t: 'join', r: 1, v: `1.${h.local.state.version}`, room: h.net.room }));
      w.onclose = () => { closed++; };
      silent.push(w);
    }
    await until('all seven shown out', () => closed === 7);
    const g = await guest(h.net.room!);
    expect(g.net.status).toBe('joined');
    h.stop(); g.stop();
  });
});

describe('old guests in a world', () => {
  /** A hosted game whose autosave was written while a guest held the golden 27B. */
  function hostedSave(): string {
    const { sim, s } = sandbox(5);
    sim.apply({ type: 'join', name: 'Bob', color: 1 }, 'p-bobbobbo');
    s.chapter = 6; s.remaining = 1; s.finale = 'stamp27B';
    const [form] = goods(s, 1, 'form', 27); form!.golden = true; s.form27 = form!.id;
    s.players.get('p-bobbobbo')!.carry.push(form!);
    return sim.save();
  }
  it('go offline when a hosted save is continued alone, and 27B can be printed again', () => {
    const save = hostedSave();
    const early = createSim(1);
    expect(early.load(save)).toBe(true);
    const a = peer(early, { frames: false }); // like the app: loaded before the net exists
    const b = peer(createSim(2), { frames: false });
    expect(b.net.sim.load(save)).toBe(true); // import, or coming back from another tab
    for (const p of [a, b]) {
      expect(online(p.local)).toEqual([LOCAL_PLAYER]);
      expect(p.local.state.finale).toBe('need27B');
      expect(st(p.local).form27).toBeNull();
      p.stop();
    }
  });

  it('are removed when a room opens, with clean books', async () => {
    const { sim, s } = sandbox(4);
    for (let i = 0; i < 60; i++) {
      const id = `p-old${1000 + i}`;
      sim.apply({ type: 'join', name: `Old ${i}`, color: 1 }, id);
      if (i % 7 === 0) s.players.get(id)!.carry.push(...goods(s, 2));
      sim.apply({ type: 'leave' }, id);
    }
    const h = await host(sim), g = await guest(h.net.room!);
    expect(h.local.state.players.size).toBe(2);
    checkInvariants(st(h.local));
    h.stop(); g.stop();
  });

  it('cannot be used to lock a room: 80 identities later new guests still get in', async () => {
    const h = await host(createSim(1), { speed: 4 }), witness = await guest(h.net.room!, { speed: 4 });
    for (let i = 0; i < 80; i += 5) {
      const wave = await Promise.all([1, 2, 3, 4, 5].map(() => guest(h.net.room!, { speed: 4 })));
      for (const p of wave) p.stop();
      await until('wave gone', () => online(h.local).length === 2);
    }
    const last = await guest(h.net.room!, { speed: 4 });
    expect(last.net.status).toBe('joined');
    await until('witness agrees', () => online(witness.local).join() === online(h.local).join());
    h.stop(); witness.stop(); last.stop();
  }, 30_000);
});

/** Plays with everybody at once, then lets the world come to rest and compares complete saves. */
async function party(seed: number, players: number, ms: number): Promise<{ ticks: number; sent: number }> {
  const r = rng(seed), { sim, s } = sandbox(2 + (seed % 4), seed);
  s.nextEvent = 100;
  if (seed % 3 === 0) { s.chapter = 5; s.remaining = 30; } // reaches the finale and a new shift
  const speed = 8, h = await host(sim, { speed });
  const all = [h, ...await Promise.all(Array.from({ length: players - 1 }, (_, i) => guest(h.net.room!, { speed, latency: i * 4, jitter: i * 3, seed: seed + i })))];
  const minds = all.map((_, i) => new Player(rng(seed * 100 + i), 160));
  const end = performance.now() + ms, from = ticks(h.local);
  let sent = 0, flaky = 0;
  // The net compares checksums by itself and silently repairs. Here every single mismatch is an error.
  const truth = new Map<number, number>(), drift: string[] = [];
  const hostSum = h.local.checksum.bind(h.local);
  h.local.checksum = () => { const v = hostSum(); truth.set(ticks(h.local), v); return v; };
  all.slice(1).forEach((p, i) => { const sum = p.local.checksum.bind(p.local); p.local.checksum = () => {
    const v = sum(), t = truth.get(ticks(p.local)); if (t !== undefined && t !== v) drift.push(`guest ${i + 1} at tick ${ticks(p.local)}`); return v;
  }; });
  while (performance.now() < end) {
    all.forEach((p, i) => { for (let k = 0; k < 2; k++) { const c = minds[i]!.next(p.net.sim, p.net.sim.me); try { if (p.net.sim.dispatch(c).ok) sent++; } catch { /* garbage command */ } } });
    // Everybody at the same spot at the same moment.
    if (r() < 0.05) { const c: Command = { type: 'build', def: 'plant', x: Math.floor(r() * 8), y: 8, dir: 0 }; for (const p of all) p.net.sim.dispatch(c); }
    if (r() < 0.004) { all[1 + Math.floor(r() * (all.length - 1))]!.line.cut(); flaky++; }
    await new Promise((f) => setTimeout(f, 12));
  }
  await until('everybody is back', () => all.every((p) => p.net.status === 'joined' || p.net.status === 'hosting'), 15_000);
  await new Promise((f) => setTimeout(f, 300));
  // Freeze the host at one tick; the guests run into the end of what they received.
  const tick = h.local.tick.bind(h.local); let frozen = 0;
  const sums = new Map<number, string>();
  for (const p of all.slice(1)) { const t = p.local.tick.bind(p.local); p.local.tick = (dt) => { t(dt); if (ticks(p.local) % 20 === 0) sums.set(all.indexOf(p) * 1e9 + ticks(p.local), p.local.save()); }; }
  h.local.tick = (dt) => { tick(dt); if (ticks(h.local) % 20 === 0) { sums.set(ticks(h.local), h.local.save()); frozen++; } };
  await until('30 common moments', () => frozen > 40, 15_000);
  for (let i = 1; i < all.length; i++) {
    let same = 0;
    for (const [k, save] of sums) if (k < 1e9) { const o = sums.get(i * 1e9 + k); if (o !== undefined) { expect(o === save, `seed ${seed}, guest ${i}, tick ${k}`).toBe(true); same++; } }
    expect(same).toBeGreaterThan(10);
  }
  expect(drift, `${flaky} cuts`).toEqual([]);
  checkInvariants(st(h.local));
  // A copy made from the save goes on exactly like the original.
  const copy = createSim(1); expect(copy.load(h.local.save())).toBe(true); expect(copy.save()).toBe(h.local.save());
  const original = createSim(2); original.load(h.local.save());
  for (let i = 0; i < 400; i++) { copy.tick(SIM_DT); original.tick(SIM_DT); }
  expect(copy.save()).toBe(original.save());
  const n = ticks(h.local) - from;
  for (const p of all) p.stop();
  return { ticks: n, sent };
}
describe('random parties', () => {
  // SEEDS="1,2,3" MS=60000 npx vitest run tests/net-coop.test.ts -t parties
  const ms = Number(process.env.MS ?? 2500), seeds = (process.env.SEEDS ?? '1,3').split(',').map(Number);
  it.each(seeds)('seed %i: nobody drifts apart', async (seed) => {
    const r = await party(seed, seed % 2 ? 8 : 4, ms);
    if (process.env.MS) console.log(`seed ${seed}: ${r.ticks} ticks, ${r.sent} commands`);
    expect(r.sent).toBeGreaterThan(100);
  }, ms + 60_000);
});
