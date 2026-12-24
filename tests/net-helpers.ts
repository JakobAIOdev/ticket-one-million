import { createNet, type Net, type NetOptions, type SocketFactory, type SocketLike } from '../src/net/index';
import type { StorageLike } from '../src/net/identity';
import { LOCAL_PLAYER } from '../src/shared/types';
import type { Sim } from '../src/shared/types';
import { startRelay, type Relay, type RelayOptions } from '../server/relay';

/** Tests run the game clock faster than real time, so the relay's real-time limits have to be wider. */
export const FAST_LIMITS: Partial<RelayOptions> = {
  port: 0, maxPerIp: 500, connectBurst: 5000, guessBurst: 1000, guestMsgRate: 1000, guestMsgBurst: 5000,
  guestByteRate: 1e6, guestByteBurst: 1e7, hostMsgRate: 5000, hostMsgBurst: 20000,
};
export const testRelay = (o: Partial<RelayOptions> = {}): Promise<Relay> => startRelay({ ...FAST_LIMITS, ...o });

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export async function until(what: string, ok: () => boolean, ms = 8000): Promise<void> {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await sleep(5);
  }
}
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; };
}
export function memoryStorage(): StorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
}

export interface Line {
  factory: SocketFactory;
  /** Breaks all current connections without a close frame; `down` also blocks new ones. */
  cut(down?: boolean): void;
  restore(): void;
  /** Rewrites or swallows outgoing frames. */
  tamper: ((frame: string) => string | null) | null;
  /** Sends raw frames past the client code. */
  raw(frame: string): void;
}
/** WebSocket with latency and jitter in both directions. Order is preserved, as with TCP. */
export function slowLine(latency = 0, jitter = 0, seed = 1): Line {
  const rand = rng(seed);
  const open = new Set<{ kill(): void; ws: WebSocket }>();
  let down = false;
  const line: Line = {
    tamper: null,
    cut(d = false) { down = d; for (const o of [...open]) o.kill(); },
    restore() { down = false; },
    raw(frame) { for (const o of open) o.ws.send(frame); },
    factory(url) {
      const ws = new WebSocket(down ? 'ws://127.0.0.1:9' : url);
      let closed = false;
      const lane = (): ((fn: () => void) => void) => {
        let last = 0;
        const queue: { due: number; fn: () => void }[] = [];
        const run = (): void => {
          while (queue[0] && queue[0].due <= performance.now() + 0.5) queue.shift()?.fn();
          if (queue[0]) setTimeout(run, Math.max(0, queue[0].due - performance.now()));
        };
        return (fn) => {
          if (!latency && !jitter) return fn();
          last = Math.max(last, performance.now() + latency + rand() * jitter);
          queue.push({ due: last, fn });
          if (queue.length === 1) setTimeout(run, last - performance.now());
        };
      };
      const inbound = lane(), outbound = lane();
      const s: SocketLike = {
        get readyState() { return closed ? 3 : ws.readyState; },
        get bufferedAmount() { return ws.bufferedAmount; },
        send(d) {
          const t = line.tamper ? line.tamper(d) : d;
          if (t !== null) outbound(() => { if (ws.readyState === 1) ws.send(t); });
        },
        close(c) { outbound(() => ws.close(c)); },
        onopen: null, onmessage: null, onclose: null, onerror: null,
      };
      const finish = (): void => {
        if (closed) return;
        closed = true;
        open.delete(entry);
        s.onclose?.(undefined as never);
      };
      // 4000 is not a "clean" code for the relay, so this looks like a lost connection to it.
      const entry = { ws, kill: () => { ws.onmessage = null; ws.close(4000); finish(); } };
      open.add(entry);
      ws.onopen = () => inbound(() => s.onopen?.(undefined as never));
      ws.onmessage = (e) => inbound(() => { if (!closed) s.onmessage?.({ data: e.data }); });
      ws.onclose = () => inbound(finish);
      ws.onerror = () => { /* close follows */ };
      return s;
    },
  };
  return line;
}

export interface Peer {
  net: Net; local: Sim; line: Line; storage: StorageLike;
  /** State of the world after certain moments: state.time -> checksum and save. */
  history: Map<string, string>;
  alphas: number[];
  /** Snapshots loaded beyond the one per connection, i.e. repaired desyncs. */
  repairs(): number;
  stop(): void;
}
export interface PeerOptions extends NetOptions { latency?: number; jitter?: number; seed?: number; speed?: number; frames?: boolean; every?: number }

const peers = new Set<Peer>();
/** A complete client: sim, net and a frame loop. */
export function peer(local: Sim, o: PeerOptions = {}): Peer {
  const speed = o.speed ?? 1;
  const line = slowLine(o.latency, o.jitter, o.seed);
  const storage = o.storage ?? memoryStorage();
  const clock = (): number => performance.now() * speed;
  const history = new Map<string, string>();
  const tick = local.tick.bind(local);
  local.tick = (dt) => {
    tick(dt);
    // The guest's own solo game before joining is a different world.
    const shared = net.status === 'hosting' || net.status === 'reconnecting' || net.sim.me !== LOCAL_PLAYER;
    if (shared && Math.round(local.state.time * 20) % (o.every ?? 2) === 0) {
      history.set(local.state.time.toFixed(4), `${local.checksum()}|${local.save().replace(/,"pad":"x+"/, '')}`);
    }
  };
  const net = createNet(local, { socket: line.factory, storage, clock, ...o, timings: { retryMs: 40, ...o.timings } });
  const alphas: number[] = [];
  let loads = 0, connections = 1;
  local.on('loaded', () => { loads++; });
  net.onChange(() => { if (net.status === 'reconnecting') connections++; });
  let last = clock();
  const loop = o.frames === false ? undefined : setInterval(() => {
    const t = clock();
    alphas.push(net.advance((t - last) / 1000));
    last = t;
  }, 8);
  const p: Peer = { net, local, line, storage, history, alphas, repairs: () => loads - connections, stop() { clearInterval(loop); net.leave(); line.cut(true); peers.delete(p); } };
  peers.add(p);
  return p;
}
export function stopAll(): void { for (const p of [...peers]) p.stop(); }

/** Every moment both have seen must be identical. Returns the number of compared moments. */
export function compare(a: Peer, b: Peer, from = 0): number {
  let n = 0;
  for (const [t, state] of b.history) {
    const other = a.history.get(t);
    if (other === undefined || Number(t) < from) continue;
    if (other !== state) throw new Error(`different states at time ${t}:\n${firstDifference(other, state)}`);
    n++;
  }
  return n;
}
/** Waits until `count` common moments have been compared; throws at once when two differ. */
export const agree = (a: Peer, b: Peer, count: number, from = 0): Promise<void> => until(`${count} equal moments`, () => compare(a, b, from) >= count);
function firstDifference(a: string, b: string): string {
  let i = a.indexOf('|'), j = b.indexOf('|');
  while (i < a.length && a[i] === b[j]) { i++; j++; }
  return i >= a.length ? 'only the checksum differs' : `${a.slice(Math.max(0, i - 80), i + 60)}\n${b.slice(Math.max(0, j - 80), j + 60)}`;
}
