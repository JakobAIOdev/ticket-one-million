import { expect, test } from 'vitest';
import type { ItemKind, MachineId } from '@/shared/types';
import { goods, ok, run, sandbox } from './sim-kit';

test('a huge factory stays far below the frame budget', () => {
  const { sim, s, build } = sandbox(5);
  for (let y = -27; y < -3; y += 8) build('fileFurnace', 37, y);
  // 34 lanes, belts packed with goods.
  for (let x = -34; x < 34; x += 2) {
    let y = 17; const put = (def: MachineId, h: number) => { y -= h; return build(def, x, y + 1); };
    const lane = (kind: ItemKind) => { for (let i = 0; i < 10; i++) s.machines.get(put('belt', 1))!.belt = goods(s, 4, kind).map((item, k) => ({ item, t: 1 - k * 0.25, from: 2 as const })); };
    put('paperTree', 2); lane('paper'); put('printer', 2); lane('form'); put('stampBot', 1); lane('stamped'); put('counter', 2);
  }
  // Loose machines without belts keep the interns busy.
  for (let i = 0; i < 12; i++) { const x = -38 + i * 6; build('paperTree', x, -28); build('printer', x + 2, -28); build('stampBot', x + 3, -28); build('storage', x + 2, -26); }
  for (let i = 0; i < 4; i++) { const uid = build('internOffice', -30 + i * 10, -24); for (let l = 1; l < 5; l++) ok(sim, { type: 'levelUp', uid }); }
  run(sim, 20); // warm up
  let worst = 0; const n = 1200, start = performance.now();
  for (let i = 0; i < n; i++) { const t = performance.now(); sim.tick(0.05); worst = Math.max(worst, performance.now() - t); }
  const mean = (performance.now() - start) / n;
  let load = 0; for (const m of s.machines.values()) load += m.belt.length;
  console.log(`perf: ${s.machines.size} machines, ${load} belt items, ${s.interns.length} interns (${s.tally.hauled} hauled): ${mean.toFixed(3)} ms per tick, worst ${worst.toFixed(2)} ms`);
  const t = performance.now(), json = sim.save(), t2 = performance.now(); expect(sim.load(json)).toBe(true);
  console.log(`perf: save ${(t2 - t).toFixed(1)} ms, load ${(performance.now() - t2).toFixed(1)} ms, ${(json.length / 1024).toFixed(0)} KiB`);
  expect(s.machines.size).toBeGreaterThan(600); expect(load).toBeGreaterThan(2500); expect(s.interns.length).toBeGreaterThanOrEqual(20); expect(s.tally.hauled).toBeGreaterThan(50);
  expect(mean).toBeLessThan(2);
});
