import { describe, expect, test } from 'vitest';
import { SPIRAL, spiralPoint } from '@/shared/queuePath';
import { OFFICE } from '@/shared/types';
import { HALF, OPENING, officeCollide, officeHeight } from '@/world/office/maths';

const LENGTH = Math.PI * 2 * SPIRAL.turns * (SPIRAL.r0 + SPIRAL.r1) / 2;
const N = Math.ceil(LENGTH / 0.3);

describe('the Office ramp', () => {
  test('can be walked from the foot to Counter 1', () => {
    const p = { x: spiralPoint(0).x, z: spiralPoint(0).z };
    let worst = 0, worstY = 0;
    for (let i = 1; i <= N; i++) {
      const a = spiralPoint((i - 1) / N), b = spiralPoint(i / N);
      p.x += b.x - a.x; p.z += b.z - a.z;
      officeCollide(p, 0.35);
      worst = Math.max(worst, Math.hypot(p.x - b.x, p.z - b.z));
      worstY = Math.max(worstY, Math.abs((officeHeight(b.x, b.z) ?? -99) - b.y));
    }
    expect(worst).toBeLessThan(0.5);
    expect(worstY).toBeLessThan(0.05);
  });

  test('keeps the full width walkable and holds people between wall and parapet', () => {
    for (let i = 20; i < 2000; i++) {
      const u = i / 2000, c = spiralPoint(u), r = Math.hypot(c.x - OFFICE.x, c.z - OFFICE.z), nx = (c.x - OFFICE.x) / r, nz = (c.z - OFFICE.z) / r;
      for (const off of [-HALF + 0.4, 0, HALF - 0.4]) {
        const q = { x: c.x + nx * off, z: c.z + nz * off }, h = officeHeight(q.x, q.z);
        expect(Math.abs(h! - c.y)).toBeLessThan(0.05);
        const x = q.x, z = q.z; officeCollide(q, 0.35);
        expect(Math.hypot(q.x - x, q.z - z)).toBeLessThan(0.01);
      }
      for (const dir of [-1, 1]) { // push hard against either side for a while
        const q = { x: c.x, z: c.z };
        for (let s = 0; s < 40; s++) { q.x += nx * dir * 0.2; q.z += nz * dir * 0.2; officeCollide(q, 0.35); }
        expect(Math.abs(Math.hypot(q.x - OFFICE.x, q.z - OFFICE.z) - r)).toBeLessThan(HALF);
      }
    }
  });

  test('cannot be entered from outside, except at the foot', () => {
    for (let i = 0; i < 720; i++) {
      const phi = (i / 720) * Math.PI * 2, a = phi + Math.PI / 2;
      if (phi < OPENING + 0.02) continue;
      const p = { x: OFFICE.x + Math.cos(a) * 80, z: OFFICE.z + Math.sin(a) * 80 };
      for (let s = 0; s < 400; s++) { p.x -= Math.cos(a) * 0.15; p.z -= Math.sin(a) * 0.15; officeCollide(p, 0.35); }
      const r = Math.hypot(p.x - OFFICE.x, p.z - OFFICE.z), outer = SPIRAL.r0 - (SPIRAL.r0 - SPIRAL.r1) / SPIRAL.turns * (phi / (Math.PI * 2)) + HALF;
      expect(r).toBeGreaterThan(outer + 0.3);
    }
  });

  test('leads from the plaza onto the ramp', () => {
    const p = { x: 0, z: -66 };
    for (let s = 0; s < 100; s++) { p.z -= 0.3; officeCollide(p, 0.35); }
    expect(p.z).toBeGreaterThan(-92.5); expect(p.z).toBeLessThan(-91);
    for (let s = 0; s < 100; s++) { p.x -= 0.3; officeCollide(p, 0.35); }
    expect(officeHeight(p.x, p.z)!).toBeGreaterThan(1);
  });

  test('ends on the landing', () => {
    const p = { x: 0, z: OFFICE.z + 14 };
    for (let s = 0; s < 100; s++) { p.x -= 0.2; p.z -= 0.05; officeCollide(p, 0.35); expect(officeHeight(p.x, p.z)).toBeCloseTo(130, 1); }
  });
});
