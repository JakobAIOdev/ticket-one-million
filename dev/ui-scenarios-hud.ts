/** Every state of the HUD. Chapter by query (?ch=1..6). */
import { en } from '@/content/i18n/en';
import { register } from '@/shared/i18n';
import type { Machine, MachineId, MachineStatus } from '@/shared/types';
import type { PlayerInfo } from '@/ui/hud/keys';
import { setLegendAge } from '@/ui/hud/feed';
import { clearToasts } from '@/ui/hud/toasts';
import { item } from './ui-fake';
import type { Scenes, Stage } from './ui-scenarios';

const OBJ = [['stampForms', 1, 3], ['serve1500', 940, 1500], ['laminate', 14, 50], ['chapter4', 268_595, 400_000], ['goldSeal', 212, 300], ['chapter6', 958_793, 1_000_000]] as const;
const SPOTS = [{ x: 5, z: 21 }, { x: 18, z: 8 }, { x: -15, z: 9 }, null, { x: -40, z: -20 }, null];
/** Plays, with an objective that fits the chapter. */
function play(s: Stage): void {
  register('en', en); // the page's stand-in names are registered after the real ones
  const g = s.sim.state, c = Math.min(6, Math.max(1, g.chapter)) - 1, [id, current, target] = OBJ[c]!;
  g.objective = { id, current, target, marker: SPOTS[c]! }; s.host.player.position.x = 0; s.host.player.position.z = 30; s.ui.open('none');
}
const info = (s: Stage, p: PlayerInfo) => Object.assign(s.host.player, p);
function look(s: Stage, def: MachineId, status: MachineStatus, o: Partial<Machine> = {}): Machine {
  const m: Machine = { uid: 5000, def, x: 0, y: 8, dir: 0, level: 1, progress: 0, input: [], output: [], belt: [], status, link: null, ...o };
  s.sim.state.machines.set(m.uid, m); s.host.player.target = { kind: 'machine', uid: m.uid, distance: 2 };
  return m;
}
const carry = (s: Stage, items: ReturnType<typeof item>[]) => { s.sim.state.players.get(s.sim.me)!.carry = items; };
const many = (n: number, k: 'paper' | 'form' | 'stamped') => Array.from({ length: n }, () => item(k));
const machine = (def: MachineId, status: MachineStatus, o: Partial<Machine>, p: PlayerInfo, extra?: (s: Stage) => void) => (s: Stage) => { play(s); look(s, def, status, o); info(s, p); extra?.(s); };
/** The fake allows everything; levelling needs a purse check. */
const purse = (s: Stage) => { const v = s.sim.validate; s.sim.validate = (c, p) => (c.type === 'levelUp' && s.sim.state.money < s.sim.levelCost(c.uid) ? { ok: false, reason: 'money' } : v(c, p)); };
function event(s: Stage, left = 21): void {
  s.sim.state.event = { id: 'queueJumper', remaining: left, duration: 35, x: -12, z: 18, done: false };
  s.sim.emit('eventStart', { id: 'queueJumper' });
  const tick = s.sim.tick; s.sim.tick = (dt) => { tick(dt); const e = s.sim.state.event; if (e) e.remaining = Math.max(0, e.remaining - dt); };
}
const endEvent = (success: boolean) => (s: Stage) => { play(s); event(s, 3); setTimeout(() => { s.sim.state.event = null; s.sim.emit('eventEnd', { id: 'queueJumper', success }); }, 400); };
function coop(s: Stage): void {
  const add = (id: string, name: string, color: number) => s.sim.state.players.set(id, { id, name, color, online: true, carry: [] });
  add('p-2', 'Marlene', 1); add('p-3', 'Undersecretary Bartholomew the Third', 2); add('p-4', '<b>Bob</b>', 3);
  Object.assign(s.host.net, { status: 'hosting', room: 'A38-KLM', pingMs: 42 }); s.host.net.change(); s.sim.emit('players', {});
}
function slips(s: Stage): void {
  s.sim.emit('achievement', { id: 'perfect10' }); s.sim.emit('upgrade', { id: 'smallPrint', level: 2 }); s.sim.state.permits++;
}
function stream(s: Stage, perSec: number): void { setInterval(() => s.sim.emit('served', { uid: 1, people: 4 + Math.random() * 9, money: 60 + Math.random() * 90, golden: Math.random() < 0.004 }), 1000 / perSec); }
const ring = (t: number, window = 0.16) => (s: Stage) => { play(s); look(s, 'stampDesk', 'idle', { input: many(4, 'form') }); s.host.player.stampRing = { t, window }; };

export const scenes: Scenes = {
  hud: play,
  'hud-far': (s) => { play(s); s.sim.state.objective!.marker = { x: 30, z: 60 }; s.host.player.yaw = 0; },
  'hud-arrived': (s) => { play(s); s.sim.state.objective!.marker = { x: 1, z: 29 }; },
  'hud-event': (s) => { play(s); event(s); },
  'hud-event-won': endEvent(true),
  'hud-event-lost': endEvent(false),
  'hud-objective-done': (s) => { play(s); setTimeout(() => { s.sim.state.objective = { id: 'doubleCounter', current: 0, target: 1, marker: null }; s.sim.emit('objective', { id: 'doubleCounter' }); }, 400); },
  // machines
  'hud-target-machine': machine('printer', 'noInput', { level: 2 }, { action: null }, purse),
  'hud-target-jammed': machine('paperMill', 'jammed', { level: 3, output: many(5, 'paper') }, { action: 'fix' }, purse),
  'hud-target-manual': machine('stampDesk', 'idle', { input: many(4, 'form'), output: many(2, 'stamped') }, { action: 'put' }, purse),
  'hud-target-operate': machine('wasteBin', 'idle', {}, { action: 'operate' }, purse),
  'hud-target-levelup': machine('stampBot', 'ok', { level: 2, input: many(6, 'form'), output: many(3, 'stamped') }, { action: 'take' }, purse),
  'hud-target-poor': machine('stampHammer', 'noPower', { level: 4, input: many(8, 'form') }, { action: null }, (s) => { s.sim.state.money = 640; purse(s); }),
  'hud-target-top': machine('doubleCounter', 'noPeople', { level: 5, input: many(20, 'stamped') }, { action: null }),
  'hud-target-cannon': machine('formCannon', 'noInput', {}, { action: null }, purse),
  'hud-target-tunnel': machine('tunnel', 'ok', {}, { action: null }, purse),
  'hud-target-belt': machine('belt', 'ok', {}, { action: 'put' }, (s) => { const v = s.sim.validate; s.sim.validate = (c, p) => (c.type === 'levelUp' || c.type === 'take' ? { ok: false, reason: 'invalid' } : v(c, p)); }),
  'hud-target-slide': machine('slide', 'ok', {}, { action: 'ride' }, purse),
  // everyone else
  'hud-target-queue': (s) => { play(s); carry(s, many(5, 'stamped')); s.host.player.target = { kind: 'queue', x: 0, z: 38, distance: 2 }; },
  'hud-target-queue-unstamped': (s) => { play(s); s.sim.validate = (c) => (c.type === 'throwHit' ? { ok: false, reason: 'invalid' } : { ok: true }); s.host.player.target = { kind: 'queue', x: 0, z: 38, distance: 2 }; },
  'hud-target-player': (s) => { play(s); coop(s); s.host.player.target = { kind: 'player', id: 'p-3', distance: 2 }; },
  'hud-target-event': (s) => { play(s); event(s); s.sim.state.event!.x = 0; s.sim.state.event!.z = 28; s.host.player.target = { kind: 'event', distance: 2 }; },
  'hud-target-finale': (s) => { play(s); s.sim.state.remaining = 0; s.sim.state.finale = 'handOver'; s.sim.state.objective = { id: 'finaleHandOver', current: 0, target: 1, marker: { x: 0, z: -84 } }; s.host.player.target = { kind: 'finale', distance: 2 }; },
  // stamping
  'hud-stamp': ring(0.45), 'hud-stamp-hit': ring(0.93), 'hud-stamp-wide': ring(0.3, 0.4),
  'hud-stamp-run': (s) => { ring(0)(s); let t = 0; setInterval(() => { t += 1 / 72; if (t >= 0.96) { t = 0; s.sim.emit('stamped', { uid: 5000, grade: 'perfect', player: s.sim.me }); } s.host.player.stampRing = { t, window: 0.16 }; }, 16); },
  'hud-stamp-ok': (s) => { play(s); setInterval(() => s.sim.emit('stamped', { uid: 5000, grade: 'ok', player: s.sim.me }), 700); },
  'hud-stamp-miss': (s) => { ring(0.4)(s); setInterval(() => { s.host.player.stampRing = { t: 0.4, window: 0.16 }; setTimeout(() => { dispatchEvent(new MouseEvent('mousedown', { button: 0 })); s.host.player.stampRing = null; }, 60); }, 700); },
  // hands
  'hud-carry': (s) => { play(s); carry(s, [...many(6, 'stamped'), item('stamped', 5, true)]); },
  'hud-carry-one': (s) => { play(s); carry(s, many(1, 'paper')); },
  'hud-carry-full': (s) => { play(s); carry(s, [...many(8, 'paper'), ...many(4, 'form')]); },
  'hud-build': (s) => { play(s); s.host.player.mode = 'build'; info(s, { build: { def: 'stampHammer', moving: false, reason: null } }); },
  'hud-build-poor': (s) => { play(s); s.sim.state.money = 900; s.host.player.mode = 'build'; info(s, { build: { def: 'stampHammer', moving: false, reason: null } }); },
  'hud-build-blocked': (s) => { play(s); s.host.player.mode = 'build'; info(s, { build: { def: 'belt', moving: false, reason: 'zone' } }); },
  'hud-build-unnamed': (s) => { play(s); s.host.player.mode = 'build'; },
  'hud-demolish': (s) => { play(s); look(s, 'laminator', 'ok'); s.host.player.mode = 'demolish'; },
  'hud-link': (s) => { play(s); const m = look(s, 'counter', 'ok'); s.sim.state.machines.set(5001, { ...m, uid: 5001, def: 'formCannon' }); s.host.player.mode = 'link'; info(s, { linkFrom: 5001 }); },
  // feedback
  'hud-toasts': (s) => { play(s); setTimeout(() => slips(s), 200); },
  'hud-toasts-merged': (s) => { play(s); setTimeout(() => { for (const id of ['smallPrint', 'fees', 'oiling']) s.sim.emit('upgrade', { id, level: 1 }); s.sim.emit('chapter', { chapter: 4 }); }, 200); },
  'hud-coop': (s) => { play(s); coop(s); },
  'hud-coop-lost': (s) => { play(s); coop(s); s.host.net.status = 'reconnecting'; s.host.net.change(); },
  'hud-served': (s) => { s.sim.live = true; play(s); stream(s, 300); },
  'hud-served-slow': (s) => { s.sim.live = true; play(s); setInterval(() => s.sim.emit('served', { uid: null, people: 1, money: 1, golden: false }), 900); },
  /** Steady single steps, to watch the flaps. */
  'hud-flap': (s) => { play(s); s.sim.state.remaining = 1_000_000; setInterval(() => { s.sim.state.remaining -= 1; }, 500); },
  'hud-loaded': (s) => { play(s); setTimeout(() => { s.sim.state.remaining = 123_456; s.sim.state.money = 777; s.sim.state.objective = { id: 'megaCounter', current: 0, target: 1, marker: null }; s.sim.emit('loaded', {}); }, 300); },
  'hud-legend-small': (s) => { setLegendAge(99); play(s); },
  'hud-help': (s) => { s.sim.state.stats.perfect = 0; ring(0.45)(s); },
  'hud-unlocked': (s) => { play(s); s.host.player.locked = false; },
  'hud-everything': (s) => {
    clearToasts(); play(s); coop(s); event(s); purse(s); s.sim.state.permits = 3; s.sim.live = true;
    for (let i = 5; i <= 8; i++) s.sim.state.players.set(`p-${i}`, { id: `p-${i}`, name: `Colleague ${i}`, color: i - 1, online: true, carry: [] });
    look(s, 'stampDesk', 'idle', { input: many(4, 'form'), output: many(2, 'stamped') }); info(s, { action: 'put' });
    carry(s, [...many(8, 'form'), item('form', 5, true)]); stream(s, 60); setTimeout(() => slips(s), 150);
  },
};
