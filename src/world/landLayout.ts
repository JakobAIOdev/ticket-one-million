/** Where the landscape puts things: shared constants, the "keep clear" test and the terrain height. Metres. */
import { FEEDER, SECTIONS } from '@/shared/queuePath';
import { CELL, OFFICE, SPAWN, ZONES } from '@/shared/types';

export interface Rect { x0: number; z0: number; x1: number; z1: number }
export const zoneRect = (i: number): Rect => { const z = ZONES[i]!; return { x0: z.x0 * CELL, z0: z.y0 * CELL, x1: z.x1 * CELL, z1: z.y1 * CELL }; };
export const SITE = zoneRect(ZONES.length - 1);
/** The player stays inside this box; a tall hedge stands on its edge. */
export const WALK: Rect = { x0: -125, z0: -232, x1: 125, z1: 95 };
export const FOUNTAIN = { x: 0, z: 76, r: 8.2 } as const;
export const BANDSTAND = { x: -103, z: 2, r: 6 } as const;
export const STATUE = { x: 103, z: 2 } as const;

const segs: [number, number, number, number][] = [];
for (const pts of [FEEDER, ...SECTIONS.slice(0, 5).map((s) => s.points)]) for (let i = 1; i < pts.length; i++) {
  const a = pts[i - 1]!, b = pts[i]!; if (a.y < 0.5) segs.push([a.x, a.z, b.x, b.z]);
}
/** True when a thing of radius r may stand at (x, z) without ever being in the way. */
export function clear(x: number, z: number, r: number): boolean {
  if (x > SITE.x0 - 2 - r && x < SITE.x1 + 2 + r && z > SITE.z0 - 1 - r && z < SITE.z1 + 1 + r) return false;
  if (x < WALK.x0 + r || x > WALK.x1 - r || z < WALK.z0 + r || z > WALK.z1 - r) return false;
  if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 2.5 + r || Math.hypot(x - OFFICE.x, z - OFFICE.z) < 71 + r) return false;
  if (Math.abs(x) < 8 + r && z < SITE.z0 && z > OFFICE.z) return false;
  for (const [ax, az, bx, bz] of segs) {
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, u = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
    if (Math.hypot(x - ax - dx * u, z - az - dz * u) < 2.5 + r) return false;
  }
  return true;
}

const smooth = (a: number, b: number, v: number) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
/** Flat where one can walk, rolling hills beyond. */
export function terrainHeight(x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x) - 134), dz = Math.max(0, z - 104, -242 - z), d = Math.hypot(dx, dz);
  if (d <= 0) return 0;
  const roll = 9 + 7 * Math.sin(x * 0.019 + 1.3) * Math.cos(z * 0.022 + 0.4) + 4 * Math.sin(x * 0.043 + z * 0.031);
  return smooth(0, 130, d) * roll + smooth(220, 640, d) * (16 + 12 * Math.sin(x * 0.0083 + z * 0.0061));
}
