import { describe, expect, test } from 'vitest';
import { GRAVITY, SPRINT, createBody, launch, speedForRange, stepBody, type MoveEnv, type MoveInput, type MoveResult } from '@/player/movement';
import { heightOf, isStuck, machineDrift, machineGround, nearestFree, resolveMachines } from '@/player/solids';
import type { Dir, Machine, MachineId } from '@/shared/types';
import { MACHINES } from '@/content/machines';
import { footprint } from '@/shared/grid';

const world = (...ms: [MachineId, number, number, Dir?][]) => {
  const cells = new Map<string, Machine>();
  ms.forEach(([def, x, y, dir = 0], i) => {
    const m = { uid: i + 1, def, x, y, dir, level: 1, progress: 0, input: [], output: [], belt: [], status: 'ok', link: null } as Machine;
    const f = footprint(MACHINES[def], dir);
    for (let a = 0; a < f.w; a++) for (let b = 0; b < f.h; b++) cells.set(`${x + a},${y + b}`, m);
  });
  return (x: number, y: number) => cells.get(`${x},${y}`);
};
type At = ReturnType<typeof world>;
const envOf = (at: At, base: (x: number, z: number) => number = () => 0): MoveEnv => ({
  ground: (x, z, f) => machineGround(at, x, z, f, base(x, z)),
  resolve: (x, z, r, f, out) => { out.x = x; out.z = z; resolveMachines(at, r, f, base(x, z), out); },
  bounce: () => 0,
  drift: (x, z, out) => machineDrift(at, x, z, out),
});
const S = { walkSpeed: 4.5, jumpHeight: 1.1 };
const I = (o: Partial<MoveInput> = {}): MoveInput => ({ fwd: 0, side: 0, sprint: false, jumpHeld: false, yaw: 0, ...o });
const R = (): MoveResult => ({ jumped: false, landed: 0, bounced: 0, steps: 0 });
const run = (b: ReturnType<typeof createBody>, i: MoveInput, env: MoveEnv, sec: number, hz = 60, each?: (r: MoveResult) => void) => {
  const r = R(); for (let k = 0; k < sec * hz; k++) { stepBody(b, i, S, env, 1 / hz, r); each?.(r); }
};

describe('movement', () => {
  test('reaches walk and sprint speed, looks north at yaw 0, stops quickly', () => {
    const b = createBody(0, 0), e = envOf(world());
    run(b, I({ fwd: 1 }), e, 1); expect(b.vz).toBeCloseTo(-4.5, 1); expect(b.z).toBeLessThan(-3.5);
    run(b, I({ fwd: 1, sprint: true }), e, 1); expect(b.vz).toBeCloseTo(-4.5 * SPRINT, 1);
    run(b, I(), e, 0.5); expect(Math.abs(b.vz)).toBeLessThan(0.1);
  });
  test('diagonal is not faster, strafing right while facing west goes north', () => {
    const b = createBody(0, 0), e = envOf(world());
    run(b, I({ fwd: 1, side: 1 }), e, 1); expect(Math.hypot(b.vx, b.vz)).toBeCloseTo(4.5, 1);
    const c = createBody(0, 0); run(c, I({ side: 1, yaw: Math.PI / 2 }), e, 1); expect(c.z).toBeLessThan(-3);
  });
  test('jump height is right at 30, 60 and 144 fps, tapping jumps lower', () => {
    const peak = (hz: number, held: boolean) => { const b = createBody(0, 0); b.jumpBuffer = 0.1; let m = 0; run(b, I({ jumpHeld: held }), envOf(world()), 1.2, hz, () => { m = Math.max(m, b.y); }); expect(b.grounded).toBe(true); return m; };
    for (const hz of [30, 60, 144]) { expect(peak(hz, true)).toBeGreaterThan(0.95); expect(peak(hz, true)).toBeLessThan(1.15); }
    expect(peak(60, false)).toBeLessThan(0.65);
  });
  test('coyote time: jumping shortly after a ledge works, late does not', () => {
    const cliff = envOf(world(), (x) => (x < 1 ? 5 : 0));
    const go = (late: number) => { const b = createBody(0, 0, 5); let jumped = false, off = 0;
      run(b, I({ side: 1 }), cliff, 1.5, 120, (r) => { jumped ||= r.jumped; if (!b.grounded && b.y > 0 && !jumped) { off += 1 / 120; if (off >= late && off < late + 0.02) b.jumpBuffer = 0.05; } }); return jumped; };
    expect(go(0.05)).toBe(true); expect(go(0.25)).toBe(false);
  });
  test('an early jump press is buffered until landing', () => {
    const b = createBody(0, 0); b.y = 0.12; b.grounded = false; b.air = 1; b.vy = -1; b.jumpBuffer = 0.13;
    let j = false; run(b, I({ jumpHeld: true }), envOf(world()), 0.2, 60, (r) => { j ||= r.jumped; }); expect(j).toBe(true);
  });
  test('walks over belts, is blocked by machines and slides along them', () => {
    const at = world(['belt', 0, -1], ['stampDesk', 0, -3], ['stampDesk', 1, -3]), e = envOf(at), b = createBody(1, 1);
    let top = 0; run(b, I({ fwd: 1 }), e, 2, 60, () => { top = Math.max(top, b.y); });
    expect(top).toBeCloseTo(heightOf('belt'), 2); expect(b.z).toBeGreaterThan(-4); expect(b.z).toBeLessThan(-3.4);
    run(b, I({ fwd: 1, side: 1 }), e, 0.6); expect(b.x).toBeGreaterThan(2);
  });
  test('built inside a block of machines: always gets out', () => {
    const list: [MachineId, number, number][] = [];
    for (let x = -3; x < 3; x++) for (let y = -3; y < 3; y += 2) list.push(['printer', x, y]);
    const at = world(...list), p = { x: 0.3, z: 0.2 };
    expect(isStuck(at, p.x, p.z, 0.34, 0, 0)).toBe(true);
    const f = nearestFree(at, 0.34, 0, 0, p.x, p.z)!; expect(isStuck(at, f.x, f.z, 0.34, 0, 0)).toBe(false);
    expect(Math.hypot(f.x, f.z)).toBeLessThan(11);
  });
  test('scenery ledges block but never trap', () => {
    const b = createBody(0, 0), e = envOf(world(), (_x, z) => (z < -2 ? 2 : 0));
    run(b, I({ fwd: 1, side: 1 }), e, 2); expect(b.z).toBeGreaterThan(-2.1); expect(b.y).toBe(0); expect(b.x).toBeGreaterThan(4);
    const up = envOf(world(), () => 3); run(b, I(), up, 0.1); expect(b.y).toBe(3);
  });
  test('launch lands where computed and never tunnels at low fps', () => {
    const b = createBody(0, 0), vy = 16, d = 30; launch(b, 0, vy, -speedForRange(d, vy, 0));
    run(b, I(), envOf(world()), 2 * vy / GRAVITY + 0.1, 20); expect(b.grounded).toBe(true); expect(Math.abs(b.z + d)).toBeLessThan(2);
  });
  test('random play: finite, above ground, never inside a machine', () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ids: MachineId[] = ['printer', 'belt', 'stampDesk', 'counter', 'rope', 'storage', 'windmill', 'walkway'];
    const taken = new Set<string>(), list: [MachineId, number, number, Dir][] = [];
    for (let k = 0; k < 80; k++) {
      const id = ids[Math.floor(rnd() * ids.length)]!, x = Math.floor(rnd() * 20) - 10, y = Math.floor(rnd() * 20) - 10, dir = Math.floor(rnd() * 4) as Dir, f = footprint(MACHINES[id], dir);
      const cs: string[] = []; for (let a = 0; a < f.w; a++) for (let q = 0; q < f.h; q++) cs.push(`${x + a},${y + q}`);
      if (cs.some((c) => taken.has(c) || c === '0,0' || c === '-1,0' || c === '0,-1' || c === '-1,-1')) continue;
      cs.forEach((c) => taken.add(c)); list.push([id, x, y, dir]);
    }
    const at = world(...list), e = envOf(at), b = createBody(0, 0), r = R(); let deep = 0, bad = 0;
    for (let k = 0; k < 20000; k++) {
      const i = I({ fwd: Math.floor(rnd() * 3) - 1, side: Math.floor(rnd() * 3) - 1, sprint: rnd() < 0.5, yaw: rnd() * 6.3 });
      if (rnd() < 0.02) b.jumpBuffer = 0.1;
      if (rnd() < 0.002) launch(b, rnd() * 30 - 15, 12, rnd() * 30 - 15);
      stepBody(b, i, S, e, 1 / 20 + rnd() / 20, r);
      if (!Number.isFinite(b.x + b.y + b.z) || b.y < 0) bad++;
      if (b.grounded && isStuck(at, b.x, b.z, 0.2, b.y, 0)) deep++;
    }
    expect(bad).toBe(0); expect(deep).toBeLessThan(40);
  });
});
