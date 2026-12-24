/** Title, pause, settings, co-op, chapter cards, finale and credits in all their states. */
import { PLAYER_COLORS } from '@/shared/render';
import type { FinalePhase, NetError } from '@/shared/types';
import { act, stage } from '@/ui/screens/finale';
import { coopTab } from '@/ui/screens/coop';
import { settingsTab } from '@/ui/screens/settings';
import type { Act } from '@/ui/screens/logic';
import type { Scenes, Stage } from './ui-scenarios';

const click = (text: string, delay = 150) => setTimeout(() => { const b = [...document.querySelectorAll<HTMLElement>('.wn button')].filter((n) => n.textContent?.includes(text)).pop(); if (!b) throw new Error(`no button ${text}`); b.click(); }, delay);
const type = (sel: string, value: string, delay = 100) => setTimeout(() => { const e = document.querySelector<HTMLInputElement>(sel)!; e.value = value; e.dispatchEvent(new Event('input', { bubbles: true })); }, delay);
const empty = ({ sim }: Stage) => { sim.state.time = 0; sim.state.remaining = 1_000_000; sim.state.chapter = 1; };
const NAMES = ['Bea', '<img src=x onerror=alert(1)>', 'W'.repeat(60), '', '{name} ${name}', 'Third Assistant Under-Clerk of the Lower Terrace', '日本語の名前', '\u202Eevil'];
const crew = ({ sim, host }: Stage, n: number) => {
  for (let i = 1; i < n; i++) sim.state.players.set(`p-${i}`, { id: `p-${i}`, name: NAMES[i] ?? 'Colleague', color: PLAYER_COLORS[i]!, online: true, carry: [] });
  host.net.room = 'A38-KLM';
};
const net = (s: Stage, status: Stage['host']['net']['status'], error: NetError | null = null) => { s.host.net.status = status; s.host.net.error = error; s.host.net.change(); };
const coopError = (e: NetError) => (s: Stage) => { if (e === 'roomNotFound' || e === 'roomFull') coopTab.value = 'join'; net(s, 'error', e); s.ui.open('coop'); };
const play = (a: Act, phase: FinalePhase, presses = 0, objective: string | null = null) => (s: Stage) => {
  s.sim.state.finale = phase; s.sim.state.remaining = 0; s.sim.state.chapter = 6; s.sim.state.objective = objective ? { id: objective, current: 0, target: 1, marker: null } : null;
  Object.assign(s.sim.state.stats, { served: 1_000_000, stamped: 48_211, perfect: 1904, thrown: 612, built: 418, shoved: 97, earned: 2.4e9 });
  act.value = a; s.ui.open('finale');
  for (let i = 0; i < presses * 2; i++) setTimeout(() => document.querySelector<HTMLElement>('.s-finale')?.click(), 60 + i * 40);
};
const chapter = (n: number) => (s: Stage) => { s.sim.state.chapter = n; s.ui.open('none'); setTimeout(() => s.sim.emit('chapter', { chapter: n }), 100); };
const tab = (id: 'picture' | 'sound' | 'controls' | 'save', then?: (s: Stage) => void) => (s: Stage) => { settingsTab.value = id; s.ui.open('settings'); then?.(s); };

const staged = (parts: [GameState['finale'], number][]) => (s: Stage): void => {
  s.sim.state.remaining = 0; s.sim.state.chapter = 6; s.sim.state.objective = null; s.ui.open('none'); stage.step(0, 'none');
  for (const [phase, sec] of parts) { s.sim.state.finale = phase; for (let t = 0; t < sec; t += 0.05) stage.step(0.05, phase); }
};
export const scenes: Scenes = {
  title: () => {},
  'title-first': (s) => empty(s),
  'title-new-confirm': () => click('New game'),
  'title-done': ({ sim }) => { sim.state.finale = 'done'; sim.state.remaining = 0; sim.state.chapter = 6; },
  /** Clicks New game on an empty title: chapter 1 has to introduce itself. */
  'title-start': (s) => { empty(s); s.host.wipe = () => { empty(s); s.sim.emit('loaded', {}); }; click('New game', 1800); },
  'pause-coop': (s) => { crew(s, 3); s.sim.state.players.get('local')!.name = NAMES[5]!; net(s, 'hosting'); s.ui.open('pause'); },
  'pause-saved': ({ ui }) => { ui.open('pause'); click('Save now'); },
  'pause-done': ({ sim, ui }) => { sim.state.finale = 'done'; ui.open('pause'); },
  'settings-picture': tab('picture'), 'settings-sound': tab('sound'), 'settings-controls': tab('controls'), 'settings-save': tab('save'),
  'settings-export': tab('save', () => click('Copy text')),
  'settings-import-error': tab('save', ({ host }) => { host.importSave = () => false; type('.s-save section:nth-child(2) textarea', '{"version":1,"time":'); click('Load this save', 250); click('Replace it', 450); }),
  'settings-import-empty': tab('save', () => click('Load this save')),
  'settings-import-confirm': tab('save', () => { type('.s-save section:nth-child(2) textarea', '{"version":1}'); click('Load this save', 250); }),
  'settings-wipe': tab('save', () => click('Shred save')),
  'settings-guest': tab('save', (s) => { crew(s, 2); net(s, 'joined'); }),
  'coop-offline': ({ ui }) => { coopTab.value = 'host'; ui.open('coop'); },
  'coop-join': ({ ui }) => { coopTab.value = 'join'; ui.open('coop'); },
  'coop-bad-room': ({ ui }) => { coopTab.value = 'join'; ui.open('coop'); type('.s-coop .code', 'A3'); click('Join the room', 250); },
  'coop-connecting': (s) => { net(s, 'connecting'); s.ui.open('coop'); },
  'coop-reconnecting': (s) => { net(s, 'reconnecting'); s.ui.open('coop'); },
  'coop-hosting': (s) => { crew(s, 8); net(s, 'hosting'); s.ui.open('coop'); },
  'coop-hosting-alone': (s) => { crew(s, 1); net(s, 'hosting'); s.ui.open('coop'); },
  'coop-close-confirm': (s) => { crew(s, 3); net(s, 'hosting'); s.ui.open('coop'); click('Close room'); },
  'coop-joined': (s) => { crew(s, 4); net(s, 'joined'); s.ui.open('coop'); },
  'coop-error-roomNotFound': coopError('roomNotFound'), 'coop-error-roomFull': coopError('roomFull'), 'coop-error-versionMismatch': coopError('versionMismatch'),
  'coop-error-unreachable': coopError('unreachable'), 'coop-error-hostLeft': coopError('hostLeft'),
  /** What src/net really reports when the host disappears: offline, with the foreign run still loaded. */
  'coop-host-gone': (s) => { Object.assign(s.host.net, { world: 'guest', adoptWorld: () => true }); net(s, 'offline', 'hostLeft'); s.ui.open('coop'); },
  'chapter-1': chapter(1), 'chapter-2': chapter(2), 'chapter-3': chapter(3), 'chapter-4': chapter(4), 'chapter-5': chapter(5), 'chapter-6': chapter(6),
  /** Three at once: they come one after the other. */
  'chapter-queue': (s) => { chapter(3)(s); chapter(4)(s); chapter(5)(s); },
  /** Opened by the listener, not by the scenario. */
  'finale-auto': ({ sim, ui }) => { ui.open('none'); setTimeout(() => { sim.state.finale = 'need27B'; sim.state.objective = { id: 'finalePrint', current: 0, target: 1, marker: null }; }, 300); },
  'finale-27b': play('need27B', 'need27B', 0, 'finalePrint'), 'finale-27b-last': play('need27B', 'need27B', 5, 'finalePrint'), 'finale-stamp': play('stamp27B', 'stamp27B'),
  /** The staged ending, wound forward to one moment. */
  'finale-handover': staged([['handOver', 9.5]]), 'finale-farewell': staged([['handOver', 22], ['ending', 11]]), 'finale-sit': staged([['handOver', 22], ['ending', 38]]), 'finale-drawn': staged([['handOver', 22], ['ending', 45], ['done', 7]]),
  /** Runs on its own into the dark and the certificate. */
  'finale-end': staged([['handOver', 22], ['ending', 45], ['done', 16.5]]), 'finale-next-please': play('ending', 'done'),
  'finale-certificate': play('certificate', 'done'), 'finale-certificate-wait': (s) => { s.sim.validate = () => ({ ok: false, reason: 'blocked' }); crew(s, 4); play('certificate', 'ending')(s); },
  'newshift-confirm': (s) => { play('certificate', 'done')(s); click('New shift', 300); },
  credits: ({ ui }) => ui.open('credits'),
};
