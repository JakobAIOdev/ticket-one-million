import { ACHIEVEMENTS, UPGRADES } from '@/content';
import { type Machine, type MachineId, type MachineStatus, type UpgradeBranch } from '@/shared/types';
import { register } from '@/shared/i18n';
import { en as texts } from '@/content/i18n/en';
import { openBranch, openJournalAt } from '@/ui/menus';
import { record } from '@/ui/menus/history';
import { item } from './ui-fake';
import type { Scenes, Stage } from './ui-scenarios';

const real = (s: Stage) => { s.sim.upgradeCost = (id) => { const u = UPGRADES.find((x) => x.id === id)!; return u.baseCost * u.costGrowth ** (s.sim.state.upgrades[id] ?? 0); }; };
const type = (q: string) => setTimeout(() => { const i = document.querySelector<HTMLInputElement>('.m-search input')!; i.focus(); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, 60);
const later = (fn: () => void, ms = 80) => setTimeout(fn, ms);
const click = (sel: string, i = 0) => later(() => document.querySelectorAll<HTMLElement>(sel)[i]?.click());

/** Buys everything the chapter allows, up to `share` of the levels. */
const learn = (s: Stage, share: number) => { for (const u of UPGRADES) if (u.chapter <= s.sim.state.chapter && u.requires.every((r) => s.sim.state.upgrades[r])) { const l = Math.floor(u.maxLevel * share + (u.tier === 1 ? 0.6 : 0.1)); if (l) s.sim.state.upgrades[u.id] = Math.min(u.maxLevel, l); } };
const research = (b: UpgradeBranch, prep?: (s: Stage) => void) => (s: Stage) => { real(s); learn(s, 0.4); prep?.(s); openBranch(b); s.ui.open('research'); };

let uid = 5000;
const factory = (s: Stage, rows: [MachineId, number, MachineStatus?, number?][], r: Partial<Stage['sim']['state']['rates']> = {}) => {
  const st = s.sim.state; st.machines.clear();
  for (const [def, n, status = 'ok', level = 1] of rows) for (let i = 0; i < n; i++) { const m: Machine = { uid: uid++, def, x: i, y: 0, dir: 0, level, progress: 0, input: [], output: [], belt: [], status, link: null }; if (status === 'idle') m.input = [item('form'), item('form'), item('form')]; st.machines.set(m.uid, m); }
  Object.assign(st.rates, { powerSupply: 50, powerDemand: 20, flowSupply: 40, flowDemand: 12 }, r);
};
const neck = (prep: (s: Stage) => void) => (s: Stage) => { prep(s); openJournalAt('bottleneck'); s.ui.open('journal'); };
const base: [MachineId, number][] = [['paperTree', 12], ['printer', 10], ['stampBot', 10], ['counter', 4]];

const all: Scenes = {
  build: (s) => s.ui.open('build'), permits: (s) => s.ui.open('permits'),
  'build-search': (s) => { s.ui.open('build'); type('stamp'); },
  'build-empty-search': (s) => { s.ui.open('build'); type('coffee grinder'); },
  'build-poor': (s) => { s.sim.state.money = 90; s.ui.open('build'); },
  'build-counters': (s) => { s.ui.open('build'); click('.m-cat', 6); },
  'build-refine': (s) => { s.ui.open('build'); click('.m-cat', 4); },
  research: research('hands'),
  'research-hands': research('hands'), 'research-machines': research('machines'), 'research-forms': research('forms'),
  'research-counters': research('counters'), 'research-people': research('people'), 'research-staff': research('staff'),
  'research-new': (s) => { real(s); s.ui.open('research'); },
  'research-rich': research('machines', (s) => { s.sim.state.money = 1e9; }),
  'research-poor': research('machines', (s) => { s.sim.state.money = 12; }),
  'research-maxed': research('machines', (s) => { for (const u of UPGRADES) s.sim.state.upgrades[u.id] = u.maxLevel; }),
  'research-buy': (s) => { research('machines', (x) => { x.sim.state.money = 1e9; })(s); later(() => document.querySelector<HTMLElement>('.m-ucard.buy')?.click(), 500); },
  'permits-chosen': (s) => { s.sim.state.ownedPermits.push('automation', 'greenPower', 'hallRunning', 'familyFriendly'); s.ui.open('permits'); },
  'permits-none': (s) => { s.sim.state.permits = 0; s.sim.state.stats.served = 120; s.ui.open('permits'); },
  'permits-confirm': (s) => { s.ui.open('permits'); click('.m-box .k-btn'); },
  'permits-stamp': (s) => { s.ui.open('permits'); click('.m-box .k-btn'); later(() => document.querySelector<HTMLElement>('.k-dialog .blue')?.click(), 300); },
  journal: (s) => { const t = s.sim.state.time; for (let i = 0; i < 140; i++) record(t - 282 + i * 2, s.sim.state.rates.peoplePerSec * (0.35 + 0.65 * (i / 140) + 0.12 * Math.sin(i / 5) * (i > 60 ? 0.6 : 1))); learn(s, 0.5); openJournalAt('overview'); s.ui.open('journal'); },
  'journal-start': (s) => { s.sim.state.rates.peoplePerSec = 0; s.sim.state.rates.moneyPerSec = 0; openJournalAt('overview'); s.ui.open('journal'); },
  'journal-bottleneck': neck((s) => factory(s, [['paperTree', 14], ['printer', 11], ['stampBot', 4, 'ok'], ['counter', 5, 'noInput']])),
  'journal-stamps': neck((s) => factory(s, [['paperTree', 14], ['printer', 11], ['stampBot', 4, 'ok'], ['counter', 5, 'noInput']])),
  'journal-power': neck((s) => factory(s, base, { powerSupply: 10, powerDemand: 24 })),
  'journal-footfall': neck((s) => factory(s, base, { flowSupply: 9, flowDemand: 26 })),
  'journal-jam': neck((s) => factory(s, [['paperTree', 12], ['printer', 3], ['printer', 7, 'jammed'], ['stampBot', 10], ['counter', 4]])),
  'journal-link': neck((s) => factory(s, [['paperTree', 12], ['printer', 10, 'outputBlocked'], ['stampBot', 10, 'noInput'], ['counter', 4, 'noInput']])),
  'journal-hands': neck((s) => factory(s, [['paperTree', 6], ['printer', 6], ['stampDesk', 2, 'idle'], ['foldingTable', 4, 'noInput']])),
  'journal-first': neck((s) => factory(s, [['wasteBin', 1], ['handPress', 1, 'idle'], ['stampDesk', 1, 'idle'], ['foldingTable', 1, 'noInput']])),
  'journal-many': neck((s) => factory(s, [['paperTree', 14], ['printer', 9], ['printer', 1, 'jammed'], ['stampBot', 3], ['counter', 5, 'noInput']], { powerSupply: 16, powerDemand: 19, flowSupply: 10, flowDemand: 14 })),
  'journal-fine': neck((s) => factory(s, base)),
  'journal-empty': neck((s) => factory(s, [])),
  'journal-achievements': (s) => { s.sim.state.achievements = ACHIEVEMENTS.filter((_, i) => i % 3 !== 1 && i < 34).map((a) => a.id); openJournalAt('awards'); s.ui.open('journal'); },
  'journal-achievements-none': (s) => { openJournalAt('awards'); s.ui.open('journal'); },
};
/** The dev page registers stand-in names after the content module; put the real texts back first. */
export const scenes: Scenes = Object.fromEntries(Object.entries(all).map(([k, f]) => [k, (s: Stage) => { register('en', texts); f(s); }]));
