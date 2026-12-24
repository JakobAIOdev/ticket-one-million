import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LOCAL_PLAYER } from '../src/shared/types';
import type { Command, Presence } from '../src/shared/types';
import type { Relay } from '../server/relay';
import { idFromKey } from '../src/net/identity';
import { createFakeSim } from './net-fakesim';
import { agree, peer, stopAll, testRelay, until, type Peer, type PeerOptions } from './net-helpers';

let relay: Relay;
let url = '';
beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  relay = await testRelay({ hostGraceMs: 700 });
  url = `ws://127.0.0.1:${relay.port}`;
});
afterAll(async () => { stopAll(); await relay.close(); });

const FAST = { speed: 3, latency: 5, jitter: 5 } as const;
const build = (x: number, y = 8): Command => ({ type: 'build', def: 'wasteBin', x, y, dir: 0 });
const pose = (x: number): Presence => ({ x, y: 0, z: 1, yaw: 0.5, pitch: 0, moving: true, airborne: false, mode: 'walk', emote: null });
async function party(n: number, o: PeerOptions = {}): Promise<{ host: Peer; guests: Peer[]; room: string }> {
  const host = peer(createFakeSim(5), { ...FAST, ...o });
  await host.net.host(url, 'Host', 1);
  const room = host.net.room ?? '';
  const guests: Peer[] = [];
  for (let i = 0; i < n; i++) {
    const g = peer(createFakeSim(50 + i), { ...FAST, seed: i + 1, ...o });
    await g.net.join(url, room, `G${i}`, i);
    guests.push(g);
  }
  return { host, guests, room };
}
const online = (p: Peer): string[] => [...p.local.state.players.values()].filter((x) => x.online).map((x) => x.id).sort();
const one = (list: Peer[], i = 0): Peer => { const p = list[i]; if (!p) throw new Error('missing peer'); return p; };

describe.concurrent('sessions', { timeout: 15_000 }, () => {
  it('only the host can start a new shift', async () => {
    const { host, guests } = await party(1); const g = one(guests);
    await until('guest is in the world', () => g.net.sim.state.players.size === 2);
    expect(g.net.sim.dispatch({ type: 'newShift' })).toEqual({ ok: false, reason: 'blocked' });
    host.stop(); g.stop();
  });

  it('solo: applies at once, ticks at a fixed step, caps catch-up', () => {
    const p = peer(createFakeSim(1), { frames: false });
    expect(p.net.sim.me).toBe(LOCAL_PLAYER);
    expect(p.net.sim.dispatch(build(1))).toMatchObject({ ok: true });
    expect(p.local.state.machines.size).toBe(1);
    expect(p.net.advance(0.05)).toBeCloseTo(0);
    expect(p.net.advance(0.075)).toBeCloseTo(0.5);
    expect(p.local.state.time).toBeCloseTo(0.1);
    p.net.advance(1000);
    expect(p.local.state.time).toBeLessThan(0.7);
    expect(p.net.advance(NaN)).toBeLessThanOrEqual(1);
    p.stop();
  });

  it('sets the own save aside and brings it back', async () => {
    const { host, guests, room } = await party(1);
    const g = one(guests);
    expect(g.net.world).toBe('guest');
    expect(g.net.sim.me).toMatch(/^p-[a-z0-9]{8}$/);
    const own = JSON.parse(g.net.ownSave());
    expect(own.players).toHaveLength(1);
    expect(own.players[0][0]).toBe(LOCAL_PLAYER);
    const before = g.net.ownSave();
    host.net.sim.dispatch(build(2));
    await until('build arrives', () => g.local.state.machines.size === 1);
    expect(g.net.ownSave()).toBe(before);
    expect(g.net.sim.load(before)).toBe(false);
    g.net.sim.reset();
    expect(g.local.state.machines.size).toBe(1);
    g.net.leave();
    expect(g.net.world).toBe('own');
    expect(g.net.sim.me).toBe(LOCAL_PLAYER);
    expect(g.net.sim.save()).toBe(before);
    expect(g.net.status).toBe('offline');
    // Leaving on purpose shows without grace period; the same browser gets its id again.
    await until('left', () => online(host).length === 1);
    await g.net.join(url, room.toLowerCase().replace('-', ' '), 'Again', 3);
    await until('two online', () => online(host).length === 2);
    expect(host.local.state.players.size).toBe(2);
  });

  it('failed joins leave the own world alone', async () => {
    const p = peer(createFakeSim(1), { frames: false });
    p.net.sim.dispatch(build(3));
    const save = p.net.sim.save();
    await expect(p.net.join(url, 'B22-BBB', 'x', 1)).rejects.toThrow('roomNotFound');
    expect([p.net.status, p.net.error]).toEqual(['error', 'roomNotFound']);
    await expect(p.net.join(url, 'nonsense', 'x', 1)).rejects.toThrow('roomNotFound');
    await expect(p.net.join('ws://127.0.0.1:9', 'B22-BBB', 'x', 1)).rejects.toThrow('unreachable');
    await expect(p.net.host('http://%%', 'x', 1)).rejects.toThrow('unreachable');
    const { room } = await party(0);
    const old = peer(createFakeSim(1), { version: 'old', frames: false });
    await expect(old.net.join(url, room, 'x', 1)).rejects.toThrow('versionMismatch');
    expect(p.net.world).toBe('own');
    expect(p.net.sim.me).toBe(LOCAL_PLAYER);
    expect(p.net.sim.save()).toBe(save);
    expect(p.net.sim.dispatch(build(4)).ok).toBe(true);
  });

  it('refuses the ninth player', async () => {
    const { host, guests, room } = await party(7);
    await expect(peer(createFakeSim(1), FAST).net.join(url, room, 'x', 1)).rejects.toThrow('roomFull');
    await until('eight online', () => online(host).length === 8);
    one(guests).net.leave();
    await until('seven online', () => online(host).length === 7);
    await peer(createFakeSim(1), FAST).net.join(url, room, 'x', 1);
  });

  it('lets two tabs of one browser play, also next to a hosting tab', async () => {
    const { host, guests, room } = await party(1);
    const a = one(guests);
    const b = peer(createFakeSim(2), { ...FAST, storage: a.storage });
    await b.net.join(url, room, 'Tab 2', 2);
    expect(b.net.sim.me).toBe(`${a.net.sim.me}-2`);
    b.line.cut();
    a.line.cut();
    await until('both back', () => a.net.status === 'joined' && b.net.status === 'joined' && online(host).length === 3);
    expect(b.net.sim.me).toBe(`${a.net.sim.me}-2`);
  });

  it('repairs a desync with a fresh snapshot', async () => {
    const { host, guests } = await party(3);
    const g = one(guests, 1);
    let loads = 0;
    g.local.on('loaded', () => { loads++; });
    (g.local.state as { money: number }).money += 1;
    await until('snapshot', () => loads > 0);
    const from = g.local.state.time + 0.5;
    host.net.sim.dispatch(build(5));
    expect(g.net.status).toBe('joined');
    await agree(host, g, 40, from); // longer than one checksum interval
    expect(loads).toBe(1);
  });

  it('survives commands that throw, and refuses join and leave from players', async () => {
    const { host, guests } = await party(2);
    const g = one(guests);
    expect(g.net.sim.dispatch({ type: 'eventAction' }).ok).toBe(true);
    host.net.sim.dispatch({ type: 'eventAction' });
    await until('both failed everywhere', () => [host, ...guests].every((p) => p.local.state.stats.thrown === 2));
    for (const p of [host, g]) {
      expect(p.net.sim.dispatch({ type: 'join', name: 'x', color: 1 })).toEqual({ ok: false, reason: 'invalid' });
      expect(p.net.sim.dispatch({ type: 'leave' })).toEqual({ ok: false, reason: 'invalid' });
      expect(p.net.sim.apply({ type: 'leave' }, LOCAL_PLAYER).ok).toBe(false);
    }
    g.net.sim.dispatch(build(6));
    await until('still running', () => host.local.state.machines.size === 1);
    await agree(host, g, 3);
  });

  it('attributes by connection: forged ids, rosters and host messages have no effect', async () => {
    const { host, guests } = await party(2);
    const [evil, victim] = [one(guests), one(guests, 1)];
    const names = (): string[] => [...host.local.state.players.values()].map((p) => p.name);
    const send = (o: object): void => evil.line.raw(`m${JSON.stringify(o)}`);
    let builder = '';
    host.local.on('built', (e) => { builder = e.player; });
    send({ t: 'c', c: [{ type: 'leave' }] });
    send({ t: 'c', c: [{ type: 'join', name: 'Forged', color: 1 }] });
    send({ t: 'k', n: 1, c: 1, q: [[0, LOCAL_PLAYER, { type: 'dropCarry' }]] });
    send({ t: 'gone', id: victim.net.sim.me });
    send({ t: 'hi', id: LOCAL_PLAYER, want: LOCAL_PLAYER, key: '0'.repeat(32), inst: '0'.repeat(16), name: 'Thief', color: 0 });
    send({ t: 'c', player: victim.net.sim.me, id: LOCAL_PLAYER, c: [{ ...build(7), player: LOCAL_PLAYER }] });
    await until('forged build arrives', () => builder !== '');
    // The new hello replaced the identity by the one its own key stands for, nothing else.
    expect(builder).toBe(idFromKey('0'.repeat(32)));
    expect(names()).not.toContain('Forged');
    expect(host.local.state.players.get(LOCAL_PLAYER)?.name).toBe('Host');
    expect(online(host)).toContain(victim.net.sim.me);
    expect(online(host)).toContain(LOCAL_PLAYER);
    // Host-only frames end the connection at the relay.
    victim.net.sim.dispatch(build(8));
    evil.line.raw(`b${JSON.stringify({ t: 'gone', id: LOCAL_PLAYER })}`);
    await until('thrown out and back', () => evil.net.status !== 'joined');
    expect(victim.net.status).toBe('joined');
    expect(host.net.status).toBe('hosting');
  });

  it('kicks a guest that keeps sending garbage', async () => {
    const { host, guests } = await party(2);
    const evil = one(guests);
    evil.line.tamper = (f) => (f.startsWith('{') ? f : 'm{"t":"c","c":[{"type":"__proto__"}]}');
    for (let i = 0; i < 25; i++) evil.line.raw('m{"__proto__":{"t":"x"}}');
    await until('kicked', () => evil.net.status !== 'joined');
    await until('gone for the others', () => online(host).length === 2);
    expect(one(guests, 1).net.status).toBe('joined');
  });

  it('keeps the seat of a dropped guest for a while, then lets it go', async () => {
    const { host, guests } = await party(2, { timings: { leaveGraceMs: 1500, retryMs: 40 } }); // 0.5 s real time
    const g = one(guests);
    const id = g.net.sim.me;
    g.line.cut();
    await until('reconnected', () => g.net.status === 'joined');
    expect(online(host)).toContain(id);
    g.line.cut(true);
    expect(g.net.status).toBe('reconnecting');
    expect(g.net.sim.dispatch(build(9))).toEqual({ ok: false, reason: 'blocked' });
    await until('seat given up', () => !online(host).includes(id));
    g.line.restore();
    await until('back', () => g.net.status === 'joined' && online(host).includes(id));
    expect(g.net.sim.me).toBe(id);
    await agree(host, g, 5);
  });

  it('survives an interruption of the host', async () => {
    const { host, guests, room } = await party(3);
    host.line.cut();
    expect(host.net.status).toBe('reconnecting');
    host.net.sim.dispatch(build(3)); // the host may go on meanwhile
    await until('guests wait', () => guests.every((g) => g.net.status === 'reconnecting'));
    await until('all back', () => host.net.status === 'hosting' && guests.every((g) => g.net.status === 'joined'));
    expect(host.net.room).toBe(room);
    one(guests, 2).net.sim.dispatch(build(4));
    await until('commands flow', () => [host, ...guests].every((p) => p.local.state.machines.size === 2));
    for (const g of guests) await agree(host, g, 5);
    expect(online(host)).toHaveLength(4);
  });

  it('goes on locally when the host leaves or never returns', async () => {
    const { host, guests } = await party(2);
    const [a, b] = [one(guests), one(guests, 1)];
    host.net.leave();
    expect(host.net.world).toBe('own');
    await until('host left', () => guests.every((g) => g.net.status === 'offline'));
    expect(a.net.error).toBe('hostLeft');
    expect(a.net.world).toBe('guest');
    expect(online(a)).toEqual([a.net.sim.me]);
    expect(a.net.sim.dispatch(build(1)).ok).toBe(true);
    expect(a.local.state.machines.size).toBe(1);
    const t = a.local.state.time;
    await until('time goes on', () => a.local.state.time > t);
    // Keep the world: from now on it is an ordinary own game.
    a.local.apply({ type: 'operate', uid: 1, grade: 'ok' }, a.net.sim.me);
    a.local.state.players.get(a.net.sim.me)?.carry.push({ id: 900, kind: 'paper', value: 1, refinements: [], golden: false });
    expect(a.net.adoptWorld()).toBe(true);
    expect([a.net.world, a.net.sim.me, a.net.error]).toEqual(['own', LOCAL_PLAYER, null]);
    expect(online(a)).toEqual([LOCAL_PLAYER]);
    expect(a.local.state.players.get(LOCAL_PLAYER)).toMatchObject({ name: 'G0', carry: [{ id: 900 }] });
    expect(a.net.adoptWorld()).toBe(false);
    // Or host it for others, still as the same player, and get the own game back afterwards.
    const me = b.net.sim.me;
    await b.net.host(url, 'New host', 4);
    expect(b.net.sim.me).toBe(me);
    const c = peer(createFakeSim(77), { ...FAST, storage: b.storage });
    await c.net.join(url, b.net.room ?? '', 'C', 2);
    // Same browser, but another room: the old id means nothing here.
    expect(c.net.sim.me).toMatch(/^p-[a-z0-9]{8}$/);
    expect(c.net.sim.me).not.toBe(me);
    b.net.leave();
    expect([b.net.world, b.net.sim.me]).toEqual(['own', LOCAL_PLAYER]);

    const second = await party(1);
    second.host.line.cut(true);
    await until('grace period over', () => one(second.guests).net.error === 'hostLeft');
    second.host.line.restore();
    await until('host notices', () => second.host.net.status === 'offline');
    expect(second.host.net.world).toBe('own');
  });

  it('shows presence of others only, and measures ping', async () => {
    const { host, guests } = await party(2, { speed: 1 });
    const [a, b] = [one(guests), one(guests, 1)];
    const all = [host, a, b];
    let changes = 0;
    b.net.onChange(() => { changes++; });
    const walk = setInterval(() => all.forEach((p, i) => p.net.sendPresence(pose(i + 1))), 10);
    a.net.sendPresence({ ...pose(2), emote: 'wave' });
    a.net.sendPresence(pose(2)); // must not swallow the emote
    await until('the wave', () => b.net.presence.get(a.net.sim.me)?.emote === 'wave');
    await until('presence', () => all.every((p) => p.net.presence.size === 2));
    expect(host.net.presence.get(b.net.sim.me)).toMatchObject({ x: 3, moving: true, mode: 'walk' });
    expect(b.net.presence.get(LOCAL_PLAYER)).toMatchObject({ x: 1 });
    expect(b.net.presence.has(b.net.sim.me)).toBe(false);
    expect(changes).toBeGreaterThan(0);
    await until('ping', () => all.every((p) => p.net.pingMs > 5 && p.net.pingMs < 500));
    clearInterval(walk);
    a.line.cut(true);
    await until('removed', () => !b.net.presence.has(a.net.sim.me) && !host.net.presence.has(a.net.sim.me));
  });

  it('plays on in hidden tabs, where no frames are drawn', async () => {
    const { host, guests } = await party(1, { frames: false });
    const g = one(guests);
    const t = host.local.state.time, tg = g.local.state.time;
    g.net.sim.dispatch(build(2));
    await until('time passes', () => host.local.state.time > t + 2 && g.local.state.time > tg + 2);
    expect(g.local.state.machines.size).toBe(1);
    await agree(host, g, 3);
  });

  it('sends the new world when the host loads another save', async () => {
    const { host, guests } = await party(2);
    const other = createFakeSim(1234);
    other.dispatch(build(1)); other.dispatch(build(2)); other.dispatch(build(3));
    expect(host.net.sim.load(other.save())).toBe(true);
    await until('all there', () => [host, ...guests].every((p) => p.local.state.machines.size === 3 && online(p).length === 3));
    host.net.sim.reset();
    await until('reset', () => [host, ...guests].every((p) => p.local.state.machines.size === 0 && online(p).length === 3));
    for (const p of [host, ...guests]) p.history.clear(); // time started over
    await agree(host, one(guests), 3);
  });
});
