/**
 * Envelope between client and relay. The relay knows only this file, never the game protocol.
 * Everything is a text frame; the first character is the operation:
 *
 *   client -> relay   {hello json}      first frame only: host, resume or join
 *                     p<n>              echo request (host ping)
 *     guest           m<payload>        to the host
 *     host            b<payload>        to every guest
 *                     d<conn>:<payload> to one guest
 *                     k<conn>:<reason>  remove a guest
 *                     x                 close the room now
 *   relay -> client   c<json>           control, see RelayControl
 *                     p<n>              echo
 *                     h                 heartbeat, about 1 Hz (also wakes throttled background tabs)
 *     to guest        m<payload>
 *     to host         m<conn>:<payload> conn is assigned by the relay, clients cannot influence it
 */
export const RELAY_PROTOCOL = 1;
export const DEFAULT_PORT = 8790;
/** Hard frame limit in bytes; only the host may use it, guests get GUEST_FRAME. */
export const HOST_FRAME = 256 * 1024;
export const GUEST_FRAME = 8 * 1024;
export const HELLO_FRAME = 1024;

const ROOM_RE = /^[A-Z][0-9]{2}-[A-Z]{3}$/;

/** Accepts "a38 klm", "A38KLM", "A38-KLM"; null when it cannot be a room code. */
export function normalizeRoom(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 32) return null;
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const room = `${s.slice(0, 3)}-${s.slice(3)}`;
  return ROOM_RE.test(room) ? room : null;
}

export type RelayHello =
  | { t: 'host'; r: number; v: string }
  | { t: 'resume'; r: number; room: string; token: string }
  | { t: 'join'; r: number; v: string; room: string };

export const RELAY_ERRORS = ['roomNotFound', 'roomFull', 'versionMismatch', 'throttled', 'kicked'] as const;
export type RelayError = (typeof RELAY_ERRORS)[number];

export type RelayControl =
  | { t: 'hosted'; room: string; token: string; conns: number[] }
  | { t: 'joined'; room: string }
  | { t: 'err'; e: RelayError }
  | { t: 'open'; c: number }
  /** clean: the client closed on purpose, as opposed to a lost connection. */
  | { t: 'close'; c: number; clean: boolean }
  | { t: 'away' } // host connection lost, may come back
  | { t: 'back' }
  | { t: 'end' }; // room closed

export function parseJson(text: string): unknown {
  try { return JSON.parse(text) as unknown; } catch { return undefined; }
}
export const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
export const isInt = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

const isVersion = (x: unknown): x is string => typeof x === 'string' && /^[\w.-]{1,32}$/.test(x);
const isToken = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{32}$/.test(x);
export const isConn = (x: unknown): x is number => isInt(x, 1, 2 ** 31);

export function parseHello(text: string): RelayHello | null {
  const m = parseJson(text);
  if (!isRecord(m) || !isInt(m.r, 0, 1e6)) return null;
  const { t, r, v, token } = m;
  if (t === 'host') return isVersion(v) ? { t, r, v } : null;
  const room = normalizeRoom(m.room);
  if (!room) return null;
  if (t === 'join') return isVersion(v) ? { t, r, v, room } : null;
  if (t === 'resume') return isToken(token) ? { t, r, room, token } : null;
  return null;
}

export function parseControl(text: string): RelayControl | null {
  const m = parseJson(text);
  if (!isRecord(m)) return null;
  switch (m.t) {
    case 'hosted': {
      const room = normalizeRoom(m.room);
      if (!room || !isToken(m.token) || !Array.isArray(m.conns) || m.conns.length > 64 || !m.conns.every(isConn)) return null;
      return { t: 'hosted', room, token: m.token, conns: m.conns };
    }
    case 'joined': {
      const room = normalizeRoom(m.room);
      return room ? { t: 'joined', room } : null;
    }
    case 'err': {
      const e = RELAY_ERRORS.find((k) => k === m.e);
      return e ? { t: 'err', e } : null;
    }
    case 'open': return isConn(m.c) ? { t: 'open', c: m.c } : null;
    case 'close': return isConn(m.c) ? { t: 'close', c: m.c, clean: m.clean === true } : null;
    case 'away': case 'back': case 'end': return { t: m.t };
    default: return null;
  }
}

/** Token bucket. Time is passed in so that callers choose the clock (milliseconds). */
export class Bucket {
  private level: number;
  private at: number;
  constructor(private readonly perSec: number, private readonly burst: number, now: number) {
    this.level = burst; this.at = now;
  }
  private refill(now: number): void {
    this.level = Math.min(this.burst, this.level + (Math.max(0, now - this.at) / 1000) * this.perSec);
    this.at = now;
  }
  take(now: number, n = 1): boolean {
    this.refill(now);
    if (this.level < n) return false;
    this.level -= n;
    return true;
  }
  has(now: number, n = 1): boolean { this.refill(now); return this.level >= n; }
  full(now: number): boolean { return this.has(now, this.burst); }
}
