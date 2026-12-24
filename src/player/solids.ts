/** Collision between the player and placed machines. Pure: only needs a lookup by cell. */
import { CELL, type Machine, type MachineId } from '@/shared/types';
import { MACHINES } from '@/content/machines';
import { STEP, footprint } from '@/shared/grid';

export type MachineLookup = (x: number, y: number) => Machine | undefined;

/** Things one walks on or through, with the height of the walking surface in metres. */
export const FLAT: Partial<Record<MachineId, number>> = {
  belt: 0.42, fastBelt: 0.42, rope: 0, walkway: 0.3, trampoline: 0.5, bouncyCastle: 0.5,
};
/** Heights of solid machines, as their models have them (tests/player-heights.test.ts); one can stand on them after a flight. */
const TALL: Partial<Record<MachineId, number>> = {
  wasteBin: 1.7, paperTree: 4.5, paperMill: 2.9, pulpPlant: 4, handPress: 1.5, printer: 2.5, rotaryPress: 4,
  stampDesk: 1.7, stampBot: 2.5, stampHammer: 4.2, stampCarousel: 4.6, laminator: 2.9, binder: 2.1, goldSealer: 3.5,
  copier: 2, splitter: 1, merger: 1.1, tunnel: 1.5, tubeMail: 3.7, formCannon: 2.4, storage: 2.5, foldingTable: 1.8,
  counter: 3.2, doubleCounter: 3.8, driveIn: 4.4, megaCounter: 5.2, slide: 4, peopleCannon: 3.4, hamsterWheel: 2.4,
  windmill: 4.9, fileFurnace: 4.1, internOffice: 3.1, coffeeMachine: 2, plant: 1.5, officeCat: 1.4,
  elevatorMusic: 2.3, brassBand: 2.9, confettiCannon: 1.5, pigeonLoft: 3.3, gong: 2,
};
export const heightOf = (id: MachineId): number => FLAT[id] ?? TALL[id] ?? 2;
export const isFlat = (id: MachineId): boolean => FLAT[id] !== undefined;

/** Solid boxes are slightly smaller than their cells, so tight aisles stay comfortable. */
const INSET = 0.1;
/** Surfaces this much above the feet are stepped onto instead of blocking. */
const LEDGE = 0.35;

export function machineGround(at: MachineLookup, x: number, z: number, feet: number, base: number): number {
  const m = at(Math.floor(x / CELL), Math.floor(z / CELL));
  if (!m) return base;
  const top = base + heightOf(m.def);
  if (isFlat(m.def)) return top;
  return feet >= top - LEDGE ? top : base;
}

const hit = (m: Machine, feet: number, base: number): boolean => !isFlat(m.def) && feet < base + heightOf(m.def) - LEDGE;

function overlaps(at: MachineLookup, x: number, z: number, r: number, feet: number, base: number): boolean {
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((z - r) / CELL), y1 = Math.floor((z + r) / CELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const m = at(cx, cy); if (!m || !hit(m, feet, base)) continue;
    const f = footprint(MACHINES[m.def], m.dir);
    const nx = Math.max(m.x * CELL + INSET, Math.min(x, (m.x + f.w) * CELL - INSET)), nz = Math.max(m.y * CELL + INSET, Math.min(z, (m.y + f.h) * CELL - INSET));
    if ((x - nx) ** 2 + (z - nz) ** 2 < r * r - 1e-6) return true;
  }
  return false;
}

/** Circle against machine boxes. Returns true when the position had to be corrected. */
export function resolveMachines(at: MachineLookup, r: number, feet: number, base: number, p: { x: number; z: number }): boolean {
  let any = false;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    const x0 = Math.floor((p.x - r) / CELL), x1 = Math.floor((p.x + r) / CELL), y0 = Math.floor((p.z - r) / CELL), y1 = Math.floor((p.z + r) / CELL);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const m = at(cx, cy); if (!m || !hit(m, feet, base)) continue;
      const f = footprint(MACHINES[m.def], m.dir);
      const l = m.x * CELL + INSET, t = m.y * CELL + INSET, rr = (m.x + f.w) * CELL - INSET, bb = (m.y + f.h) * CELL - INSET;
      const nx = Math.max(l, Math.min(p.x, rr)), nz = Math.max(t, Math.min(p.z, bb));
      const dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { p.x = nx + (dx / d) * r; p.z = nz + (dz / d) * r; }
      else { // centre inside: leave through the nearest face
        const a = p.x - l, b = rr - p.x, c = p.z - t, e = bb - p.z, k = Math.min(a, b, c, e);
        if (k === a) p.x = l - r; else if (k === b) p.x = rr + r; else if (k === c) p.z = t - r; else p.z = bb + r;
      }
      moved = any = true;
    }
    if (!moved) return any;
  }
  return any;
}

/** Nearest place without a solid machine, searched in rings. Used when a machine is built on top of the player. */
export function nearestFree(at: MachineLookup, r: number, feet: number, base: number, x: number, z: number, ok: (x: number, z: number) => boolean = () => true): { x: number; z: number } | null {
  if (!overlaps(at, x, z, r, feet, base) && ok(x, z)) return { x, z };
  for (let d = 0.4; d <= 40; d += 0.4) {
    const n = Math.max(8, Math.ceil((d * Math.PI * 2) / 0.6));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (!overlaps(at, px, pz, r, feet, base) && ok(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}
export const isStuck = overlaps;

/** Belts and walkways carry whoever stands on them. */
export function machineDrift(at: MachineLookup, x: number, z: number, out: { x: number; z: number }): void {
  const m = at(Math.floor(x / CELL), Math.floor(z / CELL)); if (!m) return;
  const v = m.def === 'belt' ? 1.1 : m.def === 'fastBelt' ? 2.6 : m.def === 'walkway' ? 3 : 0;
  if (v === 0 || m.status === 'noPower') return;
  const s = STEP[m.dir]!; out.x = s.x * v; out.z = s.y * v;
}
