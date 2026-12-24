/** Fake sim and host after types.ts, so every screen can be opened without the other modules. */
import { MACHINES } from '@/content/machines';
import { LOCAL_PLAYER, MACHINE_IDS, SIM_DT, type CommandResult, type GameState, type Item, type Machine, type MachineId, type MachineStatus, type NetSession, type PlayerState, type PlayerView, type Presence, type Settings, type Sim, type SimEvents, type Target, type UiHost } from '@/shared/types';
import { register, t } from '@/shared/i18n';

let id = 1;
export const item = (kind: Item['kind'], value = 1, golden = false): Item => ({ id: id++, kind, value, golden, refinements: golden ? ['sealed'] : value > 1 ? ['laminated'] : [] });
const mach = (def: MachineId, x: number, y: number, status: MachineStatus = 'ok', level = 1): Machine => ({ uid: id++, def, x, y, dir: 0, level, progress: 0.4, input: [], output: [], belt: [], status, link: null });

/** Chapters 1..6 with plausible numbers. */
export function fakeState(chapter = 3): GameState {
  const c = Math.min(6, Math.max(1, chapter)) - 1;
  const machines = new Map<number, Machine>(); const add = (m: Machine) => machines.set(m.uid, m);
  add(mach('wasteBin', 0, 10)); add(mach('handPress', 1, 10, 'idle')); add(mach('stampDesk', 2, 10, 'noInput')); add(mach('foldingTable', 4, 10, 'noInput'));
  if (c > 0) { for (let i = 0; i < 14; i++) add(mach('belt', i - 6, 8)); for (let i = 0; i < 3; i++) add(mach('printer', i, 5, i ? 'ok' : 'noPower', 1 + i)); for (let i = 0; i < 4; i++) add(mach('stampBot', i, 3, i > 1 ? 'noInput' : 'ok', 2)); add(mach('counter', 8, 3, 'noInput', 3)); add(mach('counter', 11, 3, 'noPeople')); add(mach('hamsterWheel', -6, 4)); }
  if (c > 1) { add(mach('paperMill', -12, 4, 'jammed')); add(mach('laminator', -8, 4)); add(mach('internOffice', -14, 8)); add(mach('officeCat', -15, 8)); add(mach('windmill', -20, 0)); add(mach('doubleCounter', 12, 8)); }
  const P = (pid: string, name: string, color: number, n = 0): [string, PlayerState] => [pid, { id: pid, name, color, online: true, carry: Array.from({ length: n }, () => item('form')) }];
  return {
    version: 1, time: [180, 1300, 3100, 5200, 7600, 9400][c]!, remaining: [999_842, 996_310, 947_218, 731_405, 288_016, 41_207][c]!, money: [46, 1840, 18_700, 412_000, 6_840_000, 92_000_000][c]!, permits: [0, 2, 3, 4, 5, 6][c]!, chapter,
    machines, interns: [], upgrades: {}, ownedPermits: [], achievements: [],
    players: new Map([P(LOCAL_PLAYER, 'Clerk', 0x3f7fd0, 7)]),
    mood: [50, 62, 71, 38, 84, 90][c]!, rates: { peoplePerSec: [0.4, 6.2, 48, 310, 2400, 5100][c]!, moneyPerSec: [0.5, 21, 310, 6400, 88_000, 640_000][c]!, powerSupply: [0, 10, 75, 420, 1900, 4000][c]!, powerDemand: [0, 7, 92, 360, 1740, 3100][c]!, flowSupply: [2, 8, 40, 260, 2600, 6000][c]!, flowDemand: [1, 7, 52, 340, 2500, 5200][c]! },
    player: { carryMax: 12, walkSpeed: 5, jump: 1.2, reach: 3, throwPower: 1, stampSpeed: 1, perfectWindow: 0.12 },
    rng: 1, nextId: 9999, event: null, objective: { id: 'stampFirst', current: 14, target: 25, marker: { x: 12, z: -8 } }, finale: 'none', shift: 0,
    stats: { served: 52_782, earned: 184_300, stamped: 4120, perfect: 1288, thrown: 214, built: 96, shoved: 41 },
  };
}
export interface FakeSim extends Sim { state: GameState; emit<K extends keyof SimEvents>(k: K, e: SimEvents[K]): void; live: boolean }
export function fakeSim(chapter: number): FakeSim {
  const subs = new Map<string, Set<(e: never) => void>>(); let state = fakeState(chapter);
  const sim: FakeSim = {
    get state() { return state; }, set state(s) { state = s; }, me: LOCAL_PLAYER, live: false,
    emit(k, e) { subs.get(k)?.forEach((f) => (f as (e: unknown) => void)(e)); },
    tick(dt) { state.time += dt; if (!sim.live) return; state.money += state.rates.moneyPerSec * dt; state.remaining = Math.max(0, state.remaining - state.rates.peoplePerSec * dt); },
    dispatch(cmd): CommandResult {
      const v = sim.validate(cmd, LOCAL_PLAYER); if (!v.ok) return v;
      if (cmd.type === 'buyUpgrade') { state.money -= sim.upgradeCost(cmd.id); const level = state.upgrades[cmd.id] = (state.upgrades[cmd.id] ?? 0) + 1; sim.emit('upgrade', { id: cmd.id, level }); }
      if (cmd.type === 'buyPermit') { state.ownedPermits.push(cmd.id); state.permits--; sim.emit('permit', { id: cmd.id }); }
      if (cmd.type === 'levelUp') state.machines.get(cmd.uid)!.level++;
      return { ok: true };
    },
    apply: (c) => sim.dispatch(c),
    validate: (cmd) => cmd.type === 'buyUpgrade' && state.money < sim.upgradeCost(cmd.id) ? { ok: false, reason: 'money' } : { ok: true },
    checksum: () => 0,
    on(k, f) { let s = subs.get(k); if (!s) subs.set(k, s = new Set()); s.add(f as never); return () => { s.delete(f as never); }; },
    canBuild: () => ({ ok: true }), costOf: (d) => MACHINES[d].baseCost, levelCost: (u) => MACHINES[state.machines.get(u)!.def].baseCost * 3,
    upgradeCost: (u) => 40 * ((state.upgrades[u] ?? 0) + 1) * u.length, isUnlocked: (d) => MACHINES[d].chapter <= state.chapter,
    machineAt: () => undefined, save: () => btoa(JSON.stringify({ time: state.time })), load: () => true, reset: () => { state = fakeState(1); sim.emit('loaded', {}); },
  };
  return sim;
}
export interface FakePlayer extends PlayerView { target: Target; mode: PlayerView['mode']; stampRing: PlayerView['stampRing']; yaw: number; locked: boolean }
export interface FakeNet extends NetSession { status: NetSession['status']; error: NetSession['error']; room: string | null; pingMs: number; change(): void }
export function fakeHost(sim: FakeSim, icon: (d: MachineId) => string): UiHost & { player: FakePlayer; net: FakeNet } {
  const player: FakePlayer = {
    position: { x: 2, y: 1.7, z: 22 }, yaw: 0.4, target: null, mode: 'walk', stampRing: null, locked: true,
    startBuild: () => { player.mode = 'build'; }, cancelMode: () => { player.mode = 'walk'; }, setEnabled: () => {}, teleport: () => {}, update: () => {}, dispose: () => {},
  };
  let acc = 0; const fns = new Set<() => void>(); const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const net: FakeNet = {
    status: 'offline', error: null, room: null, pingMs: 34, sim, presence: new Map<string, Presence>(), change: () => fns.forEach((f) => f()),
    async host() { net.status = 'connecting'; net.error = null; net.change(); await wait(500); net.status = 'hosting'; net.room = 'A38-KLM'; net.change(); },
    async join() { net.status = 'connecting'; net.error = null; net.change(); await wait(500); net.status = 'error'; net.error = 'roomNotFound'; net.change(); throw new Error('roomNotFound'); },
    leave() { net.status = 'offline'; net.room = null; net.change(); }, sendPresence: () => {}, onChange(f) { fns.add(f); return () => { fns.delete(f); }; }, advance(dt) { acc += dt; while (acc >= SIM_DT) { sim.tick(SIM_DT); acc -= SIM_DT; } return acc / SIM_DT; },
  };
  const settings: Settings = { lang: 'en', quality: 'medium', master: 0.8, music: 0.5, sfx: 0.8, sensitivity: 1, fov: 75, invertY: false, reducedMotion: false };
  return { startBuild: (d) => player.startBuild(d), setMenuOpen: () => {}, settings, updateSettings: (p) => Object.assign(settings, p), save: () => {}, wipe: () => sim.reset(), exportSave: () => sim.save(), importSave: (s) => s.length > 10, icon, player, net };
}
/** Placeholder names while the content module is still missing. */
export function fallbackNames(): void {
  const d: Record<string, string> = {};
  for (const m of MACHINE_IDS) { d[`machine.${m}.name`] = m.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()); d[`machine.${m}.desc`] = 'Does one thing, does it thoroughly, and expects a signature for it.'; }
  d['objective.stampFirst'] = 'Stamp 25 forms'; for (let i = 1; i < 7; i++) d[`chapter.${i}.name`] = ['The End of the Queue', 'The Forecourt', 'The Park', 'The Terraces', 'The Tower', 'Counter 1'][i - 1]!;
  for (const k in d) if (t(k) !== k) delete d[k];
  register('en', d);
}
