import { expect, test } from 'vitest';
import { MACHINES } from '@/content/machines';
import { MACHINE_IDS, ZONES, CELL, type Dir } from '@/shared/types';
import { FEEDER, SECTIONS } from '@/shared/queuePath';
import { footprint, portAt } from '@/shared/grid';
test('every machine id is defined and ports face out of the footprint', () => {
  for (const id of MACHINE_IDS) {
    const d = MACHINES[id]; expect(d, id).toBeDefined();
    for (const p of [...d.inputs, ...d.outputs]) for (const dir of [0, 1, 2, 3] as Dir[]) {
      const f = footprint(d, dir), q = portAt(d, 0, 0, dir, p);
      const inside = (c: { x: number; y: number }) => c.x >= 0 && c.y >= 0 && c.x < f.w && c.y < f.h;
      expect(inside(q.cell), `${id} ${dir}`).toBe(true); expect(inside(q.next), `${id} ${dir}`).toBe(false);
    }
  }
});
test('queue section n leaves every zone unlocked up to chapter n free', () => {
  for (const s of SECTIONS) for (const z of ZONES.filter((z) => z.chapter <= s.chapter)) for (const p of s.points)
    expect(p.x > z.x0 * CELL && p.x < z.x1 * CELL && p.z > z.y0 * CELL && p.z < z.y1 * CELL, `${s.chapter} in ${z.id}`).toBe(false);
});
test('feeder is outside every build zone', () => {
  for (const p of FEEDER) for (const z of ZONES) expect(p.z >= z.y1 * CELL).toBe(true);
});
