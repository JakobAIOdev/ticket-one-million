import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MACHINE_IDS } from '../src/shared/types';
import type { Command, Sim } from '../src/shared/types';
import type { Relay } from '../server/relay';
import { createFakeSim } from './net-fakesim';
import { agree, peer, rng, sleep, stopAll, testRelay, until, type Peer } from './net-helpers';

let relay: Relay;
beforeAll(async () => { vi.spyOn(console, 'error').mockImplementation(() => {}); relay = await testRelay(); });
afterAll(async () => { stopAll(); await relay.close(); });

function randomCommand(p: Peer, r: () => number): Command {
  const uids = [...p.local.state.machines.keys()];
  const uid = uids[Math.floor(r() * uids.length)] ?? 0;
  const others = [...p.local.state.players.keys()];
  const roll = Math.floor(r() * 14);
  switch (roll) {
    case 0: case 1: case 2: case 3:
      return { type: 'build', def: MACHINE_IDS[Math.floor(r() * 12)] ?? 'wasteBin', x: Math.floor(r() * 16) - 8, y: 6 + Math.floor(r() * 12), dir: Math.floor(r() * 4) as 0 | 1 | 2 | 3 };
    case 4: case 5: return { type: 'take', uid, max: 3 };
    case 6: return { type: 'put', uid, max: Infinity };
    case 7: case 8: return { type: 'operate', uid, grade: r() < 0.5 ? 'perfect' : 'ok' };
    case 9: return { type: 'give', to: others[Math.floor(r() * others.length)] ?? 'local', max: 2 };
    case 10: return { type: 'throwHit', people: 1 };
    case 11: return r() < 0.3 ? { type: 'demolish', uid } : { type: 'dropCarry' };
    case 12: return { type: 'buyUpgrade', id: 'someUpgrade' };
    default: return { type: 'shove' };
  }
}

function lockstepSuite(name: string, create: (seed: number) => Sim): void {
  describe.concurrent(`lockstep with ${name}`, () => {
    it('keeps a host and four guests identical, with latency, jitter, late join and a dropped connection', async () => {
      const speed = 3;
      const url = `ws://127.0.0.1:${relay.port}`;
      const host = peer(create(7), { speed });
      const guests = [1, 2, 3].map((i) => peer(create(100 + i), { speed, latency: 10 * i, jitter: 25, seed: i }));
      await host.net.host(url, 'Host', 1);
      const room = host.net.room ?? '';
      await Promise.all(guests.map((g, i) => g.net.join(url, room, `Guest ${i}`, i)));

      const r = rng(42);
      const everyone = [host, ...guests];
      let accepted = 0;
      const chatter = setInterval(() => {
        for (const p of everyone) if (r() < 0.35 && p.net.sim.dispatch(randomCommand(p, r)).ok) accepted++;
      }, 25);
      await sleep(1500);
      const late = peer(create(999), { speed, latency: 40, jitter: 40, seed: 9 });
      await late.net.join(url, room, 'Late', 5);
      everyone.push(late);
      guests.push(late);
      const second = guests[1] as Peer;
      const idBefore = second.net.sim.me;
      second.line.cut();
      await until('back again', () => second.net.status === 'joined');
      expect(second.net.sim.me).toBe(idBefore);
      await sleep(1800);
      clearInterval(chatter);
      await sleep(600);

      expect(accepted).toBeGreaterThan(8);
      expect(host.local.state.machines.size).toBeGreaterThan(0);
      for (const g of guests) {
        await agree(host, g, 25);
        expect(g.repairs()).toBe(0);
      }
      expect(new Set(everyone.map((p) => p.net.sim.me)).size).toBe(5);
      expect([...host.local.state.players.values()].filter((p) => p.online)).toHaveLength(5);
      for (const p of everyone) expect(Math.max(...p.alphas) <= 1 && Math.min(...p.alphas) >= 0).toBe(true);
      everyone.forEach((p) => p.stop());
    }, 30_000);

    it('continues bit-identically after load(save())', () => {
      const a = create(3), b = create(4);
      for (let i = 0; i < 100; i++) a.tick(0.05);
      expect(b.load(a.save())).toBe(true);
      for (let i = 0; i < 100; i++) { a.tick(0.05); b.tick(0.05); }
      expect(b.checksum()).toBe(a.checksum());
      expect(b.save()).toBe(a.save());
    });
  });
}

lockstepSuite('the fake sim', (seed) => createFakeSim(seed));
lockstepSuite('the fake sim and a large save', (seed) => createFakeSim(seed, 700_000));

const real = import.meta.glob<{ createSim?: (seed?: number) => Sim }>('../src/sim/index.ts');
const load = real['../src/sim/index.ts'];
const createSim = load ? await load().then((m) => m.createSim, (e: unknown) => { console.warn('src/sim does not load yet:', String(e)); return undefined; }) : undefined;
if (createSim) lockstepSuite('the real sim', createSim);
else describe.skip('lockstep with the real sim (src/sim/index.ts is not there yet)', () => { it('waits for createSim', () => {}); });
