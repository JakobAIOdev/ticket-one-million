/**
 * Co-op networking: deterministic lockstep over the relay (server/relay.ts).
 *
 *   const net = createNet(localSim);
 *   net.sim            one Sim for the whole app lifetime. Give THIS object to every module, never localSim.
 *   net.advance(dt)    once per frame; runs the ticks and returns the interpolation alpha.
 *
 * SAVING. Joining somebody replaces the content of the simulation by the host's world, so the app has to look at
 * `net.world` before it writes its solo slot:
 *   - world 'own'      autosave as usual (also while hosting one's own world).
 *   - world 'guest'    do NOT write sim.save() to the solo slot. net.ownSave() is the player's own game, unchanged
 *                      since the moment of joining, and may be written at any time.
 *   net.leave()        ends the session and, coming from a guest world, brings the own game back.
 *   net.adoptWorld()   the player explicitly wants to keep the guest world: it becomes the own one. The previous own
 *                      save is forgotten, so write net.ownSave() somewhere first if it should survive.
 * If the host disappears, status becomes 'offline' with error 'hostLeft', world stays 'guest' and the game simply
 * goes on locally until leave(), adoptWorld() or another host()/join(). A failed join changes nothing.
 *
 * PLAYERS. A host keeps the player it already is (normally LOCAL_PLAYER). Guests get an id that belongs to their
 * browser and the room, further tabs of the same browser "<id>-2" and so on. sim.me therefore changes when a session
 * starts or ends. Former guests stay in the world as offline players; opening a room removes those of earlier rooms.
 *
 * HOW IT WORKS. The host collects commands, assigns them to ticks and broadcasts the ticks. Everybody, the host
 * included, executes the same ticks. A joining player gets sim.save() taken after some tick and all ticks after it.
 * Checksums are compared every 40 ticks (2 s); whoever deviates gets a new snapshot.
 */
import { LOCAL_PLAYER, MAX_PLAYERS, SIM_DT } from '../shared/types';
import type {
  Command, CommandResult, EmoteId, NetError, NetSession, NetStatus, PlayerId, Presence, Sim,
} from '../shared/types';
import { idFromKey, loadKey, randomHex, roomKey, type StorageLike } from './identity';
import { Link, relayUrl, type SocketFactory, type SocketLike } from './link';
import { Playback, type TickData } from './playback';
import {
  LIMITS, PROTOCOL_VERSION, cleanName, encodeTicks, normalizeLocal, packPresence, parseGuestMsg, parseHostMsg,
  type GuestMsg, type HostMsg, type TickCommand,
} from './protocol';
import { Bucket, RELAY_PROTOCOL, normalizeRoom, type RelayControl, type RelayError, type RelayHello } from './wire';

export type { SocketFactory, SocketLike, StorageLike };

export interface NetExtras {
  /** Whose world is loaded. Only 'own' may be autosaved into the solo slot. */
  readonly world: 'own' | 'guest';
  /** The player's own game as JSON: the live one, or the one set aside while in a guest world. */
  ownSave(): string;
  /** Turns the current guest world into the own one (and leaves the session if still connected). false if there is none. */
  adoptWorld(): boolean;
  /** How often adoptWorld() succeeded; tells a kept guest world from the own one coming back. */
  readonly adoptions: number;
}
export type Net = NetSession & NetExtras;

export interface Timings {
  /** Until the relay answers, and until the first snapshot is loaded. */
  connectMs: number; joinMs: number;
  /** First retry delay (doubles up to 5 s) and when to give up. */
  retryMs: number; giveUpMs: number;
  /** A guest whose connection broke stays in the world for this long (clock time). */
  leaveGraceMs: number;
  /** First pause between two repair snapshots for the same guest (doubles up to 30 s, clock time). */
  resyncMs: number;
}
export interface NetOptions {
  socket?: SocketFactory;
  /** Monotonic milliseconds. */
  clock?: () => number;
  storage?: StorageLike | null;
  /** Compared between host and guests; default: protocol version and state.version. */
  version?: string;
  timings?: Partial<Timings>;
}
const TIMINGS: Timings = { connectMs: 6000, joinMs: 20_000, retryMs: 500, giveUpMs: 45_000, leaveGraceMs: 8000, resyncMs: 1000 };

const TICK_MS = SIM_DT * 1000;
const SOLO_MAX_TICKS = 10;
const HOST_MAX_TICKS = 40; // a throttled background tab wakes once per second
const CPU_BUDGET_MS = 100;
const BATCH_TICKS = 2;
const COMMANDS_PER_TICK = 100;
const CHECK_EVERY = 40;
const PRESENCE_MS = 66;
const PING_MS = 2000;
const PUMP_MS = 50;
const PUMP_IDLE_MS = 120; // frames missing for this long: the tab is hidden
const MAX_STRIKES = 20;
/** Whoever has not introduced himself by then only occupies a seat. */
const HELLO_MS = 15_000;
/** The sim refuses new players beyond this many records, offline ones included. */
const MAX_RECORDS = 64;
/** Commands per second and guest. The guest limits itself a little lower, so honest players never lose one. */
const HOST_CMD = [40, 120] as const;
const GUEST_CMD = [30, 90] as const;

type Fail = { ok: false; reason: 'invalid' | 'blocked' };
const INVALID: Fail = { ok: false, reason: 'invalid' };
const BLOCKED: Fail = { ok: false, reason: 'blocked' };

interface Outgoing { id: number; json: string; parts: number; sent: number; acked: number }
/** A player as the host sees them; outlives the connection by the grace period. */
interface Guest {
  id: PlayerId; key: string; inst: string; name: string; color: number;
  conn: number | null;
  goneAt: number;
  /** The join command has been executed. */
  joined: boolean;
  wantSnap: boolean; snapAt: number; snapPause: number; lastSnap: number;
  out: Outgoing | null;
}
interface Conn { guest: Guest | null; at: number; strikes: number; cmds: Bucket; hellos: Bucket }
interface HostState {
  kind: 'host';
  link: Link | null;
  room: string; token: string;
  tick: number; acc: number;
  queue: [PlayerId, Command][];
  batchFrom: number; batchTicks: number; batchCmds: TickCommand[]; batchSums: [number, number][];
  guests: Map<PlayerId, Guest>;
  conns: Map<number, Conn>;
  snapId: number;
  /** Own presence, and whose presence has to go out. */
  mine: Presence | null;
  dirty: Set<PlayerId>;
  presenceOutAt: number;
}
interface Incoming { id: number; tick: number; len: number; parts: number; chunks: string[]; size: number; me: PlayerId }
interface GuestState {
  kind: 'guest';
  link: Link | null;
  room: string;
  /** A snapshot has been loaded at some point / and we have every tick since. */
  loaded: boolean; synced: boolean;
  id: PlayerId | null;
  play: Playback;
  snap: Incoming | null;
  askedAt: number; // last request for a snapshot, 0 = none open
  badLoads: number;
  cmds: Bucket;
}
interface Pending { resolve(): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }

const socketFromGlobal: SocketFactory = (url) => new WebSocket(url) as unknown as SocketLike;
function defaultStorage(): StorageLike | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

export function createNet(local: Sim, options: NetOptions = {}): Net {
  const makeSocket = options.socket ?? socketFromGlobal;
  const now = options.clock ?? (() => performance.now());
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const T: Timings = { ...TIMINGS, ...options.timings };
  const version = options.version ?? `${PROTOCOL_VERSION}.${local.state.version}`;
  const inst = randomHex(8);
  let key = '';
  const myKey = (): string => (key ||= loadKey(storage));

  let status: NetStatus = 'offline';
  let error: NetError | null = null;
  let room: string | null = null;
  let ping = 0;
  let me: PlayerId = LOCAL_PLAYER;
  let world: 'own' | 'guest' = 'own';
  let stash: string | null = null;
  let adoptions = 0;
  let session: HostState | GuestState | null = null;
  let pending: Pending | null = null;
  let profile = { name: 'Player', color: 0xffffff };
  let url = '';

  let soloAcc = 0;
  let alpha = 0;
  let lastFrame = -Infinity;
  let lastDrive = 0;
  let driving = false;
  let pump: ReturnType<typeof setInterval> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let retryDelay = 0; // 0 = connection is fine
  let retrySince = 0;
  let pingAt = 0;
  let presenceNext: Presence | null = null;
  let emoteHold: EmoteId | null = null;
  let presenceLast = '';
  let presenceAt = 0;
  let presenceSentAt = 0;
  const presence = new Map<PlayerId, Presence>();
  const listeners = new Set<() => void>();
  let reported = false;

  // ---------- small helpers ----------
  function notify(): void {
    for (const fn of [...listeners]) { try { fn(); } catch (e) { console.error(e); } }
  }
  function set(s: NetStatus, e: NetError | null): void {
    if (s === status && e === error) return;
    status = s; error = e;
    notify();
  }
  /** One broken command or tick must not end the session; it breaks identically for everybody. */
  function guarded<R>(fn: () => R): R | null {
    try { return fn(); } catch (e) {
      if (!reported) { reported = true; console.error('Simulation error in co-op, continuing:', e); }
      return null;
    }
  }
  const applySafe = (cmd: Command, id: PlayerId): void => { guarded(() => local.apply(cmd, id)); };
  function toHost(link: Link | null, m: object): void { link?.send(`m${JSON.stringify(m)}`); }
  function dropPresence(id: PlayerId): void { if (presence.delete(id)) notify(); }
  function clearPresence(): void { if (presence.size) { presence.clear(); notify(); } }
  function settle(err: NetError | null): void {
    const p = pending;
    pending = null;
    if (!p) return;
    clearTimeout(p.timer);
    if (err) p.reject(new Error(err)); else p.resolve();
  }
  function setProfile(name: string, color: number): void {
    profile = { name: cleanName(name) || 'Player', color: Number.isFinite(color) ? Math.trunc(color) & 0xffffff : 0xffffff };
  }
  const joinCommand = (): Command => ({ type: 'join', ...profile });
  function othersLeave(keep?: { has(id: PlayerId): boolean }): void {
    for (const p of [...local.state.players.values()]) if (p.online && p.id !== me && !keep?.has(p.id)) applySafe({ type: 'leave' }, p.id);
  }

  /**
   * Removes the records of everybody who is offline. Guests of earlier rooms can never come back (their id belonged to
   * the room), and without this a world would refuse all new guests one day. Works on the save, the sim has no command for it.
   */
  function forgetOffline(): boolean {
    const gone = new Set<unknown>();
    for (const p of [...local.state.players.values()]) {
      if (p.online || p.id === me || p.id === LOCAL_PLAYER) continue;
      gone.add(p.id);
      if (!p.carry.length) continue;
      // Goods in their hands leave the books the regular way.
      applySafe({ type: 'join', name: p.name || 'Player', color: p.color }, p.id);
      applySafe({ type: 'dropCarry' }, p.id);
      applySafe({ type: 'leave' }, p.id);
    }
    if (!gone.size) return false;
    return guarded(() => {
      const o = JSON.parse(local.save()) as Record<string, unknown>;
      for (const k of ['players', 'clocks']) {
        const list = o[k];
        if (Array.isArray(list)) o[k] = (list as unknown[][]).filter((e) => !gone.has(e[0]));
      }
      return local.load(JSON.stringify(o));
    }) === true;
  }

  // ---------- time ----------
  /** Ticks belong to the session (host, or guest with a loaded world) instead of to the solo loop. */
  const inLockstep = (): boolean => session !== null && (session.kind === 'host' ? !pending : session.loaded);

  /** Runs whatever is due. Called from advance(), from the pump and after network messages in hidden tabs. */
  function drive(): void {
    if (driving) return;
    driving = true;
    try {
      const t = now();
      const elapsed = Math.max(0, t - lastDrive);
      lastDrive = t;
      const outOfTime = (): boolean => now() - t > CPU_BUDGET_MS;
      if (session?.kind === 'host') driveHost(session, elapsed, outOfTime);
      else if (session?.synced) {
        const s = session;
        alpha = s.play.play(elapsed, t, (d) => execTick(s, d), outOfTime);
      } // else interrupted: hold the picture until the new snapshot is here
      housekeeping(t);
    } finally { driving = false; }
  }
  function wake(): void {
    if (inLockstep() && now() - lastFrame > PUMP_IDLE_MS && now() - lastDrive >= TICK_MS) drive();
  }
  function startPump(): void {
    lastDrive = now();
    pump ??= setInterval(() => {
      session?.link?.check();
      if (!inLockstep()) housekeeping(now());
      else if (now() - lastFrame > PUMP_IDLE_MS) drive();
    }, PUMP_MS);
  }
  function stopSession(): void {
    clearInterval(pump); pump = undefined;
    clearTimeout(retry); retry = undefined;
    retryDelay = 0;
    session?.link?.close();
    session = null;
    room = null;
    ping = 0;
    soloAcc = 0;
    presenceNext = null; emoteHold = null; presenceLast = '';
    clearPresence();
  }

  function housekeeping(t: number): void {
    const s = session;
    if (!s) return;
    if (t - pingAt > PING_MS) {
      pingAt = t;
      const n = Math.max(0, Math.round(t));
      if (s.kind === 'host') s.link?.send(`p${n}`);
      else if (status === 'joined') toHost(s.link, { t: 'ping', n });
    }
    if (presenceNext && t - presenceAt >= PRESENCE_MS) {
      const packed = packPresence(presenceNext);
      const text = JSON.stringify(packed);
      // Someone standing still costs one message per second.
      if (text !== presenceLast || t - presenceSentAt > 1000) {
        presenceLast = text; presenceSentAt = presenceAt = t;
        if (s.kind === 'host') { s.mine = presenceNext; s.dirty.add(me); } else toHost(s.link, { t: 'p', p: packed });
      }
      presenceNext = null; emoteHold = null;
    }
    if (s.kind === 'host') hostHousekeeping(s, t);
    else if (s.askedAt && t - s.askedAt > 10_000 && s.link) askSnapshot(s, s.synced ? 'rs' : 'hi');
  }

  function gotPing(sentAt: number): void {
    const rtt = now() - sentAt;
    if (rtt >= -1 && rtt < 60_000) ping = ping ? ping * 0.7 + Math.max(0, rtt) * 0.3 : Math.max(0, rtt);
  }

  // ---------- connecting ----------
  function connect(s: HostState | GuestState, hello: RelayHello): void {
    const current = (): boolean => session === s && s.link === link;
    const link: Link = new Link(makeSocket, url, hello, {
      control: (c) => { if (current()) { if (s.kind === 'host') hostControl(s, c); else guestControl(s, c); } },
      message: (conn, text) => {
        if (!current()) return;
        if (s.kind === 'host') { if (conn !== null) hostMessage(s, conn, text); } else if (conn === null) guestMessage(s, text);
      },
      down: () => { if (current()) lost(s); },
      wake: () => { if (current()) wake(); },
      echo: (n) => { if (current()) gotPing(n); },
    }, now, T.connectMs);
    s.link = link;
  }

  /** The connection is gone, or an attempt to restore it failed. */
  function lost(s: HostState | GuestState): void {
    s.link?.close();
    s.link = null;
    if (pending) return failStart('unreachable');
    if (!retryDelay) { retryDelay = T.retryMs; retrySince = Date.now(); }
    if (Date.now() - retrySince > T.giveUpMs) return s.kind === 'host' ? endHosting('unreachable') : endGuest('unreachable');
    if (s.kind === 'guest') interrupted(s);
    clearTimeout(retry);
    retry = setTimeout(() => {
      if (session !== s) return;
      connect(s, s.kind === 'host'
        ? { t: 'resume', r: RELAY_PROTOCOL, room: s.room, token: s.token }
        : { t: 'join', r: RELAY_PROTOCOL, v: version, room: s.room });
    }, retryDelay * (0.75 + Math.random() * 0.5)); // spread, so that not everybody returns at once
    retryDelay = Math.min(5000, retryDelay * 2);
    set('reconnecting', null);
  }

  /** host() or join() did not work out. The loaded world and its player were never touched. */
  function failStart(e: NetError): void {
    stopSession();
    set('error', e);
    settle(e);
  }

  function begin(relay: string, name: string, color: number, create: () => HostState | GuestState | null): Promise<void> {
    endSession();
    setProfile(name, color);
    set('connecting', null);
    return new Promise((resolve, reject) => {
      pending = { resolve, reject, timer: setTimeout(() => failStart('unreachable'), T.joinMs) };
      const target = relayUrl(relay);
      if (!target) return failStart('unreachable');
      const s = create();
      if (!s) return failStart('roomNotFound');
      url = target;
      session = s;
      startPump();
      connect(s, s.kind === 'host'
        ? { t: 'host', r: RELAY_PROTOCOL, v: version }
        : { t: 'join', r: RELAY_PROTOCOL, v: version, room: s.room });
    });
  }

  const relayError = (e: RelayError): NetError => (e === 'throttled' || e === 'kicked' ? 'unreachable' : e);

  // ---------- host ----------
  const newHost = (): HostState => ({
    kind: 'host', link: null, room: '', token: '', tick: 0, acc: 0, queue: [],
    batchFrom: 1, batchTicks: 0, batchCmds: [], batchSums: [],
    guests: new Map(), conns: new Map(), snapId: 0, mine: null, dirty: new Set(), presenceOutAt: 0,
  });
  const newConn = (): Conn => ({
    guest: null, at: now(), strikes: 0, cmds: new Bucket(HOST_CMD[0], HOST_CMD[1], now()), hellos: new Bucket(0.5, 4, now()),
  });

  function hostControl(s: HostState, c: RelayControl): void {
    switch (c.t) {
      case 'hosted':
        s.room = room = c.room;
        s.token = c.token;
        retryDelay = 0;
        if (pending) {
          othersLeave();
          forgetOffline();
          s.queue.push([me, joinCommand()]);
          lastDrive = now();
        }
        // After an interruption the guests introduce themselves again; who does not is given the grace period.
        s.conns = new Map(c.conns.map((n) => [n, newConn()]));
        for (const g of s.guests.values()) { g.conn = null; g.out = null; g.goneAt = now(); }
        settle(null);
        set('hosting', null);
        break;
      case 'open': s.conns.set(c.c, newConn()); break;
      case 'close': {
        const g = s.conns.get(c.c)?.guest;
        s.conns.delete(c.c);
        if (g && g.conn === c.c) guestGone(s, g, c.clean);
        break;
      }
      case 'err':
        if (pending) failStart(relayError(c.e));
        else endHosting('unreachable'); // the room did not survive the interruption
        break;
      case 'end': endHosting('unreachable'); break;
      default: break;
    }
  }

  function guestGone(s: HostState, g: Guest, forGood: boolean): void {
    g.conn = null;
    g.out = null;
    g.wantSnap = false;
    g.goneAt = now();
    s.dirty.delete(g.id);
    dropPresence(g.id);
    s.link?.send(`b${JSON.stringify({ t: 'gone', id: g.id })}`);
    if (forGood) removeGuest(s, g);
  }
  function removeGuest(s: HostState, g: Guest): void {
    s.guests.delete(g.id);
    s.queue.push([g.id, { type: 'leave' }]);
    dropPresence(g.id);
  }

  function hostMessage(s: HostState, n: number, text: string): void {
    const c = s.conns.get(n);
    if (!c) return;
    const m = parseGuestMsg(text);
    if (!m) {
      if (++c.strikes >= MAX_STRIKES) s.link?.send(`k${n}:abuse`);
      return;
    }
    if (m.t === 'hi') { if (c.hellos.take(now())) greet(s, n, c, m); return; }
    if (m.t === 'ping') { s.link?.send(`d${n}:${JSON.stringify({ t: 'pong', n: m.n })}`); return; }
    const g = c.guest;
    if (!g || g.conn !== n) return; // not introduced, or replaced by a newer connection
    switch (m.t) {
      case 'c':
        // A new shift clears the world of everybody, so that decision stays with the host.
        for (const cmd of m.c) if (cmd.type !== 'newShift' && c.cmds.take(now()) && s.queue.length < 2000) s.queue.push([g.id, cmd]);
        break;
      case 'p': {
        const old = presence.get(g.id);
        // Not passed on yet: a short emote must not be overwritten before anybody saw it.
        if (old?.emote && !m.p.emote && s.dirty.has(g.id)) m.p.emote = old.emote;
        presence.set(g.id, m.p);
        s.dirty.add(g.id);
        if (!old) notify();
        break;
      }
      case 'a':
        if (g.out && g.out.id === m.s && m.i < g.out.sent) { g.out.acked = Math.max(g.out.acked, m.i + 1); sendChunks(s, g); }
        break;
      case 'rs': g.wantSnap = true; break;
      case 'bye': c.guest = null; guestGone(s, g, true); break;
    }
  }

  /** The id follows from the secret, so there is nothing a guest could claim. Only the tab suffix is negotiable. */
  function greet(s: HostState, n: number, c: Conn, m: Extract<GuestMsg, { t: 'hi' }>): void {
    const base = idFromKey(m.key);
    const slots = [base, ...[2, 3, 4, 5, 6, 7, 8].map((i) => `${base}-${i}`)].filter((x) => x !== me);
    const id = slots.find((x) => { const o = s.guests.get(x); return o?.inst === m.inst && o.key === m.key; })
      ?? slots.find((x) => x === m.want && !s.guests.has(x))
      ?? slots.find((x) => !s.guests.has(x));
    if (!id) { s.link?.send(`k${n}:roomFull`); return; }
    let g = s.guests.get(id);
    if (!g) {
      g = {
        id, key: m.key, inst: m.inst, name: '', color: 0, conn: null, goneAt: 0, joined: false,
        wantSnap: false, snapAt: 0, snapPause: 0, lastSnap: -Infinity, out: null,
      };
      s.guests.set(id, g);
    }
    if (g.conn !== null && g.conn !== n) s.link?.send(`k${g.conn}:replaced`);
    if (c.guest && c.guest !== g) removeGuest(s, c.guest);
    c.guest = g;
    Object.assign(g, { conn: n, name: m.name, color: m.color, joined: false, wantSnap: true, out: null });
    s.queue.push([id, { type: 'join', name: m.name, color: m.color }]);
  }

  function driveHost(s: HostState, elapsed: number, outOfTime: () => boolean): void {
    s.acc += elapsed / TICK_MS;
    let left = HOST_MAX_TICKS;
    while (s.acc >= 1 && left-- > 0 && !outOfTime()) { s.acc -= 1; hostTick(s); }
    if (s.acc >= 1) s.acc %= 1; // too far behind: the world loses this time instead of never catching up
    alpha = s.acc;
    if (s.batchTicks >= BATCH_TICKS || s.batchCmds.length) flush(s);
  }

  function hostTick(s: HostState): void {
    const cmds = s.queue.splice(0, COMMANDS_PER_TICK);
    if (s.batchCmds.length + cmds.length > LIMITS.commandsPerBatch) flush(s);
    const n = ++s.tick;
    let crowded = false;
    for (const [id, cmd] of cmds) {
      applySafe(cmd, id);
      s.batchCmds.push([s.batchTicks, id, cmd]);
      const g = cmd.type === 'join' ? s.guests.get(id) : undefined;
      if (g) {
        g.joined = local.state.players.has(id);
        if (!g.joined && local.state.players.size >= MAX_RECORDS) crowded = true;
        else if (!g.joined && g.conn !== null) s.link?.send(`k${g.conn}:roomFull`);
      }
    }
    guarded(() => local.tick(SIM_DT));
    if (crowded && forgetOffline()) reseat(s);
    s.batchTicks++;
    if (n % CHECK_EVERY === 0) s.batchSums.push([n, guarded(() => local.checksum()) ?? 0]);

    let json: string | null = null;
    const t = now();
    for (const g of s.guests.values()) {
      if (!g.wantSnap || !g.joined || g.conn === null || t < g.snapAt || !s.link) continue;
      flush(s); // everything up to n goes out before the snapshot of n
      json ??= local.save();
      startSnapshot(s, g, json, t);
    }
  }

  function flush(s: HostState): void {
    if (s.batchTicks) s.link?.send(`b${encodeTicks(s.batchFrom, s.batchTicks, s.batchCmds, s.batchSums)}`);
    s.batchFrom = s.tick + 1;
    s.batchTicks = 0;
    s.batchCmds = [];
    s.batchSums = [];
  }

  function startSnapshot(s: HostState, g: Guest, json: string, t: number): void {
    g.wantSnap = false;
    if (json.length > LIMITS.snapshot) { console.error('World too large to share'); return; }
    // A guest that needs one repair after the other gets them ever more rarely.
    g.snapPause = t - g.lastSnap > 60_000 ? T.resyncMs : Math.min(30_000, g.snapPause * 2);
    g.lastSnap = t;
    g.snapAt = t + g.snapPause;
    g.out = { id: ++s.snapId, json, parts: Math.ceil(json.length / LIMITS.chunk), sent: 0, acked: 0 };
    const head: HostMsg = { t: 'snap', s: g.out.id, n: s.tick, len: json.length, parts: g.out.parts, me: g.id };
    s.link?.send(`d${g.conn}:${JSON.stringify(head)}`);
    sendChunks(s, g);
    for (const id of presence.keys()) s.dirty.add(id);
    s.dirty.add(me);
  }
  /** Paced by acknowledgements, so that ticks keep flowing in between on slow lines. */
  function sendChunks(s: HostState, g: Guest): void {
    const o = g.out;
    if (!o || g.conn === null) return;
    while (o.sent < o.parts && o.sent - o.acked < LIMITS.window) {
      const d = o.json.slice(o.sent * LIMITS.chunk, (o.sent + 1) * LIMITS.chunk);
      const part: HostMsg = { t: 'sc', s: o.id, i: o.sent++, d };
      s.link?.send(`d${g.conn}:${JSON.stringify(part)}`);
    }
    if (o.acked >= o.parts) g.out = null;
  }

  function hostHousekeeping(s: HostState, t: number): void {
    if (status === 'hosting') {
      for (const g of [...s.guests.values()]) if (g.conn === null && t - g.goneAt > T.leaveGraceMs) removeGuest(s, g);
      for (const [n, c] of s.conns) if (!c.guest && t - c.at > HELLO_MS) { c.at = t; s.link?.send(`k${n}:silent`); }
    }
    if (!s.dirty.size || t - s.presenceOutAt < PRESENCE_MS) return;
    s.presenceOutAt = t;
    const l: unknown[] = [];
    for (const id of s.dirty) {
      const p = id === me ? s.mine : presence.get(id);
      if (p && l.length < MAX_PLAYERS) l.push([id, packPresence(p)]);
    }
    s.dirty.clear();
    if (l.length && s.conns.size) s.link?.send(`b${JSON.stringify({ t: 'P', l })}`);
  }

  function endHosting(e: NetError | null): void {
    stopSession();
    othersLeave();
    set('offline', e);
  }

  /** The app loaded or reset the world while hosting: put the present players into it and send it to everybody. */
  function reseat(s: HostState): void {
    othersLeave(s.guests);
    s.queue.push([me, joinCommand()]);
    for (const g of s.guests.values()) {
      Object.assign(g, { joined: false, wantSnap: g.conn !== null, out: null, snapAt: 0 });
      s.queue.push([g.id, { type: 'join', name: g.name, color: g.color }]);
    }
  }

  // ---------- guest ----------
  const newGuest = (code: string): GuestState => ({
    kind: 'guest', link: null, room: code, loaded: false, synced: false, id: null, play: new Playback(),
    snap: null, askedAt: 0, badLoads: 0, cmds: new Bucket(GUEST_CMD[0], GUEST_CMD[1], now()),
  });

  /** Ticks are missing from here on; nothing to do until the host answers again. */
  function interrupted(s: GuestState): void {
    s.synced = false;
    s.snap = null;
    s.askedAt = 0;
    clearPresence();
  }

  function guestControl(s: GuestState, c: RelayControl): void {
    switch (c.t) {
      case 'joined': case 'back': askSnapshot(s, 'hi'); break;
      case 'away':
        interrupted(s);
        if (s.loaded) set('reconnecting', null);
        break;
      case 'end':
        if (pending) failStart('hostLeft'); else endGuest('hostLeft');
        break;
      case 'err':
        if (pending) failStart(relayError(c.e));
        // After an interruption our old connection may still occupy the seat for a moment.
        else if (c.e === 'roomFull' || c.e === 'throttled') lost(s);
        else endGuest(c.e === 'versionMismatch' ? c.e : 'hostLeft');
        break;
      default: break;
    }
  }

  /** 'hi' introduces us and starts over, 'rs' only repairs while the game goes on. */
  function askSnapshot(s: GuestState, how: 'hi' | 'rs'): void {
    if (how === 'hi') interrupted(s);
    s.askedAt = now();
    toHost(s.link, how === 'rs' ? { t: 'rs' } : { t: 'hi', key: roomKey(myKey(), s.room), inst, ...profile, ...(s.id ? { want: s.id } : null) });
  }

  function guestMessage(s: GuestState, text: string): void {
    const m = parseHostMsg(text);
    if (!m) return;
    switch (m.t) {
      case 'k':
        if (!s.synced && !s.snap) return; // broadcast from before our snapshot
        if (!s.play.push(m, now()) && !s.askedAt) { interrupted(s); askSnapshot(s, 'rs'); }
        break;
      case 'snap':
        if (!m.me.startsWith(idFromKey(roomKey(myKey(), s.room)))) return;
        s.snap = { id: m.s, tick: m.n, len: m.len, parts: m.parts, chunks: [], size: 0, me: m.me };
        s.askedAt = now();
        if (s.synced && m.n <= s.play.received) s.play.keepAfter = m.n;
        else { s.synced = false; s.play.restart(m.n); }
        break;
      case 'sc': {
        const i = s.snap;
        if (!i || i.id !== m.s || m.i !== i.chunks.length) return;
        i.size += m.d.length;
        if (i.size > i.len) { s.snap = null; return; }
        i.chunks.push(m.d);
        s.askedAt = now(); // still arriving
        toHost(s.link, { t: 'a', s: i.id, i: m.i });
        if (i.chunks.length === i.parts && i.size === i.len) loadSnapshot(s, i);
        break;
      }
      case 'P': {
        if (!s.synced) return;
        let added = false;
        for (const [id, p] of m.l) {
          if (id === me || (!presence.has(id) && presence.size >= MAX_PLAYERS)) continue;
          added ||= !presence.has(id);
          presence.set(id, p);
        }
        if (added) notify();
        break;
      }
      case 'gone': dropPresence(m.id); break;
      case 'pong': gotPing(m.n); break;
    }
  }

  function loadSnapshot(s: GuestState, i: Incoming): void {
    s.snap = null;
    const before = { me, world, stash };
    const backup = local.save();
    if (world === 'own') stash = backup;
    // Set first: listeners of the sim's 'loaded' event must neither autosave this world nor look for the old player.
    world = 'guest';
    me = i.me;
    const ok = guarded(() => local.load(i.chunks.join(''))) === true && local.state.players.has(i.me);
    if (!ok) {
      me = before.me;
      guarded(() => local.load(backup));
      world = before.world;
      stash = before.stash;
      if (pending) return failStart('versionMismatch');
      if (++s.badLoads >= 3) return endGuest('versionMismatch');
      interrupted(s);
      return askSnapshot(s, 'rs');
    }
    // After a repair, return to the moment we were at, so that nothing visibly jumps back.
    const position = s.synced ? s.play.current : i.tick;
    s.play.rewind(i.tick);
    s.id = i.me;
    s.loaded = s.synced = true;
    s.askedAt = 0;
    s.badLoads = 0;
    retryDelay = 0;
    room = s.room;
    presenceLast = '';
    while (s.play.current < position) { const d = s.play.next(); if (!d) break; execTick(s, d); }
    if (status !== 'joined') lastDrive = now();
    settle(null);
    set('joined', null);
  }

  function execTick(s: GuestState, d: TickData): void {
    for (const [id, cmd] of d.cmds) {
      applySafe(cmd, id);
      if (cmd.type === 'leave') dropPresence(id);
    }
    guarded(() => local.tick(SIM_DT));
    if (d.sum !== null && !s.askedAt && (guarded(() => local.checksum()) ?? 0) !== d.sum) askSnapshot(s, 'rs');
  }

  /** The guest world stays and goes on as a local game with the same player. */
  function endGuest(e: NetError | null): void {
    const s = session;
    if (s?.kind === 'guest' && s.synced) {
      s.askedAt = 1; // no more repairs
      for (let i = 0; i < 200; i++) { const d = s.play.next(); if (!d) break; execTick(s, d); }
    }
    stopSession();
    othersLeave();
    set('offline', e);
  }

  // ---------- both ----------
  function sayGoodbye(): void {
    if (session?.kind === 'host') session.link?.send('x');
    else if (session) toHost(session.link, { t: 'bye' });
  }
  /** Ends whatever is running and keeps the loaded world. A start still under way is rejected as 'unreachable'. */
  function endSession(): void {
    sayGoodbye();
    if (pending) { stopSession(); settle('unreachable'); set('offline', null); }
    else if (session?.kind === 'host') endHosting(null);
    else if (session) endGuest(null);
  }
  if (typeof document !== 'undefined' && typeof addEventListener === 'function') {
    // Closing the page is a decision, not a lost connection: spare the others the grace period.
    addEventListener('pagehide', sayGoodbye);
  }
  local.on('players', notify);

  // ---------- the sim everybody else sees ----------
  function dispatch(cmd: Command): CommandResult {
    const s = session;
    if (!s || !inLockstep()) return world === 'own' ? local.dispatch(cmd) : local.apply(cmd, me);
    const clean = normalizeLocal(cmd); // also refuses join and leave
    if (!clean) return INVALID;
    if (s.kind === 'guest' && (!s.synced || clean.type === 'newShift')) return BLOCKED;
    const result = local.validate(clean, me);
    if (!result.ok) return result;
    if (s.kind === 'host') s.queue.push([me, clean]);
    else if (s.cmds.take(now())) toHost(s.link, { t: 'c', c: [clean] });
    else return BLOCKED;
    return result;
  }
  /** The world was replaced from outside. The player on this machine has to exist in it. */
  function replaced(): void {
    if (session?.kind === 'host' && inLockstep()) return reseat(session);
    // Saved while hosting: the guests of back then are not here, and one of them may hold what everybody needs.
    if (!session || session.kind === 'host') othersLeave();
    if (!local.state.players.has(me)) local.apply(joinCommand(), me);
  }
  if (!session) othersLeave(); // the app loads its save before it creates the net
  const locked = (): boolean => session?.kind === 'guest' && session.loaded;

  const sim: Sim = {
    get state() { return local.state; },
    get me() { return me; },
    dispatch,
    tick: (dt) => { if (!inLockstep()) local.tick(dt); },
    apply: (cmd, id) => (inLockstep() ? INVALID : local.apply(cmd, id)),
    validate: (cmd, id) => local.validate(cmd, id),
    checksum: () => local.checksum(),
    on: (type, fn) => local.on(type, fn),
    canBuild: (def, x, y, dir, ignore) => local.canBuild(def, x, y, dir, ignore),
    costOf: (def) => local.costOf(def),
    levelCost: (uid) => local.levelCost(uid),
    upgradeCost: (id) => local.upgradeCost(id),
    isUnlocked: (def) => local.isUnlocked(def),
    machineAt: (x, y) => local.machineAt(x, y),
    save: () => local.save(),
    /** A guest cannot replace the shared world; the new world of a host is sent to everybody. */
    load(json) {
      if (locked() || !local.load(json)) return false;
      replaced();
      return true;
    },
    reset() {
      if (locked()) return;
      local.reset();
      replaced();
    },
  };

  return {
    sim,
    presence,
    get status() { return status; },
    get error() { return error; },
    get room() { return room; },
    get pingMs() { return ping; },
    get world() { return world; },
    get adoptions() { return adoptions; },
    host: (relay, name, color) => begin(relay, name, color, newHost),
    join: (relay, code, name, color) => begin(relay, name, color, () => {
      const r = normalizeRoom(code);
      return r ? newGuest(r) : null;
    }),
    leave() {
      endSession();
      if (world === 'guest' && stash !== null) {
        const own = stash;
        const guestMe = me;
        me = LOCAL_PLAYER;
        // Should this ever fail, world stays 'guest': the own slot is not overwritten and ownSave() still has it.
        if (guarded(() => local.load(own)) === true) { world = 'own'; stash = null; replaced(); } else me = guestMe;
      }
      status = 'offline'; error = null;
      notify();
    },
    ownSave: () => stash ?? local.save(),
    adoptWorld() {
      if (world !== 'guest') return false;
      endSession();
      // Solo games are played as LOCAL_PLAYER. That seat belonged to the host; take it over, with our own load.
      const old = me;
      if (old !== LOCAL_PLAYER) {
        applySafe(joinCommand(), LOCAL_PLAYER);
        applySafe({ type: 'dropCarry' }, LOCAL_PLAYER);
        applySafe({ type: 'give', to: LOCAL_PLAYER, max: LIMITS.amount }, old);
        applySafe({ type: 'leave' }, old);
        me = LOCAL_PLAYER;
      }
      world = 'own';
      stash = null;
      adoptions++;
      status = 'offline'; error = null;
      notify();
      return true;
    },
    sendPresence(p) {
      if (!inLockstep() || (session?.kind === 'guest' && !session.synced)) return;
      // Called more often than we send: an emote must not get lost in between.
      emoteHold = p.emote ?? emoteHold;
      presenceNext = { ...p, emote: emoteHold };
    },
    onChange(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    advance(dt) {
      if (inLockstep()) { lastFrame = now(); drive(); return Math.min(1, alpha); }
      if (Number.isFinite(dt) && dt > 0) soloAcc += dt / SIM_DT;
      let left = SOLO_MAX_TICKS;
      // The tiny tolerance keeps advance(SIM_DT) at exactly one tick despite rounding.
      while (soloAcc >= 1 - 1e-9 && left-- > 0) { soloAcc = Math.max(0, soloAcc - 1); local.tick(SIM_DT); }
      if (soloAcc >= 1) soloAcc %= 1;
      return Math.min(1, soloAcc);
    },
  };
}
