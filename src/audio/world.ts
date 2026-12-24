import { MACHINES } from '@/content/machines';
import { centerOf } from '@/shared/grid';
import type { MachineCategory, MachineDef, Sim } from '@/shared/types';
import type { Engine } from './engine';
import type { SoundId } from './sfx';

const WORK: Partial<Record<MachineCategory, SoundId>> = { paper: 'mPaper', print: 'mPrint', stamp: 'mStamp', refine: 'mRefine' };
const NEAR = 16; // metres; machines at work are background, not foreground
/**
 * Sim events to sounds. Hands (grab, put, throw, step ...) belong to the player module, menus to the UI.
 * Shared purchases sound as "buy" from the UI; a colleague's purchase is played here, more quietly.
 */
export function connectWorld(sim: Sim, e: Engine): () => void {
  const levels = new Map<number, number>(), stamped = new Map<number, number>(); let quietUntil = -1;
  const now = (): number => e.kit.ctx.currentTime, calm = (): boolean => now() < quietUntil;
  const at = (uid: number): { x: number; y: number; z: number; def: MachineDef } | null => { const m = sim.state.machines.get(uid); if (!m) return null; const def = MACHINES[m.def]; return { ...centerOf(def, m.x, m.y, m.dir), y: 1, def }; };
  const learn = (): void => { levels.clear(); stamped.clear(); for (const m of sim.state.machines.values()) levels.set(m.uid, m.level); };
  learn();
  const work = (uid: number, p: NonNullable<ReturnType<typeof at>>, id: SoundId): void => {
    const l = e.listener; if (Math.hypot(p.x - l.x, p.z - l.z) > NEAR) return;
    // `stamped` and `produced` may both report one stroke of a stamp.
    if (id === 'mStamp') { if (now() - (stamped.get(uid) ?? -1) < 0.09) return; stamped.set(uid, now()); }
    const g = thin('work', 9); if (g) e.play(id, p, { gain: g * (p.def.manual ? 1.9 : 0.8) }); // by hand is nearer to the ear
  };
  /** A leaky counter per family: when a factory fires all at once only a few are picked out, each a little softer. */
  const heat = new Map<string, { v: number; t: number }>();
  const thin = (key: string, perSecond: number): number => {
    let h = heat.get(key); if (!h) heat.set(key, (h = { v: 0, t: now() })); h.v = h.v * Math.exp((h.t - now()) / 0.8) + 1.25; h.t = now(); const over = h.v / perSecond;
    return over <= 1 ? 1 : e.kit.rng() < 1 / over ? Math.max(0.45, over ** -0.35) : 0;
  };
  // Gong and confetti cannon report "changed" like a move would; their buff timer tells the difference.
  type Buffs = { gong?: number; confetti?: number }; const buffs = (): Buffs => (sim.state as { buffs?: Buffs }).buffs ?? {}; let last: Buffs = { ...buffs() };
  const rang = (def: string): SoundId | null => { const b = buffs(), k = def === 'gong' ? 'gong' : def === 'confettiCannon' ? 'confetti' : null; if (!k) return null; const up = (b[k] ?? 0) > (last[k] ?? 0) + 0.01; last[k] = b[k]; return up ? k : null; };
  e.onTick = () => { const b = buffs(); last.gong = b.gong; last.confetti = b.confetti; };

  const offs = [
    sim.on('loaded', () => { quietUntil = now() + 1.2; learn(); last = { ...buffs() }; }),
    sim.on('built', ({ uid }) => { const m = sim.state.machines.get(uid); if (m) levels.set(uid, m.level); if (calm()) return; const p = at(uid); if (!p) return; e.play('build', p, { near: 9, pitch: p.def.w * p.def.h > 3 ? 0.8 : 1 }); if (p.def.id === 'officeCat') e.play('meow', p, { delay: 0.35 }); }),
    sim.on('demolished', ({ uid, def, x, y }) => { levels.delete(uid); stamped.delete(uid); if (!calm()) e.play('demolish', { ...centerOf(MACHINES[def], x, y, 0), y: 1 }, { near: 9 }); }),
    sim.on('changed', ({ uid }) => { const m = sim.state.machines.get(uid); if (!m) return; const was = levels.get(uid) ?? m.level; levels.set(uid, m.level); if (calm()) return; const p = at(uid)!, toy = rang(m.def); if (toy) e.play(toy, p, { near: 12 }); else if (m.level > was) e.play('levelUp', p, { near: 9 }); else if (m.level === was) e.play('move', p, { near: 7 }); }),
    sim.on('produced', ({ uid }) => { if (calm()) return; const p = at(uid); if (!p) return; const id = WORK[p.def.category]; if (id) work(uid, p, id); }),
    sim.on('stamped', ({ uid, grade, player }) => {
      if (calm()) return; const p = at(uid);
      if (p && !p.def.manual && p.def.category === 'stamp') { work(uid, p, 'mStamp'); return; }
      const mine = player === sim.me; stamped.set(uid, now()); const id = grade === 'perfect' ? 'stampPerfect' : grade === 'ok' ? 'stampOk' : 'stampMiss';
      if (mine) e.play(id); else if (p) e.play(id, p, { gain: 0.7 });
    }),
    sim.on('served', ({ uid, golden }) => { if (calm()) return; const p = uid === null ? null : at(uid); e.served(p ?? undefined); if (golden && !e.recently('golden', 6)) e.play('golden', p ?? undefined, { near: 20 }); }),
    sim.on('launched', ({ from }) => { if (calm()) return; const p = at(from), g = p ? thin(p.def.id, 4) : 0; if (p && g) e.play(p.def.id === 'tubeMail' ? 'tube' : 'cannon', { ...p, y: 2 }, { near: 5, gain: g }); }),
    // Own hands: the player module may play these too; the minimum gap in the engine keeps it to one.
    sim.on('carry', ({ player, reason }) => { if (player !== sim.me || calm()) return; if (reason === 'take' || reason === 'receive') e.play('grab'); else if (reason === 'put' || reason === 'give' || reason === 'drop') e.play('put'); }),
    sim.on('loaded', () => { e.stage.reset(); }),
    sim.on('chapter', () => { if (!calm()) { e.play('chapter'); e.music.duck(2.6); } }),
    sim.on('upgrade', () => { if (!calm() && !e.recently('buy', 1.5)) e.play('buy', undefined, { gain: 0.5 }); }),
    sim.on('permit', () => { if (!calm()) e.play('permit', undefined, { delay: 0.12 }); }),
    sim.on('achievement', () => { if (!calm()) { e.play('achievement', undefined, { delay: 0.25 }); e.music.duck(1.2); } }),
    sim.on('eventStart', () => { if (!calm()) { e.play('eventStart'); e.music.duck(1.1); } }),
    sim.on('eventEnd', ({ success }) => { if (!calm()) e.play(success ? 'eventWin' : 'eventLost'); }),
    sim.on('finale', ({ phase }) => { if (calm()) return; if (phase !== 'none' && phase !== 'done' && phase !== 'ending') e.play(({ need27B: 'eventLost', stamp27B: 'achievement', handOver: 'finale' } as const)[phase]); }),
  ];
  return () => { for (const f of offs) f(); };
}
