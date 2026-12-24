/** Pure parts of the screens, without DOM and without the ui context. */
import { cleanName } from '@/net/protocol';
import { relayUrl } from '@/net/link';
import { DEFAULT_PORT, normalizeRoom } from '@/net/wire';
import type { FinalePhase, MachineId, NetSession, NetStatus } from '@/shared/types';

/** 9375 -> "2 h 36 min". */
export function duration(sec: number): string {
  const m = Math.floor(Math.max(0, sec) / 60), h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : m ? `${m} min` : 'less than a minute';
}
export const hasRun = (time: number): boolean => time > 5;
/** What src/net adds to the contract; absent in the fake. */
export type NetPlus = NetSession & { readonly world?: 'own' | 'guest'; adoptWorld?(): boolean };
export const inRoom = (s: NetStatus): boolean => s === 'hosting' || s === 'joined' || s === 'reconnecting';

// ---------- co-op ----------
export const BADGES = ['cap', 'heart', 'leaf', 'star', 'moon', 'bird', 'cat', 'key'] as const;
/** Player colours travel as an index into PLAYER_COLORS; a raw colour value is accepted as well. */
export function colorIndex(c: number, palette: readonly number[]): number {
  if (Number.isInteger(c) && c >= 0 && c < palette.length) return c;
  const i = palette.indexOf(c); return i < 0 ? 0 : i;
}
export interface CoopPrefs { name: string; color: number; url: string }
export const COOP_KEY = 'ticket.coop';
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void }
/** A hosted game (https) has its relay behind the same address, see deploy/. At home it runs on its own port. */
export const defaultUrl = (host: string, secure = false): string => secure ? `wss://${host}/relay` : `ws://${host || 'localhost'}:${DEFAULT_PORT}`;
/** `color`: badge of somebody who has not chosen one yet; not the same for everybody, or whole crews turn up in blue. */
export function loadPrefs(store: () => Store, url: string, color = 0): CoopPrefs {
  const p: CoopPrefs = { name: '', color, url };
  try {
    const o = JSON.parse(store().getItem(COOP_KEY) ?? 'null') as Partial<Record<keyof CoopPrefs, unknown>> | null;
    if (!o || typeof o !== 'object') return p;
    if (typeof o.name === 'string') p.name = cleanName(o.name);
    if (typeof o.color === 'number' && Number.isInteger(o.color) && o.color >= 0 && o.color < BADGES.length) p.color = o.color;
    if (typeof o.url === 'string' && o.url.length < 200 && relayUrl(o.url)) p.url = o.url;
  } catch { /* storage blocked or nonsense in it */ }
  return p;
}
export function savePrefs(store: () => Store, p: CoopPrefs): void { try { store().setItem(COOP_KEY, JSON.stringify(p)); } catch { /* blocked */ } }
export const validUrl = (s: string): boolean => relayUrl(s) !== null;
export const validRoom = normalizeRoom;
export function isLocalUrl(s: string): boolean {
  const u = relayUrl(s); if (!u) return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(u).hostname);
}

// ---------- save file ----------
export type ImportError = 'empty' | 'notSave' | 'damaged' | 'file';
/** Why the host refused this text. */
export function importError(text: string): ImportError {
  const s = text.trim(); if (!s) return 'empty';
  try { const o = JSON.parse(s) as unknown; return o && typeof o === 'object' ? 'damaged' : 'notSave'; } catch { return 'notSave'; }
}

// ---------- chapter card ----------
export const CARD_TIME = 4.6;
export const CARD_OUT = 0.35;
export const CHAPTER_NEWS: Record<number, readonly MachineId[]> = {
  1: ['wasteBin', 'handPress', 'stampDesk', 'foldingTable'], 2: ['hamsterWheel', 'printer', 'stampBot', 'belt'], 3: ['internOffice', 'paperMill', 'laminator', 'officeCat'],
  4: ['rotaryPress', 'tubeMail', 'formCannon', 'slide'], 5: ['peopleCannon', 'stampCarousel', 'goldSealer', 'megaCounter'], 6: [],
};
/** Cards one after the other; time only runs while a card can be seen. */
export class CardQueue {
  private wait: number[] = [];
  private t = 0;
  current: number | null = null;
  push(n: number): void { if (CHAPTER_NEWS[n] && n !== this.current && !this.wait.includes(n)) this.wait.push(n); }
  /** After loading: cards of another run are pointless. */
  keepOnly(n: number): void { this.wait = this.wait.filter((x) => x === n); if (this.current !== n) this.current = null; }
  clear(): void { this.wait.length = 0; this.current = null; this.t = 0; }
  /** Returns 'in' | 'out' while a card is due, null otherwise. */
  step(dt: number, visible: boolean): 'in' | 'out' | null {
    if (!visible) return null;
    if (this.current === null) { const n = this.wait.shift(); if (n === undefined) return null; this.current = n; this.t = 0; return 'in'; }
    this.t += dt;
    if (this.t >= CARD_TIME) { this.current = null; return null; }
    return this.t >= CARD_TIME - CARD_OUT ? 'out' : 'in';
  }
}

// ---------- finale ----------
export type Act = 'need27B' | 'stamp27B' | 'ending' | 'certificate';
/** The dialogue that belongs to a point in the finale; null while the player has to walk, wait or carry. */
export function actFor(phase: FinalePhase, objective: string | null): Exclude<Act, 'certificate'> | null {
  switch (phase) {
    case 'need27B': return objective === 'finaleTalk' ? null : 'need27B';
    case 'stamp27B': return 'stamp27B';
    case 'done': return 'ending'; // while 'ending' runs, the world is on stage and only subtitles are shown
    default: return null;
  }
}
/** Decides when the finale screen opens by itself. Feed it samples; it hands out every act once. */
export class Director {
  private last: Act | null = null;
  private due: Act | null = null;
  private fresh = true;
  private ended = false;
  /** Loading, also the silent repair in co-op: nothing is repeated, the objective says what to do. */
  reset(): void { this.last = null; this.due = null; this.fresh = true; }
  /** `near`: the player stands at Counter 1. The stamp talk waits for that, since the form is finished far away. */
  sample(phase: FinalePhase, objective: string | null, near = true): Act | null {
    if (phase === 'none' || phase === 'need27B') this.ended = false;
    const act = actFor(phase, objective);
    if (act !== this.last) { this.due = this.fresh || (act === 'ending' && this.ended) ? null : act; this.last = act; }
    this.fresh = false;
    return this.due === 'stamp27B' && !near ? null : this.due;
  }
  /** The player went ahead; the ending is not due again when the sim gets there. */
  close(): void { this.ended = true; this.due = null; }
  taken(): void { if (this.due === 'ending') this.ended = true; this.due = null; }
}
/** From `bare` on the cap is yours. */
export type Pose = 'sit' | 'read' | 'stamp' | 'stand' | 'cap' | 'bare' | 'leave' | 'empty';
export type Step = { kind: 'say'; key: string; pose: Pose } | { kind: 'dark' } | { kind: 'certificate' };
const say = (group: string, poses: Pose[]): Step[] => poses.map((pose, i) => ({ kind: 'say', key: `finale.${group}.${i}`, pose }));
export const SCRIPT: Record<Act, readonly Step[]> = {
  need27B: say('need27B', ['sit', 'read', 'sit', 'sit', 'read', 'sit']),
  stamp27B: say('stamp27B', ['read', 'sit', 'sit']),
  ending: [
    { kind: 'dark' }, { kind: 'certificate' },
  ],
  certificate: [{ kind: 'certificate' }],
};
