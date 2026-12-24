import { ACHIEVEMENTS } from '@/content/achievements';
import type { Mods } from '@/content/effects';
import { COUNTER_COVER, MACHINES } from '@/content/machines';
import { OBJECTIVES, PERMIT_MILESTONES } from '@/content/objectives';
import { PERMIT_BY_ID } from '@/content/permits';
import { UPGRADE_BY_ID } from '@/content/upgrades';
import { footprint } from '@/shared/grid';
import { CHAPTER_END, FEEDER_FRONT } from '@/shared/queuePath';
import {
  LOCAL_PLAYER, MACHINE_IDS, MAX_PLAYERS, SIM_DT, ZONES,
  type Command, type CommandResult, type Dir, type EventId, type FailReason, type FinalePhase, type Intern, type Item, type ItemKind,
  type Machine, type MachineId, type MachineStatus, type PlayerId, type PlayerState, type Refinement, type Sim, type SimEvents, type StampGrade,
} from '@/shared/types';
import { freshState, newExtra, newMachine, newPlayer } from './fresh';
import { key, Layout, linkable, opposite, roleOf, tunnelAhead, type Node } from './layout';
import { computeMods, playerStats } from './mods';
import { deserialize, hashState, serialize } from './save';
import type { Job, PlayerClock, SimState } from './state';
import {
  BELT_GAP, BELT_SPEED, CANNON_SALVO, COPY_MIN, EVENT_BASE, EVENT_CHAPTER, EVENT_SECONDS, EVENT_TIME, FEE, ENDING_TICKS, FINALE_POS, HAND_OVER_TICKS,
  INSPECTOR_PERMITS, AUTO_SPEED, INTERN_SPEED, caseCover, COMBO_MAX, COMBO_STEP, flowDistance, LEVEL_COST, LEVEL_POWER, SHIFT_START_MONEY, LEVEL_SPEED, MAX_LEVEL, SHOVE_SECONDS,
} from './tuning';

const DT = SIM_DT;
const fail = (reason: FailReason): CommandResult => ({ ok: false, reason });
const OK: CommandResult = { ok: true };
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const isDir = (v: unknown): v is Dir => v === 0 || v === 1 || v === 2 || v === 3;
const isGrade = (v: unknown): v is StampGrade => v === 'miss' || v === 'ok' || v === 'perfect';
const DEF_IDS: ReadonlySet<unknown> = new Set(MACHINE_IDS);
const BELTLIKE: ReadonlySet<MachineId> = new Set(['belt', 'fastBelt', 'splitter', 'merger', 'tunnel']);
const REFINES: Partial<Record<MachineId, [Refinement, 'laminateValue' | 'bindValue' | 'sealValue']>> = {
  laminator: ['laminated', 'laminateValue'], binder: ['bound', 'bindValue'], goldSealer: ['sealed', 'sealValue'],
};
const SPEED_STAT = { paper: 'speedPaper', print: 'speedPrint', stamp: 'speedStamp', refine: 'speedRefine' } as const;
const AUTO = { wasteBin: 'autoBin', handPress: 'autoPress', stampDesk: 'autoDesk' } as const;
const POLITE: ReadonlySet<MachineId> = new Set(['rope', 'walkway']);
const HAND_TOOLS: ReadonlySet<MachineId> = new Set(['wasteBin', 'handPress', 'stampDesk', 'foldingTable']);
/** Seconds without work before a machine shows what it lacks. */
const PATIENCE = 1;
const EVENT_IDS = Object.keys(EVENT_CHAPTER) as EventId[];

/** Flight time in seconds of a cannon ball or tube capsule, for the visuals. */
export function flightTime(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx, dz = az - bz; return 0.4 + Math.sqrt(dx * dx + dz * dz) / 25;
}

export class Engine implements Sim {
  state: SimState;
  readonly me: PlayerId = LOCAL_PLAYER;
  private lay = new Layout();
  private mods!: Mods;
  private sums = { supply: 0, demand: 0, flow: 0, mood: 0 };
  private dirty = true;
  private listeners = new Map<string, Set<(e: never) => void>>();
  /** Speed factors of the current tick. */
  private now = { power: 1, cheer: 1, hurry: 1, lunch: 1 };

  constructor(private seed: number) { this.state = freshState(seed); this.refresh(true); }

  // ---------- plumbing ----------
  on<K extends keyof SimEvents>(type: K, fn: (e: SimEvents[K]) => void): () => void {
    let set = this.listeners.get(type); if (!set) this.listeners.set(type, set = new Set());
    const f = fn as (e: never) => void; set.add(f);
    return () => { set.delete(f); };
  }
  private emit<K extends keyof SimEvents>(type: K, e: SimEvents[K]): void {
    const set = this.listeners.get(type); if (set) for (const f of set) (f as (e: SimEvents[K]) => void)(e);
  }
  private rand(): number {
    const s = this.state; s.rng = (s.rng + 0x6d2b79f5) | 0;
    let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  private refresh(layout: boolean): void {
    this.mods = computeMods(this.state); this.state.player = playerStats(this.mods);
    this.syncInterns();
    if (layout) this.lay.rebuild(this.state);
    this.dirty = true;
  }
  save(): string { return serialize(this.state); }
  load(json: string): boolean {
    if (typeof json !== 'string') return false;
    const s = deserialize(json, freshState(0)); if (!s) return false;
    if (!s.players.has(LOCAL_PLAYER)) { s.players.set(LOCAL_PLAYER, newPlayer(LOCAL_PLAYER)); s.clocks.set(LOCAL_PLAYER, { op: 0, shove: 0 }); }
    this.state = s; this.refresh(true); this.emit('loaded', {}); return true;
  }
  reset(): void { this.state = freshState(this.seed); this.refresh(true); this.emit('loaded', {}); }
  checksum(): number { return hashState(this.state); }

  // ---------- queries ----------
  isUnlocked(def: MachineId): boolean { return DEF_IDS.has(def) && MACHINES[def].chapter <= this.state.chapter; }
  costOf(id: MachineId): number {
    if (!DEF_IDS.has(id)) return Infinity;
    const d = MACHINES[id]; let n = 0, c = d.baseCost;
    for (const m of this.state.machines.values()) if (m.def === id) { n++; c *= d.costGrowth; }
    // The first of each hand tool is always free: nobody can end up without a way to work.
    if (n === 0 && HAND_TOOLS.has(id)) return 0;
    return Math.max(1, Math.round(c * this.mods.costMult));
  }
  levelCost(uid: number): number {
    const m = this.state.machines.get(uid); if (!m || m.level >= MAX_LEVEL) return Infinity;
    return Math.max(1, Math.round(MACHINES[m.def].baseCost * LEVEL_COST[m.level - 1]! * this.mods.levelCostMult));
  }
  upgradeCost(id: string): number {
    const u = UPGRADE_BY_ID.get(id), l = this.state.upgrades[id] ?? 0; if (!u || l >= u.maxLevel) return Infinity;
    let c = u.baseCost; for (let i = 0; i < l; i++) c *= u.costGrowth;
    return Math.round(c);
  }
  machineAt(x: number, y: number): Machine | undefined { return this.lay.cells.get(key(x, y)); }
  canBuild(id: MachineId, x: number, y: number, dir: Dir, ignoreUid?: number): CommandResult {
    if (!DEF_IDS.has(id) || !isInt(x) || !isInt(y) || !isDir(dir) || Math.abs(x) > 200 || Math.abs(y) > 200) return fail('invalid');
    if (!this.isUnlocked(id)) return fail('locked');
    const f = footprint(MACHINES[id], dir);
    for (let i = 0; i < f.w; i++) for (let j = 0; j < f.h; j++) {
      const cx = x + i, cy = y + j;
      if (!ZONES.some((z) => z.chapter <= this.state.chapter && cx >= z.x0 && cx < z.x1 && cy >= z.y0 && cy < z.y1)) return fail('zone');
      const o = this.lay.cells.get(key(cx, cy));
      if (o && o.uid !== ignoreUid && !(ignoreUid === undefined && this.replaces(id, dir, o))) return fail('blocked');
    }
    return OK;
  }
  /** Belt parts may be built over each other: the old part is refunded in full and its goods stay. */
  private replaces(id: MachineId, dir: Dir, o: Machine): boolean { return BELTLIKE.has(id) && BELTLIKE.has(o.def) && (o.def !== id || o.dir !== dir); }

  // ---------- commands ----------
  dispatch(cmd: Command): CommandResult { return this.exec(cmd, this.me, false); }
  apply(cmd: Command, player: PlayerId): CommandResult { return this.exec(cmd, player, false); }
  validate(cmd: Command, player: PlayerId): CommandResult { return this.exec(cmd, player, true); }

  /** Every branch checks first and changes nothing when `dry`. Input may come from the network: trust no field. */
  private exec(c: Command, pid: PlayerId, dry: boolean): CommandResult {
    if (!c || typeof c !== 'object' || typeof pid !== 'string' || pid.length === 0 || pid.length > 40) return fail('invalid');
    const s = this.state;
    if (c.type === 'join') return this.join(c.name, c.color, pid, dry);
    const p = s.players.get(pid), clock = s.clocks.get(pid); if (!p || !clock) return fail('invalid');
    // Whoever left cannot pick anything up again (27B would be out of reach). The local seat always works: imported saves may have it offline.
    if (!p.online && pid !== LOCAL_PLAYER) return fail('invalid');
    switch (c.type) {
      case 'leave': {
        if (dry) return OK;
        const i = p.carry.findIndex((q) => q.id === s.form27);
        if (i >= 0) { this.discard(p.carry.splice(i, 1)); this.emit('carry', { player: pid, reason: 'drop' }); } // nobody may walk off with 27B
        p.online = false; this.emit('players', {}); return OK;
      }
      case 'build': return this.build(c.def, c.x, c.y, c.dir, pid, dry);
      case 'demolish': { const n = this.node(c.uid); if (!n) return fail('invalid'); if (!dry) this.demolish(n, p); return OK; }
      case 'move': {
        const n = this.node(c.uid); if (!n) return fail('invalid');
        const r = this.canBuild(n.m.def, c.x, c.y, c.dir, c.uid); if (!r.ok || dry) return r;
        const m = n.m; m.x = c.x; m.y = c.y; m.dir = c.dir; s.tally.moved++;
        if (m.def === 'tunnel') { this.unpair(m); this.pairTunnel(m); }
        this.refresh(true); this.emit('changed', { uid: m.uid }); return { ok: true, uid: m.uid };
      }
      case 'link': return this.link(c.uid, c.to, dry);
      case 'levelUp': {
        const n = this.node(c.uid); if (!n) return fail('invalid');
        if (n.m.level >= MAX_LEVEL) return fail('full');
        const cost = this.levelCost(c.uid); if (s.money < cost) return fail('money');
        if (dry) return OK;
        s.money -= cost; n.x.paid += cost; n.m.level++; s.tally.levelUps++; this.refresh(false);
        this.emit('changed', { uid: n.m.uid }); return { ok: true, uid: n.m.uid };
      }
      case 'take': {
        const n = this.node(c.uid), max = this.amount(c.max); if (!n || !max) return fail('invalid');
        const from = n.role === 'belt' ? n.m.belt.length : n.m.output.length, room = s.player.carryMax - p.carry.length;
        if (from === 0) return fail('empty'); if (room <= 0) return fail('full');
        const k = Math.min(max, from, room); if (dry) return { ok: true, count: k };
        for (let i = 0; i < k; i++) p.carry.push(n.role === 'belt' ? n.m.belt.shift()!.item : n.m.output.shift()!);
        s.tally.taken += k; this.emit('carry', { player: pid, reason: 'take' }); return { ok: true, count: k };
      }
      case 'put': return this.put(c.uid, c.max, p, dry);
      case 'operate': return this.operate(c.uid, c.grade, p, clock, dry);
      case 'fix': {
        const n = this.node(c.uid); if (!n) return fail('invalid'); if (n.x.jam <= 0) return fail('empty');
        if (dry) return OK;
        n.x.jam = 0; n.x.starve = 0;
        if (s.event?.id === 'paperJam' && !s.event.done && s.eventMachine === c.uid) this.winEvent(p);
        this.emit('changed', { uid: c.uid }); return OK;
      }
      case 'throwHit': {
        if (typeof c.people !== 'number' || !(c.people > 0) || !Number.isFinite(c.people)) return fail('invalid');
        let i = p.carry.length - 1; while (i >= 0 && (p.carry[i]!.kind !== 'stamped' || p.carry[i]!.id === s.form27)) i--;
        if (i < 0) return fail('empty'); if (dry) return OK;
        const item = p.carry.splice(i, 1)[0]!; s.stats.thrown++; s.tally.consumed++;
        s.crowd += this.mods.throwPull; this.emit('carry', { player: pid, reason: 'throw' });
        this.serve(null, 'throw', item.value * this.mods.throwMult * this.covers(), item.golden); return OK;
      }
      case 'dropCarry': {
        if (!p.carry.length) return fail('empty'); if (dry) return OK;
        const goods = p.carry; p.carry = []; this.discard(goods); this.emit('carry', { player: pid, reason: 'drop' }); return OK;
      }
      case 'give': {
        const o = typeof c.to === 'string' ? s.players.get(c.to) : undefined, max = this.amount(c.max);
        if (!o || o === p || !o.online || !max) return fail('invalid');
        if (!p.carry.length) return fail('empty');
        const room = s.player.carryMax - o.carry.length; if (room <= 0) return fail('full');
        const k = Math.min(max, room, p.carry.length); if (dry) return { ok: true, count: k };
        o.carry.push(...p.carry.splice(p.carry.length - k, k)); s.tally.given += k;
        this.emit('carry', { player: pid, reason: 'give' }); this.emit('carry', { player: o.id, reason: 'receive' }); return { ok: true, count: k };
      }
      case 'shove': {
        if (s.tick < clock.shove) return fail('blocked'); if (dry) return OK;
        clock.shove = s.tick + Math.round(SHOVE_SECONDS / DT); s.stats.shoved++; s.crowd += this.mods.shovePull;
        if (this.rand() < 0.12) this.earn(FEE[s.chapter - 1]! * this.mods.money * this.mods.shovePull); // a coin falls out of a pocket
        return OK;
      }
      case 'eventAction': {
        if (!s.event || s.event.done) return fail('empty');
        if (s.event.id === 'paperJam') return fail('invalid'); // needs `fix`
        if (!dry) this.winEvent(p); return OK;
      }
      case 'buyUpgrade': {
        const u = typeof c.id === 'string' ? UPGRADE_BY_ID.get(c.id) : undefined; if (!u) return fail('invalid');
        const level = s.upgrades[u.id] ?? 0; if (level >= u.maxLevel) return fail('full');
        if (u.chapter > s.chapter || u.requires.some((r) => !s.upgrades[r])) return fail('locked');
        const cost = this.upgradeCost(u.id); if (s.money < cost) return fail('money'); if (dry) return OK;
        s.money -= cost; s.upgrades[u.id] = level + 1; this.refresh(false); this.emit('upgrade', { id: u.id, level: level + 1 }); return OK;
      }
      case 'buyPermit': {
        const d = typeof c.id === 'string' ? PERMIT_BY_ID.get(c.id) : undefined; if (!d) return fail('invalid');
        if (s.ownedPermits.includes(d.id)) return fail('full');
        if (d.requires.some((r) => !s.ownedPermits.includes(r)) || d.excludes.some((r) => s.ownedPermits.includes(r))) return fail('locked');
        if (s.permits < d.cost) return fail('money'); if (dry) return OK;
        s.permits -= d.cost; s.ownedPermits.push(d.id); this.refresh(false); this.emit('permit', { id: d.id }); return OK;
      }
      case 'finaleAction': return this.finaleAction(c.grade, p, dry);
      case 'newShift': {
        if (s.finale !== 'done') return fail('locked'); if (dry) return OK;
        const n = freshState(s.rng, s.shift + 1);
        n.achievements = s.achievements; n.players = s.players; n.clocks = s.clocks; n.money = SHIFT_START_MONEY * n.shift;
        for (const q of n.players.values()) q.carry = [];
        for (const k of n.clocks.values()) { k.op = 0; k.shove = 0; }
        this.state = n; this.refresh(true); this.emit('loaded', {}); return OK;
      }
      default: return fail('invalid');
    }
  }
  private node(uid: unknown): Node | undefined { return isInt(uid) ? this.lay.nodes.get(uid) : undefined; }
  private amount(v: unknown): number { return typeof v === 'number' && v >= 1 ? Math.floor(Math.min(v, 10_000)) : 0; }

  private join(name: unknown, color: unknown, pid: PlayerId, dry: boolean): CommandResult {
    const s = this.state;
    if (typeof name !== 'string' || !isInt(color) || color < 0 || color > 0xffffff) return fail('invalid');
    let online = 0; for (const q of s.players.values()) if (q.online && q.id !== pid) online++;
    const old = s.players.get(pid);
    if (online >= MAX_PLAYERS || (!old && s.players.size >= 64)) return fail('full');
    if (dry) return OK;
    const clean = name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24);
    if (old) { old.name = clean; old.color = color; old.online = true; }
    else { s.players.set(pid, newPlayer(pid, clean, color)); s.clocks.set(pid, { op: 0, shove: 0 }); }
    this.emit('players', {}); return OK;
  }
  private build(id: MachineId, x: number, y: number, dir: Dir, pid: PlayerId, dry: boolean): CommandResult {
    const r = this.canBuild(id, x, y, dir); if (!r.ok) return r;
    const s = this.state, old = BELTLIKE.has(id) ? this.machineAt(x, y) : undefined;
    const credit = old ? s.extra.get(old.uid)!.paid : 0, cost = this.costOf(id);
    if (s.money + credit < cost) return fail('money'); if (dry) return OK;
    const uid = s.nextId++, m = newMachine(uid, id, x, y, dir);
    if (old) {
      m.belt = old.belt; for (const b of m.belt) if (b.from === dir) b.from = opposite(dir);
      if (old.def === 'tunnel') this.unpair(old);
      s.machines.delete(old.uid); s.extra.delete(old.uid);
      this.emit('demolished', { uid: old.uid, def: old.def, x: old.x, y: old.y });
    }
    s.money += credit - cost; s.machines.set(uid, m); s.extra.set(uid, newExtra(cost)); s.stats.built++;
    if (roleOf(MACHINES[id]) === 'gadget') m.progress = 1;
    if (id === 'tunnel') this.pairTunnel(m);
    this.refresh(true); this.emit('built', { uid, player: pid }); return { ok: true, uid };
  }
  private demolish(n: Node, p: PlayerState): void {
    const s = this.state, m = n.m, goods = [...m.output, ...m.input, ...m.belt.map((b) => b.item)];
    for (const f of s.flights) if (f.to === m.uid) goods.push(f.item);
    s.flights = s.flights.filter((f) => f.to !== m.uid);
    const k = Math.min(goods.length, Math.max(0, s.player.carryMax - p.carry.length));
    if (k > 0) { p.carry.push(...goods.splice(0, k)); this.emit('carry', { player: p.id, reason: 'take' }); }
    if (m.def === 'tunnel') this.unpair(m);
    s.money += Math.floor(n.x.paid * Math.min(1, this.mods.refund));
    s.machines.delete(m.uid); s.extra.delete(m.uid); s.tally.demolished++;
    for (const o of s.machines.values()) if (o.link === m.uid) o.link = null;
    if (s.eventMachine === m.uid && s.event) s.event.remaining = 0;
    this.refresh(true); this.discard(goods); this.emit('demolished', { uid: m.uid, def: m.def, x: m.x, y: m.y });
  }
  private discard(goods: Item[]): void {
    this.state.tally.dropped += goods.length;
    if (goods.some((i) => i.id === this.state.form27)) { this.state.form27 = null; this.setFinale('need27B'); }
  }
  private pairTunnel(m: Machine): void {
    let best: Machine | null = null, bestD = 99;
    for (const o of this.state.machines.values()) {
      if (o.def !== 'tunnel' || o === m || o.link !== null || !(tunnelAhead(o, m) || tunnelAhead(m, o))) continue;
      const d = Math.abs(o.x - m.x) + Math.abs(o.y - m.y); if (d < bestD) { best = o; bestD = d; }
    }
    if (best) { m.link = best.uid; best.link = m.uid; }
  }
  private unpair(m: Machine): void { const o = m.link !== null ? this.state.machines.get(m.link) : undefined; if (o) o.link = null; m.link = null; }
  /** Linking a machine to itself clears the link. */
  private link(uid: number, to: number, dry: boolean): CommandResult {
    const a = this.node(uid), b = this.node(to); if (!a || !b) return fail('invalid');
    const d = a.m.def; if (d !== 'tunnel' && d !== 'tubeMail' && d !== 'formCannon') return fail('invalid');
    if (a !== b && !linkable(a.m, b.m)) return fail('invalid');
    if (dry) return OK;
    if (d === 'tunnel') { this.unpair(a.m); if (a !== b) { this.unpair(b.m); a.m.link = to; b.m.link = uid; } }
    else a.m.link = a === b ? null : to;
    this.refresh(true); this.emit('changed', { uid }); return { ok: true, uid };
  }
  private put(uid: number, amount: number, p: PlayerState, dry: boolean): CommandResult {
    const n = this.node(uid), max = this.amount(amount); if (!n || !max) return fail('invalid');
    if (!p.carry.length) return fail('empty');
    const fits = p.carry.filter((i) => this.accepts(n, i)).length; if (!fits) return fail('invalid');
    // Form 27B jumps the queue at any press, however full interns have packed it.
    const vip = n.def.category === 'print' ? p.carry.findIndex((i) => i.id === this.state.form27) : -1, first = vip >= 0 ? 1 : 0;
    const k = first + Math.min(fits - first, max - first, Math.max(0, this.room(n) - first)); if (!k) return fail('full');
    if (dry) return { ok: true, count: k };
    if (first) n.m.input.unshift(p.carry.splice(vip, 1)[0]!);
    for (let i = p.carry.length - 1, left = k - first; i >= 0 && left > 0; i--) if (this.accepts(n, p.carry[i]!)) { const it = p.carry.splice(i, 1)[0]!; this.touch(it); this.insert(n, it, opposite(n.m.dir), 0); left--; }
    this.state.tally.put += k; this.emit('carry', { player: p.id, reason: 'put' }); return { ok: true, count: k };
  }
  private operate(uid: number, grade: StampGrade, p: PlayerState, clock: PlayerClock, dry: boolean): CommandResult {
    const n = this.node(uid), s = this.state, mods = this.mods; if (!n || !n.def.manual || !isGrade(grade)) return fail('invalid');
    if (s.tick < clock.op || n.x.jam > 0) return fail('blocked');
    const m = n.m, id = m.def;
    if (n.role === 'gadget') {
      if (m.progress < 1) return fail('blocked'); if (dry) return OK;
      m.progress = 0;
      if (id === 'gong') s.buffs.gong = mods.gongTime * LEVEL_POWER[m.level - 1]!; else s.buffs.confetti = 8 + 2 * m.level;
      this.count(id); this.emit('changed', { uid }); return OK;
    }
    if (n.def.consumes && !m.input.length) return fail('empty');
    const vip = m.input[0]?.id === s.form27 && s.form27 !== null ? 1 : 0; // Form 27B also comes out when the tray is full
    const space = Math.max(vip, this.outCap(n) - m.output.length); if (space <= 0) return fail('full');
    const k = id === 'stampDesk' && grade === 'miss' ? 0 : Math.min(space, m.level + mods.handBatch, n.def.consumes ? m.input.length : space);
    if (dry) return { ok: true, count: k };
    clock.op = s.tick + Math.max(2, Math.floor((n.def.cycle / mods.stampSpeed) * 0.6 / DT));
    let factor = 1;
    if (id === 'stampDesk') {
      s.stats.stamped++; factor = mods.handValue;
      if (grade === 'perfect') {
        factor *= mods.perfectBonus * (1 + COMBO_STEP * Math.min(COMBO_MAX, s.tally.combo)); s.stats.perfect++; s.tally.combo++; if (s.tally.combo > s.tally.bestCombo) s.tally.bestCombo = s.tally.combo;
        if (mods.perfectBoost > 0) s.buffs.metronome = 8;
      } else s.tally.combo = 0;
      this.emit('stamped', { uid, grade, player: p.id });
      if (grade === 'miss') return { ok: true, count: k };
    }
    const had = m.output.length; for (let i = 0; i < k; i++) this.make(n, factor);
    for (let i = had; i < m.output.length; i++) this.touch(m.output[i]!);
    this.count(id); n.x.starve = 0; return { ok: true, count: k };
  }
  /** Remembers goods that went through somebody's hands, until the first form gets by without. */
  private touch(it: Item): void { const s = this.state; if (s.tally.handsFree > 0 || s.touched.includes(it.id)) return; s.touched.push(it.id); if (s.touched.length > 3000) s.touched.shift(); }
  private count(id: MachineId): void { const o = this.state.tally.operated; o[id] = (o[id] ?? 0) + 1; }

  // ---------- goods ----------
  private inCap(n: Node): number { return Math.floor(n.def.bufferIn * this.mods.buffer); }
  private outCap(n: Node): number { return Math.floor(n.def.bufferOut * this.mods.buffer) * (n.role === 'storage' ? n.m.level : 1); }
  private accepts(n: Node, it: Item): boolean {
    // Form 27B is printed by any press, then stamped by hand at Counter 1; nothing may swallow it.
    if (it.id === this.state.form27 && (n.role === 'counter' || n.role === 'loft' || n.role === 'cannon' || n.m.def === 'copier' || n.def.category === 'stamp')) return false;
    switch (n.role) {
      case 'belt': case 'tube': case 'cannon': case 'storage': return true;
      case 'counter': return it.kind === 'stamped' || (it.kind === 'form' && this.mods.acceptUnstamped > 0);
      default: return n.def.consumes === it.kind;
    }
  }
  private room(n: Node): number {
    if (n.role === 'belt') { const b = n.m.belt, l = b[b.length - 1]; return !l || l.t >= BELT_GAP ? 1 : 0; }
    if (n.role === 'storage') return this.outCap(n) - n.m.output.length - n.inc;
    return this.inCap(n) - n.m.input.length - n.inc;
  }
  /** Hands an item over; the caller has checked accepts() and room(). `t` is how far onto a belt it has already rolled. */
  private insert(n: Node, it: Item, side: Dir, t: number): void {
    if (n.role === 'belt') {
      const b = n.m.belt, l = b[b.length - 1];
      b.push({ item: it, t: l ? Math.min(t, l.t - BELT_GAP) : t, from: side }); if (n.m.def !== 'splitter') n.x.rr = side;
    } else if (n.role === 'storage') n.m.output.push(it); else n.m.input.push(it);
  }
  /** Moves an item along a connection. Belts with several feeders serve them in rotation, starting after the side that loaded last. */
  private pass(it: Item, out: { node: Node; side: Dir }, t: number): boolean {
    const n = out.node;
    if (n.role === 'belt' && n.feeders > 1) {
      const now = this.state.tick, want = n.x.want; want[out.side] = now;
      for (let i = 1; i < 4; i++) { const side = (n.x.rr + i) % 4; if (side === out.side) break; if (want[side]! >= now - 1) return false; }
    }
    if (n.x.jam > 0 || this.room(n) <= 0 || !this.accepts(n, it)) return false;
    this.insert(n, it, out.side, t); return true;
  }
  private newItem(kind: ItemKind, value: number, golden: boolean): Item { this.state.tally.created++; return { id: this.state.nextId++, kind, value, refinements: [], golden }; }

  /** One finished unit of work: consumes one input item, fills the output. */
  private make(n: Node, factor: number): void {
    const { m, def } = n, s = this.state, mods = this.mods;
    if (!def.consumes) m.output.push(this.newItem('paper', 1, false));
    else {
      const it = m.input.shift()!; it.kind = def.produces!; m.output.push(it);
      const is27 = it.id === s.form27;
      if (def.category === 'print') {
        if (is27) this.setFinale('stamp27B');
        else {
          const luck = mods.goldenChance + (s.buffs.gold > 0 ? 0.1 : 0); if (luck > 0 && this.rand() < luck) this.gild(it);
          if (mods.doublePrint > 0 && this.rand() < mods.doublePrint) { const twin = this.newItem('form', it.value, false); m.output.push(twin); if (s.touched.includes(it.id)) this.touch(twin); }
        }
      } else if (def.category === 'stamp') it.value *= factor;
      else if (m.def === 'copier') {
        if (it.value >= COPY_MIN) {
          it.value *= mods.copyValue;
          for (let i = 1; i < mods.copyCount; i++) { m.output.push(this.newItem('form', it.value, it.golden)); s.tally.copies++; }
        }
      } else {
        const r = REFINES[m.def];
        if (r && !it.refinements.includes(r[0])) { it.refinements.push(r[0]); it.value *= 1 + mods[r[1]]; s.tally.refined[r[0]]++; }
      }
    }
    this.emit('produced', { uid: m.uid, kind: def.produces! });
  }
  private gild(it: Item): void { it.golden = true; it.value *= this.mods.goldenValue; this.state.tally.golden++; }

  private earn(money: number): void { const s = this.state; s.money += money; s.stats.earned += money; this.state.batch.money += money; }
  private serve(uid: number | null, by: string, people: number, golden: boolean): void {
    const s = this.state, b = s.buffs;
    let tips = this.mods.tips * (s.mood / 100); if (b.confetti > 0) tips += 0.25 * this.mods.confettiPower; if (b.bus > 0) tips += 0.5;
    const money = people * FEE[s.chapter - 1]! * this.mods.money * (1 + tips);
    this.earn(money); s.stats.served += people; s.remaining = Math.max(0, s.remaining - people); this.state.batch.people += people;
    s.tally.servedBy[by] = (s.tally.servedBy[by] ?? 0) + people;
    this.emit('served', { uid, people, money, golden });
    while (s.chapter < 6 && s.remaining <= CHAPTER_END[s.chapter - 1]!) { s.chapter++; s.permits++; this.dirty = true; this.emit('chapter', { chapter: s.chapter }); }
    if (s.remaining <= 0 && s.finale === 'none') this.setFinale('need27B');
  }

  // ---------- tick ----------
  /** Always advances one SIM_DT; a variable step would break lockstep. */
  tick(_dt?: number): void {
    const s = this.state, mods = this.mods, now = this.now;
    s.tick++; s.time = s.tick * DT;
    if (this.dirty) this.aggregate();
    for (const k in s.buffs) { const id = k as keyof typeof s.buffs; if (s.buffs[id] > 0) s.buffs[id] = Math.max(0, s.buffs[id] - DT); }
    const demand = this.sums.demand;
    now.power = demand > 0 ? Math.max(Math.min(1, mods.powerFloor), Math.min(1, this.sums.supply / demand)) : 1;
    const moodGoal = this.sums.mood + (s.buffs.child > 0 ? 15 : 0) + (s.buffs.confetti > 0 ? 6 * mods.confettiPower : 0);
    const moodGap = Math.min(100, Math.max(0, mods.moodFloor, moodGoal)) - s.mood;
    s.mood += Math.abs(moodGap) < 0.01 ? moodGap : moodGap * (DT / 15); // arrives, instead of creeping up to a goal of exactly 60 for ever
    const flow = (mods.flowBase + this.sums.flow) * flowDistance(s.chapter, s.remaining) * mods.flowMult * (1 + mods.flowMood * (s.mood / 100)) * (s.buffs.bus > 0 ? 2 : 1);
    s.crowd = Math.min(Math.max(20, flow * 8) * mods.crowdCap, s.crowd + flow * DT);
    now.cheer = 1 + ((s.mood - 50) / 100) * (s.mood > 50 ? mods.moodPower : 1);
    now.hurry = mods.speedAll * (s.buffs.gong > 0 ? 1.5 : 1) * (s.buffs.metronome > 0 ? 1.25 : 1);
    now.lunch = s.buffs.lunch > 0 ? 1.5 : 1;

    this.land();
    // Counters first and in rotation, so that scarce people are shared fairly.
    const counters = this.lay.counters; let need = 0;
    for (let i = 0; i < counters.length; i++) { const n = counters[(i + s.tick) % counters.length]!; if (!this.jammed(n)) need += this.stepCounter(n); }
    if (s.crowd > flow) need = Math.min(need, flow); // people stand ready, so flow is not what the counters lack
    const order = this.lay.order;
    for (let i = 0; i < order.length; i++) { const n = order[i]!; if (n.role !== 'counter' && !this.jammed(n)) this.stepNode(n); }
    const pace = INTERN_SPEED * mods.internSpeed * now.cheer * now.lunch;
    for (let i = 0; i < s.interns.length; i++) this.stepIntern(s.interns[i]!, s.jobs[i]!, pace);

    const r = s.rates, k = DT / 4;
    r.peoplePerSec += (this.state.batch.people / DT - r.peoplePerSec) * k; r.moneyPerSec += (this.state.batch.money / DT - r.moneyPerSec) * k;
    s.batch.people = 0; s.batch.money = 0;
    r.powerSupply = this.sums.supply; r.powerDemand = demand; r.flowSupply = flow; r.flowDemand += (need - r.flowDemand) * k;
    this.stepEvents();
    if (s.tick % 10 === 0) { this.stepObjective(); this.stepMilestones(); }
    if (s.tick % 20 === 0) this.stepAchievements();
    if (s.finale === 'handOver') { if (++s.finaleTicks >= HAND_OVER_TICKS) this.setFinale('ending'); }
    else if (s.finale === 'ending' && ++s.finaleTicks >= ENDING_TICKS) this.setFinale('done');
  }
  private aggregate(): void {
    const a = this.sums, mods = this.mods, s = this.state; a.supply = a.demand = a.flow = 0; a.mood = mods.moodBase - 6 * (s.chapter - 1);
    for (const n of this.lay.nodes.values()) {
      const d = n.def, id = n.m.def, lv = LEVEL_SPEED[n.m.level - 1]!;
      if (d.power > 0) a.supply += d.power * lv * mods.powerMult * (id === 'windmill' ? mods.windMult : id === 'fileFurnace' ? mods.furnaceMult : 1);
      else a.demand -= d.power * LEVEL_POWER[n.m.level - 1]! * mods.powerUse;
      if (d.mood) a.mood += d.mood > 0 ? d.mood * lv * (id === 'officeCat' ? mods.catMult : 1) : d.mood;
    }
    const power = a.demand > 0 ? Math.min(1, a.supply / a.demand) : 1;
    for (const n of this.lay.nodes.values()) if (n.def.flow) a.flow += n.def.flow * LEVEL_SPEED[n.m.level - 1]! * (POLITE.has(n.m.def) ? mods.politeFlow : mods.wildFlow) * (n.def.power < 0 ? power : 1);
    this.dirty = false;
  }
  private jammed(n: Node): boolean {
    if (n.x.jam <= 0) return false;
    n.x.jam = Math.max(0, n.x.jam - DT); n.m.status = 'jammed'; return true;
  }
  private stepNode(n: Node): void {
    const m = n.m, mods = this.mods, { power, hurry } = this.now, base = LEVEL_SPEED[m.level - 1]! * hurry * (n.def.power < 0 ? power : 1);
    switch (n.role) {
      case 'belt': this.stepBelt(n, Math.min(0.9, BELT_SPEED[m.def as keyof typeof BELT_SPEED] * LEVEL_SPEED[m.level - 1]! * mods.beltSpeed * DT)); break;
      case 'maker': {
        let v = base * mods[SPEED_STAT[n.def.category as keyof typeof SPEED_STAT]];
        if (n.def.manual) v *= mods[AUTO[m.def as keyof typeof AUTO]] > 0 ? (mods.internManual > 0 && this.state.interns.length > 0 ? 1 : AUTO_SPEED) : 0;
        this.stepMaker(n, v); this.unload(n); break;
      }
      case 'loft': this.cycle(n, base, () => m.input.length > 0, () => this.consume(n, mods.pigeonValue, false)); break;
      case 'tube': case 'cannon': this.stepSender(n, base * mods.tubeSpeed); this.unload(n); break;
      case 'storage': this.unload(n); m.status = m.output.length >= this.outCap(n) ? 'outputBlocked' : 'ok'; break;
      case 'gadget': m.progress = Math.min(1, m.progress + DT / n.def.cycle); m.status = m.progress >= 1 ? 'idle' : 'ok'; break;
      default: m.status = n.def.power < 0 && power < 0.75 ? 'noPower' : 'ok';
    }
  }
  private setStatus(n: Node, lack: MachineStatus): void {
    if (lack === 'ok') { n.x.starve = 0; n.m.status = n.def.power < 0 && this.now.power < 0.75 ? 'noPower' : 'ok'; return; }
    if (n.x.starve < PATIENCE) n.x.starve += DT; else n.m.status = lack;
  }
  private cycle(n: Node, speed: number, can: () => boolean, work: () => void, lack: MachineStatus = 'noInput'): void {
    const m = n.m;
    if (!can()) { m.progress = 0; this.setStatus(n, lack); return; }
    m.progress += (DT * speed) / n.def.cycle;
    while (m.progress >= 1) { work(); m.progress -= 1; if (!can()) { m.progress = 0; break; } }
    this.setStatus(n, 'ok');
  }
  private stepMaker(n: Node, speed: number): void {
    const m = n.m, cap = this.outCap(n), needs = !!n.def.consumes;
    if (m.output.length >= cap) { this.setStatus(n, 'outputBlocked'); return; } // keeps its progress
    if (needs && !m.input.length) { m.progress = 0; this.setStatus(n, 'noInput'); return; }
    if (speed <= 0) { m.progress = 0; this.setStatus(n, 'idle'); return; }
    m.progress += (DT * speed) / n.def.cycle;
    while (m.progress >= 1) {
      if (m.output.length >= cap) { m.progress = 1; break; }
      if (needs && !m.input.length) { m.progress = 0; break; }
      this.make(n, 1); m.progress -= 1;
    }
    this.setStatus(n, 'ok');
  }
  /** Returns the people per second this counter could serve. */
  private stepCounter(n: Node): number {
    const m = n.m, s = this.state, mods = this.mods, { power, hurry, cheer, lunch } = this.now;
    if (!m.input.length) { m.progress = 0; this.setStatus(n, 'noInput'); return 0; }
    const speed = LEVEL_SPEED[m.level - 1]! * hurry * (n.def.power < 0 ? power : 1) * mods.speedCounter * cheer * lunch * (1 + n.neighbours * mods.counterAdjacency);
    const could = (speed / n.def.cycle) * mods.counterBatch * this.covers() * s.avgValue * (COUNTER_COVER[m.def] ?? 1);
    if (s.crowd <= 0) { this.setStatus(n, 'noPeople'); return could; }
    m.progress += (DT * speed) / n.def.cycle;
    while (m.progress >= 1) {
      if (!m.input.length) { m.progress = 0; break; }
      if (s.crowd <= 0) { m.progress = 1; break; }
      for (let i = 0; i < mods.counterBatch && m.input.length; i++) this.consume(n, COUNTER_COVER[m.def] ?? 1, true);
      m.progress -= 1;
    }
    this.setStatus(n, 'ok'); return could;
  }
  /** People covered by a form of value 1. */
  private covers(): number { return this.mods.peoplePerForm * caseCover(this.state.chapter, this.state.remaining); }
  private consume(n: Node, factor: number, queue: boolean): void {
    const it = n.m.input.shift()!, s = this.state; s.tally.consumed++;
    const value = it.value * (it.kind === 'stamped' ? 1 : this.mods.acceptUnstamped), people = value * this.covers() * factor;
    if (queue && s.tally.handsFree === 0) { const i = s.touched.indexOf(it.id); if (i >= 0) s.touched.splice(i, 1); else { s.tally.handsFree++; s.touched = []; } }
    if (queue) { s.crowd -= people; s.avgValue += (value - s.avgValue) * 0.02; }
    this.serve(n.m.uid, n.m.def, people, it.golden);
  }
  private unload(n: Node): void {
    const m = n.m;
    for (let i = 0; i < n.outs.length; i++) {
      const o = n.outs[i]; if (!o) continue;
      // Belts take what fits; machines and shelves can take several items per tick.
      for (let k = 0; k < 4 && m.output.length; k++) { if (!this.pass(m.output[0]!, o, 0.2)) break; m.output.shift(); if (o.node.role === 'belt') break; }
    }
  }
  private stepBelt(n: Node, v: number): void {
    const m = n.m, b = m.belt, outs = n.outs, split = m.def === 'splitter';
    for (let i = 0; i < b.length;) {
      const it = b[i]!;
      if (i > 0) { const t = Math.min(it.t + v, b[i - 1]!.t - BELT_GAP); if (t > it.t) it.t = t; i++; continue; }
      const t = it.t + v; if (t < 1) { it.t = t; i++; continue; }
      let gone = false;
      let to: Node | undefined;
      if (!split) { const o = outs[0]; gone = !!o && this.pass(it.item, o, t - 1); to = o?.node; }
      else for (let k = 0; k < outs.length && !gone; k++) {
        const j = (n.x.rr + k) % outs.length, o = outs[j];
        if (o && this.pass(it.item, o, t - 1)) { gone = true; to = o.node; n.x.rr = (j + 1) % outs.length; }
      }
      if (gone) { b.shift(); if (to && to.role !== 'belt') this.state.tally.belted++; } else { it.t = 1; i++; }
    }
    m.status = !b.length ? 'idle' : b.length >= 4 && b[0]!.t >= 1 ? 'outputBlocked' : 'ok';
  }
  private stepSender(n: Node, speed: number): void {
    const m = n.m, s = this.state;
    if (m.link === null) {
      if (n.role === 'tube') { while (m.input.length && m.output.length + n.inc < this.outCap(n)) m.output.push(m.input.shift()!); this.setStatus(n, 'ok'); return; }
      if (this.mods.cannonQueue <= 0) { m.progress = 0; m.status = 'idle'; return; }
      const next = () => m.input.findIndex((q) => q.kind === 'stamped');
      this.cycle(n, speed, () => next() >= 0, () => {
        for (let k = 0; k < CANNON_SALVO; k++) {
          const i = next(); if (i < 0) break;
          const it = m.input.splice(i, 1)[0]!; s.tally.consumed++; s.tally.cannonShots++;
          this.emit('launched', { from: m.uid, to: m.uid, item: it });
          this.serve(m.uid, m.def, it.value * this.covers() * this.mods.cannonQueue, it.golden);
        }
      });
      return;
    }
    const to = this.lay.nodes.get(m.link)!;
    const can = () => m.input.length > 0 && to.x.jam <= 0 && this.accepts(to, m.input[0]!)
      && (to.role === 'tube' ? this.outCap(to) - to.m.output.length - to.inc : this.room(to)) > 0;
    const salvo = n.role === 'cannon' ? CANNON_SALVO : 1;
    this.cycle(n, speed, can, () => {
      for (let k = 0; k < salvo && can(); k++) {
        const it = m.input.shift()!; to.inc++;
        s.flights.push({ item: it, from: m.uid, to: to.m.uid, at: s.tick + Math.ceil(flightTime(n.cx, n.cz, to.cx, to.cz) / DT) });
        if (n.role === 'cannon') s.tally.cannonShots++; else s.tally.tubeSends++;
        this.emit('launched', { from: m.uid, to: to.m.uid, item: it });
      }
    }, m.input.length ? 'outputBlocked' : 'noInput');
  }
  private land(): void {
    const s = this.state; let w = 0;
    for (let i = 0; i < s.flights.length; i++) {
      const f = s.flights[i]!;
      if (f.at > s.tick) { s.flights[w++] = f; continue; }
      const n = this.lay.nodes.get(f.to); if (!n) { this.discard([f.item]); continue; }
      n.inc--; if (n.role === 'tube' || n.role === 'storage') n.m.output.push(f.item); else n.m.input.push(f.item);
    }
    s.flights.length = w;
  }

  // ---------- interns ----------
  private syncInterns(): void {
    const s = this.state, per = this.mods.internCount, have = new Map<number, number>();
    for (let i = 0; i < s.interns.length;) {
      const n = s.interns[i]!, home = s.machines.get(n.home), c = have.get(n.home) ?? 0;
      if (!home || c >= home.level + per) { this.release(s.jobs[i]!); s.interns.splice(i, 1); s.jobs.splice(i, 1); this.discard(n.carrying); }
      else { have.set(n.home, c + 1); i++; }
    }
    for (const m of s.machines.values()) if (m.def === 'internOffice') for (let c = have.get(m.uid) ?? 0; c < m.level + per; c++) {
      const x = (m.x + 1) * 2, z = (m.y + 1) * 2; s.interns.push({ uid: s.nextId++, home: m.uid, x, z, tx: x, tz: z, carrying: [] });
      s.jobs.push({ src: 0, dst: 0, phase: 0, n: 0, wait: 0.2 + 0.13 * c });
    }
  }
  private release(j: Job): void {
    const d = this.lay.nodes.get(j.dst), q = this.lay.nodes.get(j.src);
    if (j.phase > 0 && d) d.inc -= j.n;
    if (j.phase === 1 && q) q.claimed -= j.n;
    j.phase = 0; j.n = 0;
  }
  private stepIntern(n: Intern, j: Job, pace: number): void {
    if (j.phase === 0) { if ((j.wait -= DT) <= 0) this.findJob(n, j); }
    else {
      const dst = this.lay.nodes.get(j.dst), goal = j.phase === 1 ? this.lay.nodes.get(j.src) : dst;
      if (!goal || !dst) { this.release(j); j.wait = 0.3; return; }
      n.tx = goal.cx; n.tz = goal.cz;
      const dx = n.tx - n.x, dz = n.tz - n.z;
      if (Math.sqrt(dx * dx + dz * dz) <= goal.radius) {
        const load = j.phase === 1, k = j.n; this.release(j);
        if (load) {
          let got = 0; while (got < k && goal.m.output.length && goal.m.output[0]!.id !== this.state.form27 && this.accepts(dst, goal.m.output[0]!)) { n.carrying.push(goal.m.output.shift()!); got++; }
          if (got) { j.phase = 2; j.n = got; dst.inc += got; }
          j.wait = 0.3;
        } else {
          while (n.carrying.length && this.room(dst) > 0 && this.accepts(dst, n.carrying[0]!)) { this.insert(dst, n.carrying.shift()!, 2, 0); this.state.tally.hauled++; }
          j.wait = 0.2;
        }
        return;
      }
    }
    const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > 0.05) { const k = Math.min(1, (pace * DT) / d); n.x += dx * k; n.z += dz * k; }
  }
  /** Interns put nothing on a shelf or into a tube that the machine at its end cannot use: one wrong sheet would block the line. */
  private leadsOn(d: Node, it: Item): boolean {
    if (d.role !== 'storage' && d.role !== 'tube' && d.role !== 'cannon') return true;
    return d.wants === it.kind || (d.role === 'storage' && !d.linked);
  }
  /** Best place for an item: near, not already served by a belt, not already full. Shelves are the last resort. */
  private findSink(it: Item, from: Node | null, x: number, z: number): { node: Node | null; cost: number } {
    let node: Node | null = null, cost = 1e9;
    for (const d of this.lay.stations) {
      if (d === from || d.x.jam > 0 || (d.role === 'storage' && from?.role === 'storage') || !this.accepts(d, it) || !this.leadsOn(d, it) || this.room(d) < 1) continue;
      const dx = d.cx - x, dz = d.cz - z;
      const w = Math.sqrt(dx * dx + dz * dz) + (d.fed ? 20 : 0) + (d.role === 'storage' ? 40 : 0) + 3 * (d.m.input.length + d.inc);
      if (w < cost) { cost = w; node = d; }
    }
    return { node, cost };
  }
  private findJob(n: Intern, j: Job): void {
    if (n.carrying.length) {
      const d = this.findSink(n.carrying[0]!, null, n.x, n.z).node; if (!d) { j.wait = 0.5; return; }
      j.src = 0; j.dst = d.m.uid; j.phase = 2; j.n = Math.min(n.carrying.length, this.room(d)); d.inc += j.n; return;
    }
    const cap = Math.floor(this.mods.internCarry); let src: Node | null = null, dst: Node | null = null, best = 1e9;
    for (const q of this.lay.stations) {
      const have = q.m.output.length - q.claimed; if (have <= 0 || q.m.output[0]!.id === this.state.form27) continue; // 27B is the players' business
      if (q.linked && q.m.output.length < this.outCap(q) * 0.75) continue; // the belt does it
      const dx = q.cx - n.x, dz = q.cz - n.z, near = Math.sqrt(dx * dx + dz * dz) - 2 * Math.min(have, cap); if (near >= best) continue;
      const d = this.findSink(q.m.output[0]!, q, q.cx, q.cz); if (!d.node) continue;
      if (near + d.cost < best) { best = near + d.cost; src = q; dst = d.node; }
    }
    if (!src || !dst) { const h = this.lay.nodes.get(n.home); if (h) { n.tx = h.cx; n.tz = h.cz + 2.6; } j.wait = 0.8; return; }
    j.src = src.m.uid; j.dst = dst.m.uid; j.phase = 1; j.n = Math.min(cap, src.m.output.length - src.claimed, this.room(dst)); src.claimed += j.n; dst.inc += j.n;
  }

  // ---------- events ----------
  private stepEvents(): void {
    const s = this.state, e = s.event;
    if (e) {
      e.remaining -= DT; if (e.remaining > 0) return;
      s.event = null; s.eventMachine = null; s.nextEvent = (90 + this.rand() * 70) / this.mods.eventRate;
      if (!e.done) this.emit('eventEnd', { id: e.id, success: false });
      return;
    }
    if (s.finale !== 'none' && s.finale !== 'done') return;
    s.nextEvent -= DT; if (s.nextEvent > 0) return;
    const jam = [...this.lay.nodes.values()].filter((n) => (n.role === 'maker' || n.role === 'counter') && !n.def.manual);
    const list = EVENT_IDS.filter((id) => EVENT_CHAPTER[id] <= s.chapter && (id !== 'paperJam' || jam.length > 0));
    const id = list[Math.floor(this.rand() * list.length)]!, time = EVENT_TIME[id];
    let x = -12 + this.rand() * 24, z = 37; // in front of the throwing strand, outside every build zone
    if (id === 'paperJam') {
      const n = jam[Math.floor(this.rand() * jam.length)]!; s.eventMachine = n.m.uid; n.x.jam = this.mods.selfRepair > 0 ? 3 : time; x = n.cx; z = n.cz;
    }
    s.event = { id, remaining: time, duration: time, x, z, done: false }; this.emit('eventStart', { id });
    if (id === 'paperJam' && this.mods.selfRepair > 0) this.winEvent(null);
  }
  private winEvent(p: PlayerState | null): void {
    const s = this.state, e = s.event!, id = e.id, permit = id === 'inspector' && s.inspectorPermits < INSPECTOR_PERMITS;
    const base = Math.max(EVENT_BASE[s.chapter - 1]!, s.rates.moneyPerSec * EVENT_SECONDS) * this.mods.eventReward;
    e.done = true; e.remaining = 2.5; s.tally.events[id] = (s.tally.events[id] ?? 0) + 1; s.tally.eventsWon++;
    let share = 1;
    if (id === 'lunchBreak') { s.buffs.lunch = 40; share = 0.3; }
    else if (id === 'tourBus') { s.buffs.bus = 40; share = 0.3; }
    else if (id === 'lostChild') { s.buffs.child = 120; share = 0.6; }
    else if (permit) { s.inspectorPermits++; s.permits++; share = 0.3; }
    else if (id === 'goldenApplicant') {
      s.buffs.gold = 30; share = 0.6;
      if (p && p.carry.length < s.player.carryMax) { const it = this.newItem('stamped', 2, false); this.gild(it); p.carry.push(it); this.emit('carry', { player: p.id, reason: 'take' }); }
    }
    this.earn(Math.round(base * share)); this.emit('eventEnd', { id, success: true });
  }

  // ---------- progress ----------
  private stepMilestones(): void { const s = this.state; while (s.milestone < PERMIT_MILESTONES.length && s.stats.served >= PERMIT_MILESTONES[s.milestone]!) { s.milestone++; s.permits++; } }
  private stepAchievements(): void {
    const s = this.state; if (s.achievements.length >= ACHIEVEMENTS.length) return;
    for (const a of ACHIEVEMENTS) if (!s.achievements.includes(a.id) && a.check(s)) { s.achievements.push(a.id); this.refresh(false); this.emit('achievement', { id: a.id }); }
  }
  private spot(where: MachineId | 'queue' | null): { x: number; z: number } | null {
    if (where === 'queue') return { x: FEEDER_FRONT.x, z: FEEDER_FRONT.z };
    if (where) for (const n of this.lay.nodes.values()) if (n.m.def === where) return { x: n.cx, z: n.cz };
    return null;
  }
  private setObjective(id: string, current: number, target: number, marker: { x: number; z: number } | null): void {
    const s = this.state, fresh = s.objective?.id !== id; s.objective = { id, current, target, marker };
    if (fresh) this.emit('objective', { id });
  }
  private stepObjective(): void {
    const s = this.state;
    if (s.finale !== 'none') {
      const f = s.finale;
      if (f === 'ending' || f === 'done') { if (s.objective) { s.objective = null; this.emit('objective', { id: null }); } return; }
      if (f === 'stamp27B') this.setObjective('finaleStamp', 0, 1, { ...FINALE_POS });
      else if (f === 'need27B' && s.form27 !== null) this.setObjective('finalePrint', 0, 1, this.spot('rotaryPress') ?? this.spot('printer') ?? this.spot('handPress'));
      else this.setObjective(f === 'handOver' ? 'finaleHandOver' : 'finaleTalk', 0, 1, f === 'handOver' ? null : { ...FINALE_POS });
      return;
    }
    while (s.objectiveIndex < OBJECTIVES.length) {
      const o = OBJECTIVES[s.objectiveIndex]!, v = Math.min(o.target, o.progress(s));
      if (v < o.target && !(o.id === `chapter${o.chapter}` && s.chapter > o.chapter)) { this.setObjective(o.id, v, o.target, this.spot(o.marker)); return; }
      s.objectiveIndex++; if (s.objective?.id === o.id) this.earn(o.reward); // goals met before they came up pay nothing
    }
  }

  // ---------- finale ----------
  private setFinale(f: FinalePhase): void { const s = this.state; if (s.finale === f) return; s.finale = f; s.finaleTicks = 0; this.emit('finale', { phase: f }); this.stepObjective(); }
  /**
   * need27B: collect the blank at Counter 1. stamp27B: stamp the printed form there, by hand, which also hands it in.
   * handOver and ending are the ceremony; they run on the clock and end by themselves.
   */
  private finaleAction(grade: unknown, p: PlayerState, dry: boolean): CommandResult {
    const s = this.state, held = s.form27 === null ? -1 : p.carry.findIndex((i) => i.id === s.form27);
    if (grade !== undefined && !isGrade(grade)) return fail('invalid');
    switch (s.finale) {
      case 'need27B': {
        if (s.form27 !== null) return fail('blocked'); if (p.carry.length >= s.player.carryMax) return fail('full'); if (dry) return OK;
        const it = this.newItem('paper', 27, true); s.form27 = it.id; p.carry.push(it); this.emit('carry', { player: p.id, reason: 'take' }); this.stepObjective(); return OK;
      }
      case 'stamp27B': {
        if (held < 0) return fail('empty'); if (!grade) return fail('invalid'); if (dry) return OK;
        if (grade === 'miss') return OK;
        p.carry.splice(held, 1); s.tally.consumed++; s.form27 = null;
        this.emit('carry', { player: p.id, reason: 'put' }); this.setFinale('handOver'); return OK;
      }
      case 'handOver': case 'ending': return fail('blocked');
      default: return fail('locked');
    }
  }
}
