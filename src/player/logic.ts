/** Pure interaction logic: stamp ring, hold-to-repeat, belt dragging, throw arcs. Tested in tests/player-logic.test.ts. */
import type { Cell, Dir, Machine, MachineDef, MachineId, StampGrade } from '@/shared/types';
import { CELL } from '@/shared/types';
import { STEP, footprint } from '@/shared/grid';

// ---------- Stamp ring ----------
/**
 * Runs from t = 0 to 1. The perfect zone is the END of the ring: t >= 1 - window.
 * Reaching 1 without doing anything yields 'ok', so simply holding E always works.
 */
export interface Ring { t: number; window: number; duration: number }
export const startRing = (duration: number, window: number): Ring =>
  ({ t: 0, window: Math.min(0.6, Math.max(0.06, window)), duration: Math.max(0.12, duration) });
export const inWindow = (r: Ring): boolean => r.t >= 1 - r.window;
/** What the ring yields this frame, or null while it keeps running. */
export function stepRing(r: Ring, dt: number, held: boolean, click: boolean): StampGrade | 'cancel' | null {
  r.t = Math.min(1, r.t + dt / r.duration);
  if (click) return inWindow(r) ? 'perfect' : 'miss';
  if (!held) return inWindow(r) ? 'perfect' : 'cancel';
  return r.t >= 1 ? 'ok' : null;
}

// ---------- Hold to repeat ----------
export interface Repeat { wait: number; count: number }
/** Returns how many to move now (0 = nothing yet). Holding speeds up and then moves handfuls. */
export function stepRepeat(r: Repeat, dt: number): number {
  r.wait -= dt;
  if (r.wait > 0) return 0;
  r.count++;
  r.wait = r.count === 1 ? 0.24 : Math.max(0.07, 0.14 - r.count * 0.008);
  return r.count < 8 ? 1 : r.count < 16 ? 2 : r.count < 24 ? 4 : 8;
}

// ---------- Building ----------
/** Origin cell so that the footprint is centred on the aimed point. */
export function originFor(def: MachineDef, dir: Dir, x: number, z: number): Cell {
  const f = footprint(def, dir);
  return { x: Math.round(x / CELL - f.w / 2), y: Math.round(z / CELL - f.h / 2) };
}
export const isLine = (id: MachineId): boolean => id === 'belt' || id === 'fastBelt' || id === 'rope';

export interface Placement { x: number; y: number; dir: Dir }
export interface Drag { x: number; y: number; dir: Dir; turned: boolean }
export const startDrag = (c: Cell, dir: Dir): Drag => ({ x: c.x, y: c.y, dir, turned: false });
const MAX_DRAG = 64;
/**
 * Moves the end of a dragged line to `to` in straight steps, longer axis first. Every cell left behind is
 * returned with the direction in which the line left it, so corners come out right without later fixes.
 */
export function dragTo(d: Drag, to: Cell): Placement[] {
  const out: Placement[] = [];
  while ((d.x !== to.x || d.y !== to.y) && out.length < MAX_DRAG) {
    const dx = to.x - d.x, dy = to.y - d.y;
    let dir: Dir;
    const ahead = STEP[d.dir]!;
    const alongNow = d.turned && (ahead.x * dx > 0 || ahead.y * dy > 0);
    if (alongNow) dir = d.dir; // finish the current straight before turning
    else if (Math.abs(dx) >= Math.abs(dy)) dir = dx > 0 ? 1 : 3;
    else dir = dy > 0 ? 2 : 0;
    out.push({ x: d.x, y: d.y, dir });
    d.dir = dir; d.turned = true; d.x += STEP[dir]!.x; d.y += STEP[dir]!.y;
  }
  return out;
}
/** Direction for a new belt so that it continues whatever flows into this cell; null when nothing does. */
export function continueDir(at: (x: number, y: number) => Machine | undefined, c: Cell): Dir | null {
  for (let s = 0; s < 4; s++) {
    const m = at(c.x + STEP[s]!.x, c.y + STEP[s]!.y);
    if (m && (m.def === 'belt' || m.def === 'fastBelt') && m.dir === (s + 2) % 4) return m.dir;
  }
  return null;
}
/** Quarter turn (0..3) the player faces, in Dir terms. */
export function facing(yaw: number): Dir { return ((((-Math.round(yaw / (Math.PI / 2))) % 4) + 4) % 4) as Dir; }

export const LINKABLE: ReadonlySet<MachineId> = new Set<MachineId>(['tunnel', 'tubeMail', 'formCannon']);

// ---------- Throwing ----------
export const THROW_GRAVITY = 12;
export interface Shot { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }
/** `charge` 0..1 adds force; a quick click already throws well. */
export function throwVelocity(yaw: number, pitch: number, power: number, charge: number, out: { vx: number; vy: number; vz: number }): void {
  const speed = power * (0.8 + 0.6 * charge), p = Math.min(1.35, pitch + 0.16), c = Math.cos(p);
  out.vx = -Math.sin(yaw) * c * speed; out.vz = -Math.cos(yaw) * c * speed; out.vy = Math.sin(p) * speed;
}
export function stepShot(s: Shot, dt: number): void {
  s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt - 0.5 * THROW_GRAVITY * dt * dt; s.vy -= THROW_GRAVITY * dt; s.t += dt;
}

/** Marches a view ray to the ground. The horizontal distance is limited, so there is always a result. */
export function aimGround(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number,
  height: (x: number, z: number) => number, out: { x: number; z: number }): void {
  const h = Math.hypot(dx, dz) || 1e-6;
  let t = 0;
  const tMax = Math.min(60, max / h);
  while (t < tMax) {
    const x = ox + dx * t, z = oz + dz * t;
    if (oy + dy * t <= height(x, z)) break;
    t = Math.min(tMax, t + 0.1);
  }
  out.x = ox + dx * t; out.z = oz + dz * t;
}
