/**
 * Co-op relay: forwards text frames between one host and up to seven guests per room (envelope: src/net/wire.ts).
 * It knows no game rules, stores nothing, logs no player data and treats every byte as hostile.
 *
 *   npm run relay              port 8790
 *   PORT=9000 npm run relay
 *   TRUST_PROXY=1              behind a reverse proxy: per-address limits use the last X-Forwarded-For entry
 */
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import { isIPv6, type AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import {
  Bucket, DEFAULT_PORT, GUEST_FRAME, HELLO_FRAME, HOST_FRAME, RELAY_PROTOCOL, isConn, parseHello,
} from '../src/net/wire';
import type { RelayControl, RelayError } from '../src/net/wire';

export interface RelayOptions {
  /** 0 picks a free port. */
  port: number;
  maxPlayers: number;
  maxRooms: number;
  maxConnections: number;
  maxPerIp: number;
  /** New connections per address. */
  connectRate: number; connectBurst: number;
  /** Failed room codes per address. */
  guessRate: number; guessBurst: number;
  guestMsgRate: number; guestMsgBurst: number; guestByteRate: number; guestByteBurst: number;
  hostMsgRate: number; hostMsgBurst: number; hostByteRate: number; hostByteBurst: number;
  helloTimeoutMs: number;
  heartbeatMs: number;
  /** A peer that answers no ping for this long is dropped. */
  deadMs: number;
  /** How long a room waits for its host to come back. */
  hostGraceMs: number;
  /** Unsent bytes per client before it is dropped as too slow. */
  maxBuffered: number;
  trustProxy: boolean;
}

export const RELAY_DEFAULTS: RelayOptions = {
  port: DEFAULT_PORT,
  maxPlayers: 8, maxRooms: 500, maxConnections: 1000, maxPerIp: 16,
  connectRate: 1, connectBurst: 40,
  guessRate: 0.2, guessBurst: 10,
  guestMsgRate: 60, guestMsgBurst: 240, guestByteRate: 32 * 1024, guestByteBurst: 128 * 1024,
  hostMsgRate: 250, hostMsgBurst: 2000, hostByteRate: 8 * 1024 * 1024, hostByteBurst: 32 * 1024 * 1024,
  helloTimeoutMs: 5000, heartbeatMs: 1000, deadMs: 15_000, hostGraceMs: 30_000,
  maxBuffered: 2 * 1024 * 1024,
  trustProxy: false,
};

export interface Relay {
  readonly port: number;
  stats(): { rooms: number; connections: number };
  close(): Promise<void>;
}

interface Client {
  ws: WebSocket;
  ip: string;
  role: 'new' | 'host' | 'guest';
  room: Room | null;
  /** Relay-assigned number, unique within the room, never reused; 0 for the host. */
  conn: number;
  msgs: Bucket;
  bytes: Bucket;
  lastPong: number;
}
interface Room {
  code: string;
  token: Buffer;
  version: string;
  ip: string;
  host: Client | null;
  guests: Map<number, Client>;
  nextConn: number;
  grace: ReturnType<typeof setTimeout> | undefined;
}
interface IpState { conns: number; rooms: number; connects: Bucket; guesses: Bucket }

// No vowels: codes never spell words. Position decides between letter and digit, so O/0 cannot be mixed up.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const letter = (): string => LETTERS.charAt(randomInt(LETTERS.length));

/** One household or provider customer usually owns a whole IPv6 /64, so that counts as one address. */
export function addressKey(ip: string): string {
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4?.[1]) return v4[1];
  if (!isIPv6(ip)) return 'unknown';
  const [head = '', tail] = (ip.split('%')[0] ?? '').split('::');
  const a = head ? head.split(':') : [];
  const b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...new Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).map((g) => parseInt(g || '0', 16).toString(16)).join(':');
}

export async function startRelay(options: Partial<RelayOptions> = {}): Promise<Relay> {
  const o: RelayOptions = { ...RELAY_DEFAULTS, ...options };
  const rooms = new Map<string, Room>();
  const clients = new Set<Client>();
  const ips = new Map<string, IpState>();
  const now = (): number => performance.now();

  // Timeouts against connections that dribble their HTTP headers or never send any.
  const http = createServer(
    { headersTimeout: o.helloTimeoutMs, requestTimeout: o.helloTimeoutMs, connectionsCheckingInterval: Math.min(1000, o.helloTimeoutMs), maxHeaderSize: 8192 },
    (_req, res) => { res.writeHead(426, { 'content-type': 'text/plain', connection: 'close' }).end('WebSocket relay\n'); },
  );
  http.maxConnections = o.maxConnections + 50;
  const wss = new WebSocketServer({ noServer: true, maxPayload: HOST_FRAME, perMessageDeflate: false, clientTracking: false });

  const ipOf = (req: IncomingMessage): string => {
    const forwarded = o.trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim() : '';
    return addressKey(forwarded || req.socket.remoteAddress || '');
  };
  const ipState = (ip: string): IpState => {
    let s = ips.get(ip);
    if (!s) ips.set(ip, s = { conns: 0, rooms: 0, connects: new Bucket(o.connectRate, o.connectBurst, now()), guesses: new Bucket(o.guessRate, o.guessBurst, now()) });
    return s;
  };

  http.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    const ip = ipOf(req);
    const s = ipState(ip);
    if (clients.size >= o.maxConnections || s.conns >= o.maxPerIp || !s.connects.take(now())) {
      socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => accept(ws, ip, s));
  });
  http.on('clientError', (_e, socket) => socket.destroy());

  function accept(ws: WebSocket, ip: string, s: IpState): void {
    const t = now();
    const c: Client = {
      ws, ip, role: 'new', room: null, conn: 0, lastPong: t,
      msgs: new Bucket(o.guestMsgRate, o.guestMsgBurst, t), bytes: new Bucket(o.guestByteRate, o.guestByteBurst, t),
    };
    clients.add(c);
    s.conns++;
    const hello = setTimeout(() => ws.terminate(), o.helloTimeoutMs);
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => { c.lastPong = now(); });
    ws.on('close', (code) => {
      clearTimeout(hello);
      if (clients.delete(c)) s.conns--;
      left(c, code === 1000 || code === 1001 || code === 1005);
    });
    ws.on('message', (data: RawData, binary: boolean) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (binary || !Buffer.isBuffer(data)) return drop(c, 1003);
      const limit = c.role === 'host' ? HOST_FRAME : c.role === 'guest' ? GUEST_FRAME : HELLO_FRAME;
      if (data.length > limit) return drop(c, 1009);
      const at = now();
      if (!c.msgs.take(at) || !c.bytes.take(at, data.length)) return drop(c, 1008);
      const text = data.toString('utf8');
      if (c.role !== 'new') return frame(c, text);
      clearTimeout(hello);
      greet(c, text);
    });
  }

  /** Closes politely, then hard: a peer that ignores the close frame must not keep its slot. */
  function drop(c: Client, code: number): void {
    left(c, code !== 1008);
    c.ws.close(code);
    setTimeout(() => c.ws.terminate(), 1000).unref();
  }

  function send(c: Client, text: string): void {
    if (c.ws.readyState !== WebSocket.OPEN) return;
    if (c.ws.bufferedAmount + text.length > o.maxBuffered) { c.ws.terminate(); return; }
    c.ws.send(text);
  }
  const control = (c: Client, m: RelayControl): void => send(c, `c${JSON.stringify(m)}`);
  function refuse(c: Client, e: RelayError): void {
    control(c, { t: 'err', e });
    drop(c, 1000);
  }

  function greet(c: Client, text: string): void {
    const m = parseHello(text);
    if (!m) return drop(c, 1008);
    if (m.r !== RELAY_PROTOCOL) return refuse(c, 'versionMismatch');
    const s = ipState(c.ip);
    if (m.t === 'host') {
      if (rooms.size >= o.maxRooms || s.rooms >= o.maxPerIp) return refuse(c, 'throttled');
      let code: string;
      do code = `${letter()}${randomInt(10)}${randomInt(10)}-${letter()}${letter()}${letter()}`; while (rooms.has(code));
      const room: Room = { code, token: randomBytes(16), version: m.v, ip: c.ip, host: null, guests: new Map(), nextConn: 1, grace: undefined };
      rooms.set(code, room);
      s.rooms++;
      return seatHost(c, room);
    }
    // Wrong codes and wrong tokens cost a guess; without guesses left not even the right one is answered.
    if (!s.guesses.has(now())) return refuse(c, 'throttled');
    const room = rooms.get(m.room);
    if (!room || (m.t === 'resume' && !timingSafeEqual(room.token, Buffer.from(m.token, 'hex')))) {
      s.guesses.take(now());
      return refuse(c, 'roomNotFound');
    }
    if (m.t === 'resume') {
      // The old connection may still look alive to us; the token proves that this is the same host.
      const old = room.host;
      if (old) { left(old, false); old.ws.terminate(); }
      seatHost(c, room);
      for (const g of room.guests.values()) control(g, { t: 'back' });
      return;
    }
    if (m.v !== room.version) return refuse(c, 'versionMismatch');
    if (room.guests.size + 1 >= o.maxPlayers) return refuse(c, 'roomFull');
    c.role = 'guest';
    c.room = room;
    c.conn = room.nextConn++;
    room.guests.set(c.conn, c);
    control(c, { t: 'joined', room: room.code });
    if (room.host) control(room.host, { t: 'open', c: c.conn });
    else control(c, { t: 'away' });
  }

  function seatHost(c: Client, room: Room): void {
    clearTimeout(room.grace);
    c.role = 'host';
    c.room = room;
    c.msgs = new Bucket(o.hostMsgRate, o.hostMsgBurst, now());
    c.bytes = new Bucket(o.hostByteRate, o.hostByteBurst, now());
    room.host = c;
    control(c, { t: 'hosted', room: room.code, token: room.token.toString('hex'), conns: [...room.guests.keys()] });
  }

  function frame(c: Client, text: string): void {
    const room = c.room;
    if (!room) return;
    const op = text.charAt(0);
    if (op === 'p' && text.length < 20) return send(c, text);
    if (c.role === 'guest') {
      // The only thing a guest can do is talk to the host, under the number we gave it.
      if (op !== 'm') return drop(c, 1008);
      if (room.host) send(room.host, `m${c.conn}:${text.slice(1)}`);
      return;
    }
    if (op === 'b') {
      const out = `m${text.slice(1)}`;
      for (const g of room.guests.values()) send(g, out);
      return;
    }
    if (op === 'x') return closeRoom(room);
    const colon = text.indexOf(':');
    const conn = Number(text.slice(1, colon));
    if ((op !== 'd' && op !== 'k') || colon < 2 || colon > 12 || !isConn(conn)) return drop(c, 1008);
    const g = room.guests.get(conn);
    if (!g) return; // just left
    if (op === 'd') send(g, `m${text.slice(colon + 1)}`);
    else refuse(g, text.slice(colon + 1) === 'roomFull' ? 'roomFull' : 'kicked');
  }

  /** Takes a client out of its room. Safe to call twice. */
  function left(c: Client, clean: boolean): void {
    const room = c.room;
    if (!room) return;
    c.room = null;
    if (c.role === 'guest') {
      room.guests.delete(c.conn);
      if (room.host) control(room.host, { t: 'close', c: c.conn, clean });
    } else if (room.host === c) {
      room.host = null;
      for (const g of [...room.guests.values()]) control(g, { t: 'away' });
      room.grace = setTimeout(() => closeRoom(room), o.hostGraceMs);
    }
  }

  function closeRoom(room: Room): void {
    clearTimeout(room.grace);
    if (rooms.get(room.code) !== room) return;
    rooms.delete(room.code);
    ipState(room.ip).rooms--;
    const host = room.host;
    room.host = null;
    if (host) { host.room = null; drop(host, 1000); }
    for (const g of [...room.guests.values()]) {
      control(g, { t: 'end' });
      g.room = null;
      drop(g, 1000);
    }
    room.guests.clear();
  }

  let beat = 0;
  const heartbeat = setInterval(() => {
    const t = now();
    const ping = ++beat % 3 === 0;
    for (const c of clients) {
      if (t - c.lastPong > o.deadMs) { c.ws.terminate(); continue; }
      if (ping && c.ws.readyState === WebSocket.OPEN) c.ws.ping();
      if (c.room) send(c, 'h');
    }
    for (const [ip, s] of ips) if (s.conns <= 0 && s.rooms <= 0 && s.connects.full(t) && s.guesses.full(t)) ips.delete(ip);
  }, o.heartbeatMs);

  await new Promise<void>((ok, fail) => {
    http.once('error', fail);
    http.listen(o.port, () => { http.off('error', fail); ok(); });
  });
  http.on('error', () => { /* accept errors, e.g. out of file handles: keep serving */ });

  return {
    port: (http.address() as AddressInfo).port,
    stats: () => ({ rooms: rooms.size, connections: clients.size }),
    close: () => new Promise((done) => {
      clearInterval(heartbeat);
      for (const r of rooms.values()) clearTimeout(r.grace);
      rooms.clear();
      for (const c of clients) { c.room = null; c.ws.terminate(); }
      http.close(() => done());
      http.closeAllConnections();
    }),
  };
}

/**
 * Started directly? Plain node puts this file into argv[1]. vite-node (npm run relay) removes it from process.argv,
 * but the diagnostic report still has the original command line. Other scripts may import this file.
 */
function isMain(): boolean {
  const self = fileURLToPath(import.meta.url);
  const entry = process.argv[1];
  if (!entry || process.env.VITEST) return false;
  if (resolve(entry) === self) return true;
  if (!/^vite-node(\.\w+)?$/.test(basename(entry))) return false;
  Object.assign(process.report, { excludeNetwork: true }); // slow and not needed
  const report = process.report.getReport() as { header?: { commandLine?: string[] } };
  return (report.header?.commandLine ?? []).slice(2).some((arg) => resolve(arg) === self);
}

/** Something the person at the terminal can fix; shown without a stack trace. */
class UserError extends Error {}

async function main(): Promise<void> {
  const text = process.env.PORT || String(DEFAULT_PORT);
  const port = Number(text);
  if (!/^\d+$/.test(text) || port > 65535) throw new UserError(`PORT must be a number between 0 and 65535, not "${text}".`);
  const relay = await startRelay({ port, trustProxy: process.env.TRUST_PROXY === '1' }).catch((e: { code?: string }) => {
    if (e.code === 'EADDRINUSE') throw new UserError(`Port ${port} is already in use. Perhaps the relay is already running in another window; then there is nothing to do.\nOtherwise choose another port: PORT=${port === 8795 ? 8796 : 8795} npm run relay`);
    if (e.code === 'EACCES') throw new UserError(`This computer does not allow port ${port}. Choose one above 1024, for example: PORT=8795 npm run relay`);
    throw e;
  });
  const lan = Object.values(networkInterfaces()).flatMap((list) => list ?? []).filter((a) => a.family === 'IPv4' && !a.internal);
  console.log('The co-op relay is running. Leave this window open while you play, Ctrl+C ends it.\n');
  console.log('Relay address to enter in the game (Co-op):');
  console.log(`  ws://localhost:${relay.port}   on this computer`);
  for (const a of lan) console.log(`  ws://${a.address}:${relay.port}   on other computers in the same network`);
  if (!lan.length) console.log('  This computer is not in a network, so nobody else can connect at the moment.');
  console.log('\nThe others also need the game itself. In a second window: npm run dev -- --host');
  let stopping = false;
  const stop = (): void => {
    if (stopping) process.exit(0); // second Ctrl+C
    stopping = true;
    console.log('\nRelay stopped. All rooms are closed.');
    void relay.close().then(() => process.exit(0));
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (isMain()) {
  main().catch((e: unknown) => {
    console.error(e instanceof UserError ? e.message : e);
    process.exit(1);
  });
}
