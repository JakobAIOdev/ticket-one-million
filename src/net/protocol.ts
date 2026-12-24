/**
 * Game protocol between host and guests, carried as opaque payload by the relay (see wire.ts).
 * All parsers are strict and rebuild every object from checked fields, so unknown keys, wrong types and
 * keys such as __proto__ never get past this file. Host and guests both use them: neither trusts the other.
 */
import { MACHINE_IDS, MAX_PLAYERS, LOCAL_PLAYER, TOTAL_PEOPLE } from '../shared/types';
import type { Command, Dir, EmoteId, MachineId, PlayerId, PlayerView, Presence, StampGrade } from '../shared/types';
import { isInt, isRecord, parseJson } from './wire';

/** Raise on every incompatible change here. The sim's state.version is compared as well. */
export const PROTOCOL_VERSION = 1;

export const LIMITS = {
  name: 20,
  /** Characters of one snapshot and of one chunk of it. */
  snapshot: 16 * 1024 * 1024,
  chunk: 48 * 1024,
  /** Chunks in flight before the guest has to acknowledge. */
  window: 6,
  commandsPerMessage: 16,
  ticksPerBatch: 200,
  commandsPerBatch: 1000,
  coord: 128, // cells
  world: 1000, // metres
  amount: 1000, // take/put/give
} as const;

// ---------- primitives ----------
const MACHINE_SET: ReadonlySet<unknown> = new Set(MACHINE_IDS);
const GRADES: readonly StampGrade[] = ['miss', 'ok', 'perfect'];
const MODES: readonly PlayerView['mode'][] = ['walk', 'build', 'demolish', 'link'];
const EMOTES: readonly EmoteId[] = ['wave', 'cheer', 'point', 'facepalm', 'dance'];

const isNum = (x: unknown, min: number, max: number): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
const isUid = (x: unknown): x is number => isInt(x, 0, 2 ** 40);
const isDir = (x: unknown): x is Dir => isInt(x, 0, 3);
const isCoord = (x: unknown): x is number => isInt(x, -LIMITS.coord, LIMITS.coord);
const isAmount = (x: unknown): x is number => isInt(x, 0, LIMITS.amount);
const isMachineId = (x: unknown): x is MachineId => MACHINE_SET.has(x);
const isGrade = (x: unknown): x is StampGrade => GRADES.includes(x as StampGrade);
const isColor = (x: unknown): x is number => isInt(x, 0, 0xffffff);
/** Content ids end up as object keys in the sim, so names living on Object.prototype are refused. */
const isContentId = (x: unknown): x is string =>
  typeof x === 'string' && /^[A-Za-z0-9][\w.:-]{0,47}$/.test(x) && !(x in Object.prototype) && x !== 'prototype';

export const isPlayerId = (x: unknown): x is PlayerId =>
  x === LOCAL_PLAYER || (typeof x === 'string' && /^p-[a-z0-9]{4,12}(-[2-8])?$/.test(x));

/** Removes control, format (bidi, zero width), surrogate and separator characters; at most 20 characters. */
export function cleanName(input: unknown): string {
  if (typeof input !== 'string') return '';
  const s = input.slice(0, 200).replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
  // By code point, so that no emoji is cut in half.
  return [...s].slice(0, LIMITS.name).join('').trim();
}
const isCleanName = (x: unknown): x is string => typeof x === 'string' && x.length <= LIMITS.name * 2 && x !== '' && cleanName(x) === x;

// ---------- commands ----------
/** `roster` allows join/leave, which only the host may put into the tick stream. */
export function parseCommand(c: unknown, roster = false): Command | null {
  if (!isRecord(c)) return null;
  const { type, uid, x, y, dir } = c;
  switch (type) {
    case 'build':
      return isMachineId(c.def) && isCoord(x) && isCoord(y) && isDir(dir) ? { type, def: c.def, x, y, dir } : null;
    case 'move':
      return isUid(uid) && isCoord(x) && isCoord(y) && isDir(dir) ? { type, uid, x, y, dir } : null;
    case 'demolish': case 'levelUp': case 'fix':
      return isUid(uid) ? { type, uid } : null;
    case 'link':
      return isUid(uid) && isUid(c.to) ? { type, uid, to: c.to } : null;
    case 'take': case 'put':
      return isUid(uid) && isAmount(c.max) ? { type, uid, max: c.max } : null;
    case 'operate':
      return isUid(uid) && isGrade(c.grade) ? { type, uid, grade: c.grade } : null;
    case 'throwHit':
      return isNum(c.people, 0, TOTAL_PEOPLE) ? { type, people: c.people } : null;
    case 'give':
      return isPlayerId(c.to) && isAmount(c.max) ? { type, to: c.to, max: c.max } : null;
    case 'dropCarry': case 'shove': case 'eventAction': case 'newShift':
      return { type };
    case 'buyUpgrade': case 'buyPermit':
      return isContentId(c.id) ? { type, id: c.id } : null;
    case 'finaleAction':
      if (c.grade === undefined) return { type };
      return isGrade(c.grade) ? { type, grade: c.grade } : null;
    case 'join':
      return roster && isCleanName(c.name) && isColor(c.color) ? { type, name: c.name, color: c.color } : null;
    case 'leave':
      return roster ? { type } : null;
    default:
      return null;
  }
}

/** A command from our own code. "As many as possible" (Infinity) does not survive JSON, so it is capped first. */
export function normalizeLocal(cmd: Command): Command | null {
  if ((cmd.type === 'take' || cmd.type === 'put' || cmd.type === 'give') && cmd.max > LIMITS.amount) {
    return parseCommand({ ...cmd, max: LIMITS.amount });
  }
  return parseCommand(cmd);
}

// ---------- presence ----------
export type PresenceWire = [x: number, y: number, z: number, yaw: number, pitch: number, flags: number, mode: number, emote: number];
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export function packPresence(p: Presence): PresenceWire {
  return [r3(p.x), r3(p.y), r3(p.z), r3(p.yaw), r3(p.pitch), (p.moving ? 1 : 0) | (p.airborne ? 2 : 0),
    MODES.indexOf(p.mode), p.emote === null ? -1 : EMOTES.indexOf(p.emote)];
}
export function parsePresence(a: unknown): Presence | null {
  if (!Array.isArray(a) || a.length !== 8) return null;
  const [x, y, z, yaw, pitch, flags, mode, emote] = a as unknown[];
  const W = LIMITS.world;
  if (!isNum(x, -W, W) || !isNum(y, -W, W) || !isNum(z, -W, W) || !isNum(yaw, -1e5, 1e5) || !isNum(pitch, -7, 7)) return null;
  if (!isInt(flags, 0, 3) || !isInt(mode, 0, MODES.length - 1) || !isInt(emote, -1, EMOTES.length - 1)) return null;
  return {
    x, y, z, yaw, pitch, moving: (flags & 1) !== 0, airborne: (flags & 2) !== 0,
    mode: MODES[mode] ?? 'walk', emote: emote < 0 ? null : (EMOTES[emote] ?? null),
  };
}

// ---------- guest -> host ----------
export type GuestMsg =
  /** key proves the player id (see identity.ts), inst tells tabs apart, want = id held before a reconnect. */
  | { t: 'hi'; key: string; inst: string; name: string; color: number; want?: PlayerId }
  | { t: 'c'; c: Command[] }
  | { t: 'p'; p: Presence }
  | { t: 'a'; s: number; i: number } // chunk i of snapshot s received
  | { t: 'rs' } // please send a fresh snapshot
  | { t: 'ping'; n: number }
  | { t: 'bye' };

export const isHex = (x: unknown, len: number): x is string => typeof x === 'string' && x.length === len && /^[0-9a-f]+$/.test(x);
const isSeq = (x: unknown): x is number => isInt(x, 0, 2 ** 40);

export function parseGuestMsg(text: string): GuestMsg | null {
  const m = parseJson(text);
  if (!isRecord(m)) return null;
  switch (m.t) {
    case 'hi': {
      if (!isHex(m.key, 32) || !isHex(m.inst, 16) || !isColor(m.color)) return null;
      const name = cleanName(m.name);
      if (!name || (m.want !== undefined && !isPlayerId(m.want))) return null;
      return { t: 'hi', key: m.key, inst: m.inst, name, color: m.color, want: m.want };
    }
    case 'c': {
      if (!Array.isArray(m.c) || m.c.length === 0 || m.c.length > LIMITS.commandsPerMessage) return null;
      const c: Command[] = [];
      for (const raw of m.c as unknown[]) {
        const cmd = parseCommand(raw);
        if (!cmd) return null;
        c.push(cmd);
      }
      return { t: 'c', c };
    }
    case 'p': {
      const p = parsePresence(m.p);
      return p ? { t: 'p', p } : null;
    }
    case 'a': return isSeq(m.s) && isSeq(m.i) ? { t: 'a', s: m.s, i: m.i } : null;
    case 'ping': return isSeq(m.n) ? { t: 'ping', n: m.n } : null;
    case 'rs': case 'bye': return { t: m.t };
    default: return null;
  }
}

// ---------- host -> guest ----------
export type TickCommand = [offset: number, player: PlayerId, cmd: Command];
export type HostMsg =
  /** Ticks n .. n+c-1; q holds only ticks with commands, h = [tick, checksum after that tick]. */
  | { t: 'k'; n: number; c: number; q: TickCommand[]; h: [number, number][] }
  /** Snapshot s, taken after tick n; len characters in `parts` chunks follow as 'sc'. */
  | { t: 'snap'; s: number; n: number; len: number; parts: number; me: PlayerId }
  | { t: 'sc'; s: number; i: number; d: string }
  | { t: 'P'; l: [PlayerId, Presence][] }
  | { t: 'gone'; id: PlayerId }
  | { t: 'pong'; n: number };

export function encodeTicks(n: number, c: number, q: TickCommand[], h: [number, number][]): string {
  return JSON.stringify({ t: 'k', n, c, ...(q.length ? { q } : null), ...(h.length ? { h } : null) });
}

export function parseHostMsg(text: string): HostMsg | null {
  const m = parseJson(text);
  if (!isRecord(m)) return null;
  switch (m.t) {
    case 'k': {
      const { n, c } = m;
      const rawQ: unknown = m.q ?? [];
      const rawH: unknown = m.h ?? [];
      if (!isSeq(n) || !isInt(c, 1, LIMITS.ticksPerBatch)) return null;
      if (!Array.isArray(rawQ) || rawQ.length > LIMITS.commandsPerBatch || !Array.isArray(rawH) || rawH.length > c) return null;
      const q: TickCommand[] = [];
      let last = 0;
      for (const e of rawQ as unknown[]) {
        if (!Array.isArray(e) || e.length !== 3) return null;
        const [i, id, raw] = e as unknown[];
        const cmd = parseCommand(raw, true);
        if (!isInt(i, last, c - 1) || !isPlayerId(id) || !cmd) return null;
        last = i;
        q.push([i, id, cmd]);
      }
      const h: [number, number][] = [];
      for (const e of rawH as unknown[]) {
        if (!Array.isArray(e) || e.length !== 2) return null;
        const [at, sum] = e as unknown[];
        if (!isInt(at, n, n + c - 1) || typeof sum !== 'number') return null;
        h.push([at, sum]);
      }
      return { t: 'k', n, c, q, h };
    }
    case 'snap': {
      const { s, n, len, parts, me } = m;
      if (!isSeq(s) || !isSeq(n) || !isInt(len, 1, LIMITS.snapshot) || !isPlayerId(me)) return null;
      if (parts !== Math.ceil(len / LIMITS.chunk)) return null;
      return { t: 'snap', s, n, len, parts, me };
    }
    case 'sc': {
      const { s, i, d } = m;
      return isSeq(s) && isSeq(i) && typeof d === 'string' && d.length > 0 && d.length <= LIMITS.chunk ? { t: 'sc', s, i, d } : null;
    }
    case 'P': {
      if (!Array.isArray(m.l) || m.l.length > MAX_PLAYERS) return null;
      const l: [PlayerId, Presence][] = [];
      for (const e of m.l as unknown[]) {
        if (!Array.isArray(e) || e.length !== 2 || !isPlayerId(e[0])) return null;
        const p = parsePresence(e[1]);
        if (!p) return null;
        l.push([e[0], p]);
      }
      return { t: 'P', l };
    }
    case 'gone': return isPlayerId(m.id) ? { t: 'gone', id: m.id } : null;
    case 'pong': return isSeq(m.n) ? { t: 'pong', n: m.n } : null;
    default: return null;
  }
}
