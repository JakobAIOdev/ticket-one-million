/**
 * Pure maths of the Office: where the ramp is, how high it is and who may walk where. No DOM, no Three.
 * `t` is the angle walked since the foot of the ramp (0 .. 14 PI), `phi` the same angle within one turn (0 = front,
 * growing towards -X). The ramp of turn k at phi is the ramp at t = phi + k * TAU.
 */
import { SPIRAL } from '@/shared/queuePath';
import { OFFICE } from '@/shared/types';

export const TAU = Math.PI * 2;
export const T_END = SPIRAL.turns * TAU;
/** Radius lost and height gained per turn. */
export const PITCH = (SPIRAL.r0 - SPIRAL.r1) / SPIRAL.turns;
export const RISE = (SPIRAL.y1 - SPIRAL.y0) / SPIRAL.turns;
export const HALF = SPIRAL.rampWidth / 2;
/** The ramp ends in a level landing in front of Counter 1 that reaches this far (radians) past u = 1. */
export const LANDING = 0.62;
/** Radius of the drum that carries the crown; the counter window is cut into its front. */
export const DRUM = 11.3;
/** The outer parapet starts here; before it people step onto the ramp from the plaza. */
export const OPENING = 0.066;
/** Stone corner right of the ramp foot, flush with the inner wall. */
const CORNER = 0.13;

export const rAt = (t: number): number => SPIRAL.r0 - (PITCH * t) / TAU;
export const yAt = (t: number): number => SPIRAL.y0 + (RISE * Math.min(t, T_END)) / TAU;
/** How far the outer wall of the lowest ramp stands out from the ramp's edge (it grows with the ramp). */
export const footDepth = (t: number): number => 0.7 + 0.85 * Math.min(1, yAt(t) / 6);

const phiOf = (dx: number, dz: number): number => { const p = Math.atan2(dz, dx) - Math.PI / 2; return p < 0 ? p + TAU : p; };
/** Index of the turn whose ramp is nearest to (r, phi); 7 is the landing. */
function turnAt(r: number, phi: number): number {
  const k = Math.round((SPIRAL.r0 - r) / PITCH - phi / TAU);
  return Math.max(0, Math.min(phi <= LANDING ? SPIRAL.turns : SPIRAL.turns - 1, k));
}

// ---------- gate in front of the ramp foot ----------
export const GATE = { z: -81.5, x: 8.6, hw: 3.6, hd: 1.7, step: 0.3, tread: 0.5, columns: [6.5, 10.7] as const, columnR: 0.95 } as const;
function gateHeight(x: number, z: number): number | null {
  const e = Math.max(Math.abs(Math.abs(x) - GATE.x) - GATE.hw, Math.abs(z - GATE.z) - GATE.hd);
  return e <= 0 ? 3 * GATE.step : e <= GATE.tread ? 2 * GATE.step : e <= 2 * GATE.tread ? GATE.step : null;
}

export function officeHeight(x: number, z: number): number | null {
  const dx = x - OFFICE.x, dz = z - OFFICE.z, r = Math.hypot(dx, dz);
  if (r > SPIRAL.r0 + HALF + 1.6) return gateHeight(x, z);
  if (r < DRUM) return SPIRAL.y1;
  const phi = phiOf(dx, dz), k = turnAt(r, phi), t = phi + k * TAU;
  if (k === 0 && r > rAt(t) + HALF + 0.6) return null;
  return yAt(t);
}

/** Keeps a circle on the ramp or outside the tower, whichever side it is on. */
export function officeCollide(p: { x: number; z: number }, radius: number): void {
  const dx = p.x - OFFICE.x, dz = p.z - OFFICE.z, r = Math.hypot(dx, dz);
  if (r > SPIRAL.r0 + HALF + 1.6 + radius) return;
  let phi = r < 1e-6 ? 0 : phiOf(dx, dz), out = r;
  const outer = rAt(phi) + HALF, inner = SPIRAL.r0 - HALF + radius;
  if (phi < OPENING && r > SPIRAL.r0 - PITCH / 2) out = Math.max(r, rAt(phi) - HALF + radius);
  else if (phi > TAU - CORNER && r > SPIRAL.r0 - PITCH / 2) out = Math.max(r, inner);
  else if (r > outer + footDepth(phi) / 2) out = Math.max(r, outer + (phi > TAU - CORNER ? inner - outer : footDepth(phi) + radius));
  else {
    // past the end of the landing: back onto it rather than down to the turn below
    const end = LANDING - radius / SPIRAL.r1;
    if (phi > end && phi < Math.PI && r < rAt(phi + T_END) + PITCH / 2) phi = end;
    const c = rAt(phi + turnAt(r, phi) * TAU);
    out = Math.min(c + HALF - radius, Math.max(c - HALF + radius, DRUM + 0.2 + radius, r));
  }
  const a = phi + Math.PI / 2;
  if (out !== r || phi !== phiOf(dx, dz)) { p.x = OFFICE.x + Math.cos(a) * out; p.z = OFFICE.z + Math.sin(a) * out; }
}
