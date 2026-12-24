import { describe, expect, test } from 'vitest';
import { createAudio } from '@/audio';
import type { Engine } from '@/audio/engine';
import { mulberry } from '@/audio/rng';
import { place } from '@/audio/space';
import { createStorm } from '@/audio/storm';
import { crowdAt } from '@/audio/ambience';
import { softClip, volume } from '@/audio/mixer';
import { connectWorld } from '@/audio/world';
import type { Settings, SimEvents, SfxId } from '@/shared/types';
import { fakeSim, type FakeSim } from '../dev/ui-fake';

/** Stands in for the engine: a clock and a list of what was asked for. */
function rig(chapter = 3) {
  const sim = fakeSim(chapter), heard: string[] = [], clock = { currentTime: 10 }, counts = { served: 0, cadence: 0, duck: 0 };
  const stage = { reset: () => {} };
  const e = { stage, kit: { ctx: clock, rng: mulberry(3) }, listener: { x: 0, y: 1.7, z: 12, yaw: 0 }, music: { duck: () => counts.duck++ }, onTick: null, play: (id: string) => { heard.push(id); return true; }, served: () => counts.served++, recently: (id: string) => heard.includes(id), cadence: () => counts.cadence++ };
  const off = connectWorld(sim, e as unknown as Engine); const uid = (def: string) => [...sim.state.machines.values()].find((m) => m.def === def)!.uid;
  const say = <K extends keyof SimEvents>(k: K, ev: SimEvents[K], sec = 1): string[] => { heard.length = 0; clock.currentTime += sec; sim.emit(k, ev); return [...heard]; };
  return { sim, heard, clock, counts, uid, say, off, e };
}
describe('sim events to sounds', () => {
  test('one stroke of the stamp desk is one sound', () => {
    const { say, uid, sim, heard } = rig(), d = uid('stampDesk'); expect(say('stamped', { uid: d, grade: 'perfect', player: sim.me })).toEqual(['stampPerfect']);
    sim.emit('produced', { uid: d, kind: 'stamped' }); sim.emit('produced', { uid: d, kind: 'stamped' }); expect(heard).toEqual(['stampPerfect']);
    expect(say('stamped', { uid: d, grade: 'miss', player: 'someone' })).toEqual(['stampMiss']);
  });
  test('changed: level up, move, and toys', () => {
    const { say, uid, sim } = rig(), p = uid('printer'); sim.state.machines.get(p)!.level++; expect(say('changed', { uid: p })).toEqual(['levelUp']); expect(say('changed', { uid: p })).toEqual(['move']);
    const g = sim.state.machines.get(uid('hamsterWheel'))!; g.def = 'gong'; (sim.state as unknown as { buffs: object }).buffs = { gong: 20, confetti: 0 };
    expect(say('changed', { uid: g.uid })).toEqual(['gong']); expect(say('changed', { uid: g.uid })).toEqual(['move']);
  });
  test('loading is silent, then sound returns', () => {
    const { say, sim, uid } = rig(); sim.emit('loaded', {}); for (let i = 0; i < 50; i++) expect(say('built', { uid: uid('belt'), player: 'x' }, 0.01)).toEqual([]);
    expect(say('built', { uid: uid('belt'), player: 'x' }, 2)).toEqual(['build']);
  });
  test('a hundred launches a second are thinned out', () => {
    const { say, sim, uid } = rig(); sim.state.machines.get(uid('laminator'))!.def = 'formCannon'; const c = uid('formCannon'); const item = { id: 1, kind: 'stamped' as const, value: 1, refinements: [], golden: false };
    let n = 0; for (let i = 0; i < 1000; i++) n += say('launched', { from: c, to: c, item }, 0.01).length; expect(n).toBeGreaterThan(15); expect(n).toBeLessThan(90);
  });
  test('machines far away are not worth a sound; finale and chapter', () => {
    const { say, uid, e, counts } = rig(); expect(say('produced', { uid: uid('paperMill'), kind: 'paper' })).toEqual([]); e.listener.x = -20; e.listener.z = 10; expect(say('produced', { uid: uid('paperMill'), kind: 'paper' })).toEqual(['mPaper']);
    expect(say('chapter', { chapter: 4 })).toEqual(['chapter']); expect(say('finale', { phase: 'handOver' })).toEqual(['finale']); expect(say('finale', { phase: 'done' })).toEqual([]); expect(counts.cadence).toBe(0); // the stage clock ends the music, not the phase
  });
});
describe('space', () => {
  const L = { x: 0, y: 1.7, z: 0, yaw: 0 };
  test('yaw 0 looks north, positive yaw turns left', () => {
    expect(place(L, 5, 1.7, 0).pan).toBeGreaterThan(0.8); expect(place(L, -5, 1.7, 0).pan).toBeLessThan(-0.8); expect(place(L, 0, 1.7, -5).pan).toBeCloseTo(0);
    const left = { ...L, yaw: Math.PI / 2 }; expect(place(left, 0, 1.7, -5).pan).toBeGreaterThan(0.8); expect(place(left, -5, 1.7, 0).pan).toBeCloseTo(0);
  });
  test('further is quieter, never louder than one', () => { let g = 2; for (const d of [0, 2, 5, 10, 30, 60, 109, 200]) { const v = place(L, 0, 1.7, -d).gain; expect(v).toBeLessThanOrEqual(Math.min(1, g)); g = v; } expect(g).toBe(0); });
  test('the murmur fades with the queue and with distance', () => {
    const at = (x: number, z: number, n: number) => crowdAt({ x, y: 1.7, z, yaw: 0 }, n).near; expect(at(0, 36, 1e6)).toBeGreaterThan(0.4); expect(at(0, 36, 1e6)).toBeGreaterThan(at(0, 36, 50_000)); expect(at(0, 36, 0)).toBe(0);
  });
});
describe('served texture', () => {
  const run = (rate: number) => { const s = createStorm(mulberry(2)); let single = 0, grains = 0, energy = 0, owed = 0; for (let t = 0; t < 20; t += 0.05) { for (owed += rate * 0.05; owed >= 1; owed--) if (s.hit(t, 0.8, 0)) single++; for (const g of s.deal(t, t + 0.15, 0.55)) { grains++; energy += g.gain ** 2; expect(Math.abs(g.pan)).toBeLessThanOrEqual(0.9); } } return { single: single / 20, grains: grains / 20, energy, rate: s.rate }; };
  test('few forms ring one by one, many become a texture that levels off', () => {
    const [a, b, c, d] = [run(1), run(20), run(500), run(3000)]; expect(a.single).toBeCloseTo(1, 0); expect(a.grains).toBe(0); expect(b.single).toBeLessThan(1); expect(b.grains).toBeGreaterThan(2);
    expect(c.grains).toBeGreaterThan(b.grains); expect(d.grains).toBeLessThan(18); expect(c.energy).toBeGreaterThan(b.energy); expect(c.rate).toBeGreaterThan(350);
  });
});
describe('api without WebAudio', () => {
  test('is a silent no-op', () => { const a = createAudio(fakeSim(1) as FakeSim), s = { master: 1, music: 1, sfx: 1 } as Settings; a.play('gong' as SfxId); a.unlock(); a.unlock(); a.setSettings(s); a.update(0.016, { x: 0, y: 0, z: 0, yaw: 0 }); a.play('meow'); });
  test('volume and clipper stay in bounds', () => { expect(volume(NaN)).toBe(0); expect(volume(2)).toBe(1); const c = softClip(); expect(Math.max(...c)).toBeLessThan(0.94); expect(c[2048]).toBe(0); for (let i = 1; i < c.length; i++) expect(c[i]!).toBeGreaterThanOrEqual(c[i - 1]!); });
});
