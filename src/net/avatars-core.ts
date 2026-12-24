/** Pure parts of the avatars: interpolation buffer, name sanitising, ray test. No DOM, no Three. */

export interface Pose3 { x: number; y: number; z: number; yaw: number; pitch: number }

/** Shortest signed angle from a to b. */
export function angleDelta(a: number, b: number): number {
  const d = (b - a) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}

const F = 6; // t x y z yaw pitch
const CAP = 16;
/** Ring buffer of ~15 Hz samples, read a little in the past so motion between packets is smooth. */
export class PoseBuffer {
  private readonly d = new Float64Array(CAP * F);
  private head = 0; // next write slot
  private n = 0;
  constructor(readonly delay = 0.12, readonly snapDistance = 5) {}

  private last(k: number): number { return ((this.head - 1 - k + CAP * 2) % CAP) * F; }
  private write(t: number, x: number, y: number, z: number, yaw: number, pitch: number): void {
    const o = this.head * F, d = this.d;
    d[o] = t; d[o + 1] = x; d[o + 2] = y; d[o + 3] = z; d[o + 4] = yaw; d[o + 5] = pitch;
    this.head = (this.head + 1) % CAP; this.n = Math.min(CAP, this.n + 1);
  }
  /** Adds a sample if anything changed. Returns true when the player was teleported. Non-finite data is ignored. */
  push(t: number, x: number, y: number, z: number, yaw: number, pitch: number): boolean {
    if (!Number.isFinite(x + y + z + yaw + pitch)) return false;
    if (this.n === 0) { this.write(t, x, y, z, yaw, pitch); return true; }
    const d = this.d, o = this.last(0);
    if (d[o + 1] === x && d[o + 2] === y && d[o + 3] === z && d[o + 4] === yaw && d[o + 5] === pitch) return false;
    if (Math.hypot(x - d[o + 1]!, y - d[o + 2]!, z - d[o + 3]!) > this.snapDistance) {
      this.n = 0; this.write(t, x, y, z, yaw, pitch); return true;
    }
    // After standing still the old sample is stale: movement started just now, not back then.
    if (t - d[o]! > 0.16) this.write(t - 1 / 15, d[o + 1]!, d[o + 2]!, d[o + 3]!, d[o + 4]!, d[o + 5]!);
    // Unwrap yaw so blending never spins the long way round.
    this.write(t, x, y, z, d[this.last(0) + 4]! + angleDelta(d[this.last(0) + 4]!, yaw), pitch);
    return false;
  }
  /** Pose at time `now - delay`. Returns false while empty. */
  sample(now: number, out: Pose3): boolean {
    if (this.n === 0) return false;
    const t = now - this.delay, d = this.d;
    let k = 0;
    while (k < this.n - 1 && d[this.last(k)]! > t) k++;
    const a = this.last(k), b = k > 0 ? this.last(k - 1) : a;
    const span = d[b]! - d[a]!, u = span > 1e-9 ? Math.min(1, Math.max(0, (t - d[a]!) / span)) : 0;
    out.x = d[a + 1]! + (d[b + 1]! - d[a + 1]!) * u; out.y = d[a + 2]! + (d[b + 2]! - d[a + 2]!) * u;
    out.z = d[a + 3]! + (d[b + 3]! - d[a + 3]!) * u; out.yaw = d[a + 4]! + (d[b + 4]! - d[a + 4]!) * u;
    out.pitch = d[a + 5]! + (d[b + 5]! - d[a + 5]!) * u;
    return true;
  }
}

export const NAME_MAX = 20;
/** Names come from the network: drop control, zero-width and bidi characters, collapse spaces, cut long ones. */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Colleague';
  const clean = raw.slice(0, 400).normalize('NFC').replace(/\s+/gu, ' ').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\u2028\u2029]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim();
  const chars = Array.from(clean);
  if (chars.length === 0) return 'Colleague';
  return chars.length > NAME_MAX ? chars.slice(0, NAME_MAX - 1).join('').trimEnd() + '\u2026' : clean;
}

/** Distance along a normalised ray to an upright capsule standing at (px, py, pz), or null. */
export function rayCapsule(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, px: number, py: number, pz: number, r: number, h: number): number | null {
  const x = ox - px, z = oz - pz, lo = py + r, hi = py + h - r;
  let best = Infinity;
  const a = dx * dx + dz * dz, b = x * dx + z * dz, c = x * x + z * z - r * r;
  if (c <= 0 && oy >= lo && oy <= hi) return 0;
  if (a > 1e-9) {
    const q = b * b - a * c;
    if (q >= 0) { const t = (-b - Math.sqrt(q)) / a, y = oy + dy * t; if (t >= 0 && y >= lo && y <= hi) best = t; }
  }
  for (const cy of [lo, hi]) {
    const y = oy - cy, bb = x * dx + y * dy + z * dz, cc = x * x + y * y + z * z - r * r;
    if (cc <= 0) return 0;
    const q = bb * bb - cc;
    if (q >= 0) { const t = -bb - Math.sqrt(q); if (t >= 0 && t < best) best = t; }
  }
  return best === Infinity ? null : best;
}
