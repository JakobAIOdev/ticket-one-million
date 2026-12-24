import { CELL, type Cell, type Dir, type MachineDef, type Port } from './types';
/** dir rotates clockwise seen from above: 0 = north, 1 = east. */
export function footprint(def: MachineDef, dir: Dir): { w: number; h: number } {
  return dir % 2 === 0 ? { w: def.w, h: def.h } : { w: def.h, h: def.w };
}
/** World-space port of a placed machine: its own cell, the face, and the neighbouring cell beyond that face. */
export function portAt(def: MachineDef, x: number, y: number, dir: Dir, p: Port): { cell: Cell; side: Dir; next: Cell } {
  const { w, h } = def; let cx = p.dx, cy = p.dy;
  if (dir === 1) [cx, cy] = [h - 1 - p.dy, p.dx];
  else if (dir === 2) [cx, cy] = [w - 1 - p.dx, h - 1 - p.dy];
  else if (dir === 3) [cx, cy] = [p.dy, w - 1 - p.dx];
  const side = ((p.side + dir) % 4) as Dir; const s = STEP[side]!;
  return { cell: { x: x + cx, y: y + cy }, side, next: { x: x + cx + s.x, y: y + cy + s.y } };
}
export const STEP: readonly Cell[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
/** World centre of a placed machine. Model rotation about Y is `-dir * PI / 2`. */
export function centerOf(def: MachineDef, x: number, y: number, dir: Dir): { x: number; z: number } {
  const f = footprint(def, dir); return { x: (x + f.w / 2) * CELL, z: (y + f.h / 2) * CELL };
}
export function cellAt(x: number, z: number): Cell { return { x: Math.floor(x / CELL), y: Math.floor(z / CELL) }; }
