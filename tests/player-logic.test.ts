import { describe, expect, test } from 'vitest';
import { aimGround, continueDir, dragTo, facing, originFor, sinkDir, startDrag, startRing, stepRepeat, stepRing, stepShot, throwVelocity } from '@/player/logic';
import { MACHINES } from '@/content/machines';
import { STEP, footprint } from '@/shared/grid';
import type { Dir, Machine } from '@/shared/types';

const ringRun = (release: number | null, click: number | null) => {
  const r = startRing(1, 0.2);
  for (let k = 1; k <= 130; k++) { const t = k / 120; const g = stepRing(r, 1 / 120, release === null || t < release, click !== null && Math.abs(t - click) < 0.0042); if (g) return g; }
  return null;
};
test('stamp ring: holding is ok, release or click in the window perfect, early release cancels, early click misses', () => {
  expect(ringRun(null, null)).toBe('ok'); expect(ringRun(0.9, null)).toBe('perfect'); expect(ringRun(null, 0.9)).toBe('perfect');
  expect(ringRun(0.4, null)).toBe('cancel'); expect(ringRun(null, 0.4)).toBe('miss');
});
test('holding repeats, faster and in handfuls', () => {
  const r = { wait: 0, count: 0 }; let first = 0, total = 0;
  for (let k = 0; k < 180; k++) { const n = stepRepeat(r, 1 / 60); total += n; if (k < 12) first += n; }
  expect(first).toBe(1); expect(total).toBeGreaterThan(60);
});
describe('dragging lines', () => {
  const check = (path: { x: number; y: number; dir: Dir }[], end: { x: number; y: number }) => path.forEach((p, i) => {
    const n = path[i + 1] ?? end, s = STEP[p.dir]!; expect({ x: p.x + s.x, y: p.y + s.y }).toEqual({ x: n.x, y: n.y }); });
  test('every belt points to the next cell, also round corners and with skipped cells', () => {
    const d = startDrag({ x: 0, y: 0 }, 0), all = [...dragTo(d, { x: 3, y: 0 }), ...dragTo(d, { x: 5, y: 4 }), ...dragTo(d, { x: 1, y: 4 })];
    expect(new Set(all.map((p) => `${p.x},${p.y}`)).size).toBe(all.length); check(all, { x: 1, y: 4 });
    expect(d).toMatchObject({ x: 1, y: 4, dir: 3 });
  });
  test('standing still places nothing and an absurd jump is bounded', () => {
    const d = startDrag({ x: 0, y: 0 }, 0); expect(dragTo(d, { x: 0, y: 0 })).toEqual([]); expect(dragTo(d, { x: 1e6, y: 3 }).length).toBeLessThanOrEqual(64);
  });
  test('continues a belt that flows into the cell', () => {
    const at = (x: number, y: number) => (x === -1 && y === 0 ? ({ def: 'belt', dir: 1 } as Machine) : undefined);
    expect(continueDir(at, { x: 0, y: 0 })).toBe(1); expect(continueDir(at, { x: 5, y: 5 })).toBeNull();
  });
  test('a belt between two machines runs from the exit to the entrance', () => {
    const tree = { def: 'paperTree', x: 0, y: 0, dir: 1 } as Machine, printer = { def: 'printer', x: 3, y: 0, dir: 1 } as Machine, bot = { def: 'stampBot', x: 2, y: 1, dir: 2 } as Machine;
    const world = (...ms: Machine[]) => (x: number, y: number) => ms.find((m) => { const f = footprint(MACHINES[m.def], m.dir); return x >= m.x && x < m.x + f.w && y >= m.y && y < m.y + f.h; });
    expect(continueDir(world(tree), { x: 2, y: 0 })).toBe(1); // out of the tree
    expect(continueDir(world(printer), { x: 2, y: 0 })).toBe(1); // into the printer
    expect(continueDir(world(tree, printer), { x: 2, y: 0 })).toBe(1);
    expect(continueDir(world(tree, bot), { x: 2, y: 0 })).toBe(2); // round the corner
    expect(continueDir(world(printer, tree, bot), { x: 2, y: 0 })).toBe(1); // straight ahead wins
    expect(sinkDir(world(bot), { x: 2, y: 0 }, 1)).toBe(2); expect(sinkDir(world(bot), { x: 2, y: 0 }, 0)).toBeNull();
  });
});
test('facing follows the view', () => {
  expect(facing(0)).toBe(0); expect(facing(Math.PI / 2)).toBe(3); expect(facing(-Math.PI / 2)).toBe(1); expect(facing(Math.PI)).toBe(2); expect(facing(7 * Math.PI)).toBe(2);
});
test('footprint is centred on the aimed point for every rotation', () => {
  expect(originFor(MACHINES.belt, 0, 3, 3)).toEqual({ x: 1, y: 1 });
  expect(originFor(MACHINES.walkway, 1, 3, 3)).toEqual({ x: 0, y: 1 }); expect(originFor(MACHINES.walkway, 0, 3, 3)).toEqual({ x: 1, y: 0 });
});
test('view ray meets the ground, looking up is limited', () => {
  const o = { x: 0, z: 0 }, s = Math.SQRT1_2;
  aimGround(0, 1.6, 0, 0, -s, -s, 14, () => 0, o); expect(o.z).toBeCloseTo(-1.6, 0);
  aimGround(0, 1.6, 0, 0, 0.5, -0.8, 14, () => 0, o); expect(o.z).toBeCloseTo(-14, 1);
});
test('throw flies forward and comes down independent of frame rate', () => {
  const v = { vx: 0, vy: 0, vz: 0 }; throwVelocity(0, 0, 10, 0, v); expect(v.vz).toBeLessThan(-7); expect(v.vy).toBeGreaterThan(0);
  const land = (hz: number) => { const s = { x: 0, y: 1.5, z: 0, ...v, t: 0 }; while (s.y > 0 && s.t < 9) stepShot(s, 1 / hz); return s.z; };
  expect(Math.abs(land(30) - land(240))).toBeLessThan(0.4);
});
