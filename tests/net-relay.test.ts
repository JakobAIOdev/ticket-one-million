import { connect } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { RELAY_DEFAULTS, startRelay, type Relay, type RelayOptions } from '../server/relay';
import { sleep, until } from './net-helpers';

const open: { relay: Relay; clients: Raw[] }[] = [];
afterEach(async () => { await Promise.all(open.splice(0).map((o) => { o.clients.forEach((c) => c.ws.terminate()); return o.relay.close(); })); });

interface Raw { ws: WebSocket; got: string[]; code: number | null; control(t: string): Record<string, unknown> | undefined; has(text: string): boolean }
async function setup(o: Partial<RelayOptions> = {}) {
  const relay = await startRelay({ port: 0, connectBurst: 1000, ...o });
  const clients: Raw[] = [];
  open.push({ relay, clients });
  const raw = async (hello?: object | string): Promise<Raw> => {
    const ws = new WebSocket(`ws://127.0.0.1:${relay.port}`);
    const c: Raw = {
      ws, got: [], code: null,
      control: (t) => c.got.filter((g) => g.startsWith('c')).map((g) => JSON.parse(g.slice(1)) as Record<string, unknown>).filter((m) => m.t === t).pop(),
      has: (text) => c.got.includes(text),
    };
    clients.push(c);
    ws.on('message', (d) => { c.got.push(String(d)); });
    ws.on('close', (code) => { c.code = code; });
    ws.on('error', () => { c.code ??= -1; });
    await until('socket', () => ws.readyState === 1 || c.code !== null);
    if (hello !== undefined && ws.readyState === 1) ws.send(typeof hello === 'string' ? hello : JSON.stringify(hello));
    return c;
  };
  const host = async (): Promise<Raw & { room: string; token: string }> => {
    const c = await raw({ t: 'host', r: 1, v: '1' });
    await until('hosted', () => !!c.control('hosted'));
    const m = c.control('hosted');
    return Object.assign(c, { room: String(m?.room), token: String(m?.token) });
  };
  const guest = async (room: string, v = '1'): Promise<Raw> => {
    const c = await raw({ t: 'join', r: 1, v, room });
    await until('answer', () => !!c.control('joined') || !!c.control('err') || c.code !== null);
    return c;
  };
  return { relay, raw, host, guest };
}

describe('relay', () => {
  it('routes by connection and enforces roles', async () => {
    const { host, guest, raw } = await setup();
    const h = await host();
    expect(h.room).toMatch(/^[A-Z]\d\d-[A-Z]{3}$/);
    const [a, b] = [await guest(h.room), await guest(h.room)];
    a.ws.send('m{"from":2}');
    a.ws.send('m2:{"x":1}');
    await until('stamped', () => h.has('m1:2:{"x":1}'));
    expect(h.has('m1:{"from":2}')).toBe(true);
    h.ws.send('b{"all":1}');
    h.ws.send('d2:{"only":2}');
    await until('direct', () => b.has('m{"only":2}'));
    expect(a.has('m{"all":1}') && b.has('m{"all":1}')).toBe(true);
    expect(a.has('m{"only":2}')).toBe(false);
    for (const frame of ['b{}', 'd1:{}', 'k1:', 'x', 'zzz', '{"t":"host","r":1,"v":"1"}', '']) {
      const evil = await guest(h.room);
      evil.ws.send(frame);
      await until(`closed after ${frame}`, () => evil.code === 1008);
    }
    expect(b.got.some((g) => g === 'm{}')).toBe(false);
    h.ws.send('k2:');
    await until('kicked', () => b.control('err')?.e === 'kicked' && b.code !== null);
    expect(h.control('close')).toEqual({ t: 'close', c: 2, clean: true });
    const other = await raw({ t: 'join', r: 1, v: '2', room: h.room });
    await until('version', () => other.control('err')?.e === 'versionMismatch');
    const future = await raw({ t: 'host', r: 99, v: '1' });
    await until('envelope version', () => future.control('err')?.e === 'versionMismatch');
    h.ws.send('x');
    await until('end', () => !!a.control('end') && a.code !== null);
  });

  it('gives a room back only to the holder of the token and cleans up after the grace period', async () => {
    const { relay, host, guest, raw } = await setup({ hostGraceMs: 400 });
    const h = await host();
    const g = await guest(h.room);
    h.ws.terminate();
    await until('away', () => !!g.control('away'));
    const thief = await raw({ t: 'resume', r: 1, room: h.room, token: '0'.repeat(32) });
    await until('refused', () => thief.control('err')?.e === 'roomNotFound');
    const again = await raw({ t: 'resume', r: 1, room: h.room, token: h.token });
    await until('back', () => !!g.control('back') && !!again.control('hosted'));
    expect(again.control('hosted')?.conns).toEqual([1]);
    // A second resume takes over from a connection that only seems alive.
    const third = await raw({ t: 'resume', r: 1, room: h.room, token: h.token });
    await until('taken over', () => again.code !== null && !!third.control('hosted'));
    await sleep(500);
    expect(relay.stats().rooms).toBe(1);
    third.ws.terminate();
    await until('room closed', () => !!g.control('end') && relay.stats().rooms === 0);
    expect((await guest(h.room)).control('err')?.e).toBe('roomNotFound');
  });

  it('survives garbage, binary and oversized frames', async () => {
    const { host, guest, raw } = await setup();
    const h = await host();
    const hellos = ['', 'null', '[]', '{}', '[[[[[[', '{"__proto__":{"t":"host","r":1,"v":"1"}}', '{"t":"__proto__","r":1}', '{"t":"host","r":1,"v":{}}',
      '{"t":"join","r":1,"v":"1","room":"../../x"}', 'x'.repeat(2000), `{"t":"resume","r":1,"room":"${h.room}","token":"é"}`];
    await Promise.all(hellos.map(async (t) => { const c = await raw(t); await until(`closed: ${t.slice(0, 40)}`, () => c.code !== null); }));
    const binary = await raw();
    binary.ws.send(Buffer.from([1, 2, 3]));
    await until('binary refused', () => binary.code === 1003);
    const big = await guest(h.room);
    big.ws.send(`m${'x'.repeat(9000)}`);
    await until('too big for a guest', () => big.code === 1009);
    const huge = await raw();
    huge.ws.send('x'.repeat(5_000_000));
    await until('too big for anybody', () => huge.code !== null);
    // The host itself may send large frames, and is still served.
    const g = await guest(h.room);
    h.ws.send(`b{"d":"${'y'.repeat(140_000)}"}`);
    await until('large broadcast', () => g.got.some((x) => x.length > 140_000));
    expect(({} as Record<string, unknown>).t).toBeUndefined();
  });

  it('stops floods, guessing and slow handshakes', async () => {
    const { relay, host, guest, raw } = await setup({ guestMsgRate: 20, guestMsgBurst: 50, helloTimeoutMs: 300, guessBurst: 5, guessRate: 0.01 });
    const h = await host();
    const [g, flood] = [await guest(h.room), await guest(h.room)];
    for (let i = 0; i < 500; i++) flood.ws.send('m{}');
    await until('flood stopped', () => flood.code === 1008);
    expect(h.got.filter((x) => x.startsWith('m2:')).length).toBeLessThanOrEqual(51);
    const silent = await raw();
    const slow = connect(relay.port, '127.0.0.1'), empty = connect(relay.port, '127.0.0.1');
    let closed = 0;
    for (const s of [slow, empty]) { s.on('error', () => {}); s.on('close', () => { closed++; }); s.resume(); }
    slow.write('GET / HTTP/1.1\r\nHost: x\r\n');
    await until('silent client dropped', () => silent.code !== null);
    await until('half-open HTTP dropped', () => closed === 2);
    for (let i = 0; i < 5; i++) expect((await guest('B22-BBB')).control('err')?.e).toBe('roomNotFound');
    expect((await guest(h.room)).control('err')?.e).toBe('throttled');
    expect([h.code, g.code]).toEqual([null, null]);
  });

  it('caps players, rooms and connections and drops peers that do not read or answer', async () => {
    const { relay, host, guest, raw } = await setup({ maxPerIp: 12, maxRooms: 2, maxBuffered: 1_500_000, deadMs: 900, heartbeatMs: 100 });
    const h = await host();
    const guests = await Promise.all(Array.from({ length: 7 }, () => guest(h.room)));
    expect((await guest(h.room)).control('err')?.e).toBe('roomFull');
    await host();
    const third = await raw({ t: 'host', r: 1, v: '1' });
    await until('no more rooms', () => third.control('err')?.e === 'throttled');
    const more = await Promise.all(Array.from({ length: 12 }, () => raw()));
    expect(more.filter((c) => c.code !== null).length).toBeGreaterThan(5);
    expect(relay.stats().connections).toBeLessThanOrEqual(12);
    // Pausing stops both reading and pongs.
    const lazy = guests[0] as Raw;
    lazy.ws.pause();
    for (let i = 0; i < 100 && !h.control('close'); i++) { h.ws.send(`b{"d":"${'z'.repeat(100_000)}"}`); await sleep(3); }
    await until('lazy peer dropped', () => !!h.control('close'));
    expect(h.code).toBeNull();
    expect((guests[1] as Raw).code).toBeNull();
  });

  it('writes nothing about players to the log', async () => {
    const log = vi.spyOn(console, 'log');
    const { host, guest } = await setup();
    const g = await guest((await host()).room);
    g.ws.send('m{"name":"Secret"}');
    await sleep(50);
    expect(log).not.toHaveBeenCalled();
    expect(RELAY_DEFAULTS.maxPlayers).toBe(8);
  });
});
