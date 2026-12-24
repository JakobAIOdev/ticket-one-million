/** A tiny deterministic Sim for network tests: a few commands, seeded randomness, real side effects per tick. */
import { LOCAL_PLAYER, MACHINE_IDS } from '../src/shared/types';
import type { Command, CommandResult, GameState, Item, Machine, PlayerId, Sim, SimEvents } from '../src/shared/types';

const START_MONEY = 500;

function freshState(seed: number): GameState {
  return {
    version: 1, time: 0, remaining: 1_000_000, money: START_MONEY, permits: 0, chapter: 1,
    machines: new Map(), interns: [], upgrades: {}, ownedPermits: [], achievements: [],
    players: new Map([[LOCAL_PLAYER, { id: LOCAL_PLAYER, name: '', color: 0, online: true, carry: [] }]]),
    mood: 50, rates: { peoplePerSec: 0, moneyPerSec: 0, powerSupply: 0, powerDemand: 0, flowSupply: 0, flowDemand: 0 },
    player: { carryMax: 5, walkSpeed: 5, jump: 1, reach: 3, throwPower: 1, stampSpeed: 1, perfectWindow: 0.1 },
    rng: seed >>> 0, nextId: 1, event: null, objective: null, finale: 'none', shift: 0,
    stats: { served: 0, earned: 0, stamped: 0, perfect: 0, thrown: 0, built: 0, shoved: 0 },
  };
}
const no = (reason: 'money' | 'blocked' | 'invalid' | 'empty' | 'full'): CommandResult => ({ ok: false, reason });

/** `ballast` makes saves big, to exercise chunked snapshots. eventAction throws on purpose. */
export function createFakeSim(seed = 1, ballast = 0): Sim {
  let s = freshState(seed);
  const handlers = new Map<string, Set<(e: never) => void>>();
  const emit = <K extends keyof SimEvents>(type: K, e: SimEvents[K]): void => { handlers.get(type)?.forEach((fn) => fn(e as never)); };
  const rand = (): number => (s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0);
  const at = (x: number, y: number): Machine | undefined => [...s.machines.values()].find((m) => m.x === x && m.y === y);
  const COST = 10;

  function check(cmd: Command, id: PlayerId): CommandResult {
    const p = s.players.get(id);
    if (cmd.type === 'join') return s.players.size < 64 ? { ok: true } : no('full');
    if (!p) return no('invalid');
    switch (cmd.type) {
      case 'build': return s.money < COST ? no('money') : at(cmd.x, cmd.y) ? no('blocked') : { ok: true };
      case 'demolish': case 'operate': case 'levelUp': return s.machines.has(cmd.uid) ? { ok: true } : no('invalid');
      case 'take': return !s.machines.get(cmd.uid)?.output.length ? no('empty') : p.carry.length >= 5 ? no('full') : { ok: true };
      case 'put': return !p.carry.length ? no('empty') : s.machines.has(cmd.uid) ? { ok: true } : no('invalid');
      case 'give': return !p.carry.length ? no('empty') : s.players.has(cmd.to) && cmd.to !== id ? { ok: true } : no('invalid');
      case 'throwHit': return p.carry.length ? { ok: true } : no('empty');
      default: return { ok: true };
    }
  }
  function apply(cmd: Command, id: PlayerId): CommandResult {
    const r = check(cmd, id);
    if (!r.ok) return r;
    const p = s.players.get(id);
    if (cmd.type === 'join') {
      if (p) { p.name = cmd.name; p.color = cmd.color; p.online = true; }
      else s.players.set(id, { id, name: cmd.name, color: cmd.color, online: true, carry: [] });
      emit('players', {});
      return r;
    }
    if (!p) return no('invalid');
    switch (cmd.type) {
      case 'leave': p.online = false; emit('players', {}); break;
      case 'build': {
        const uid = s.nextId++;
        s.machines.set(uid, { uid, def: cmd.def, x: cmd.x, y: cmd.y, dir: cmd.dir, level: 1, progress: 0, input: [], output: [], belt: [], status: 'ok', link: null });
        s.money -= COST; s.stats.built++;
        emit('built', { uid, player: id });
        return { ok: true, uid };
      }
      case 'demolish': s.machines.delete(cmd.uid); s.money += COST / 3; break;
      case 'levelUp': { const m = s.machines.get(cmd.uid); if (m) m.level++; break; }
      case 'operate': { const m = s.machines.get(cmd.uid); if (m) m.progress += (rand() % 100) / 700; break; }
      case 'take': { const m = s.machines.get(cmd.uid); while (m?.output.length && p.carry.length < 5) p.carry.push(m.output.pop() as Item); break; }
      case 'put': { const m = s.machines.get(cmd.uid); m?.input.push(...p.carry.splice(0, cmd.max)); break; }
      case 'give': s.players.get(cmd.to)?.carry.push(...p.carry.splice(0, cmd.max)); break;
      case 'dropCarry': p.carry = []; break;
      case 'throwHit': p.carry.pop(); s.remaining -= cmd.people; s.money += cmd.people * 0.37; break;
      case 'buyUpgrade': s.upgrades[cmd.id] = (s.upgrades[cmd.id] ?? 0) + 1; break;
      case 'shove': s.stats.shoved += rand() % 7; break;
      case 'eventAction': s.stats.thrown++; throw new Error('deliberate failure in a command');
      default: break;
    }
    return r;
  }
  const core = (): string => JSON.stringify({ ...s, machines: [...s.machines], players: [...s.players] });
  const pad = ballast ? `,"pad":"${'x'.repeat(ballast)}"}` : '}';
  const save = (): string => core().slice(0, -1) + pad;

  return {
    get state() { return s; },
    me: LOCAL_PLAYER,
    tick(dt) {
      s.time += dt;
      s.mood = (s.mood * 0.99) + (rand() % 100) / 100;
      for (const m of s.machines.values()) {
        m.progress += dt * m.level * 0.7;
        if (m.progress >= 1) {
          m.progress -= 1;
          s.money += 0.1 * m.level;
          if (m.output.length < 4) m.output.push({ id: s.nextId++, kind: 'paper', value: 1 + (rand() % 10) / 10, refinements: [], golden: rand() % 50 === 0 });
        }
      }
    },
    dispatch: (cmd) => apply(cmd, LOCAL_PLAYER),
    apply,
    validate: check,
    checksum() {
      const text = core();
      let h = 2166136261;
      for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
      return h >>> 0;
    },
    on(type, fn) {
      let set = handlers.get(type);
      if (!set) handlers.set(type, set = new Set());
      set.add(fn as (e: never) => void);
      return () => { set.delete(fn as (e: never) => void); };
    },
    canBuild: (_d, x, y) => (at(x, y) ? no('blocked') : { ok: true }),
    costOf: () => COST, levelCost: () => 0, upgradeCost: () => 0,
    isUnlocked: (d) => MACHINE_IDS.includes(d),
    machineAt: at,
    save,
    load(json) {
      try {
        const o = JSON.parse(json);
        if (o.version !== 1) return false;
        delete o.pad;
        s = { ...o, machines: new Map(o.machines), players: new Map(o.players) };
      } catch { return false; }
      emit('loaded', {});
      return true;
    },
    reset() { s = freshState(seed); emit('loaded', {}); },
  };
}
