import { clamp } from './rng';
export interface Listener { x: number; y: number; z: number; yaw: number }
export interface Place { gain: number; pan: number; dist: number }
/** Yaw 0 looks to -Z, positive yaw turns left (as three.js rotation.y and src/player). Right of the view is (cos yaw, -sin yaw) in x/z. */
export function place(l: Listener, x: number, y: number, z: number, near = 4): Place {
  const dx = x - l.x, dy = y - l.y, dz = z - l.z, flat = Math.hypot(dx, dz), dist = Math.hypot(flat, dy);
  const side = flat < 1e-3 ? 0 : (dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw)) / flat;
  const width = 0.85 * clamp(flat / 3, 0, 1); // what stands at your feet is in the middle
  const g = dist <= near ? 1 : (near / dist) ** 1.25 * clamp((110 - dist) / 40, 0, 1);
  return { gain: g, pan: side * width, dist };
}
