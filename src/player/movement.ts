/** Pure first-person movement: no DOM, no Three. Tested in tests/player-movement.test.ts. */

export interface Body {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  grounded: boolean;
  /** Seconds since the feet last touched the ground. */
  air: number;
  /** Remaining time in which an early jump press still counts. */
  jumpBuffer: number;
  /** True after a trampoline, slide or cannon: low air control, no short-hop cut. */
  launched: boolean;
  /** Whether the current ascent came from the jump key and may be cut short. */
  jumping: boolean;
  /** Walk cycle, 0..2PI per two steps, and its strength 0..1. */
  phase: number; amp: number;
}

export interface MoveInput { fwd: number; side: number; sprint: boolean; jumpHeld: boolean; yaw: number }
export interface MoveStats { walkSpeed: number; /** metres */ jumpHeight: number }

export interface MoveEnv {
  /** Height of whatever carries the feet at this place. */
  ground(x: number, z: number, feet: number): number;
  /** Pushes a circle out of everything solid at this height. Writes the result into `out`. */
  resolve(x: number, z: number, radius: number, feet: number, out: { x: number; z: number }): void;
  /** Bounce speed (m/s) when landing here, 0 for normal ground. */
  bounce(x: number, z: number, impact: number, jumpHeld: boolean): number;
  /** Moving floor (belts, walkways), written into `out`. */
  drift(x: number, z: number, out: { x: number; z: number }): void;
}

export interface MoveResult { jumped: boolean; landed: number; bounced: number; steps: number }

export const RADIUS = 0.34;
export const GRAVITY = 21;
export const STEP_UP = 0.62;
export const COYOTE = 0.12;
export const JUMP_BUFFER = 0.13;
export const SPRINT = 1.6;
const STRIDE = 2.1; // metres per step
const MAX_FALL = 38;

export function createBody(x: number, z: number, y = 0): Body {
  return { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true, air: 0, jumpBuffer: 0, launched: false, jumping: false, phase: 0, amp: 0 };
}

const spot = { x: 0, z: 0 };
const flow = { x: 0, z: 0 };

/** Advances the body, splitting into substeps so that fast flights never tunnel. `res` is reset and filled. */
export function stepBody(b: Body, i: MoveInput, s: MoveStats, env: MoveEnv, dt: number, res: MoveResult): void {
  res.jumped = false; res.landed = 0; res.bounced = 0; res.steps = 0;
  if (!(dt > 0)) return;
  dt = Math.min(dt, 0.1);
  const speed = Math.max(Math.hypot(b.vx, b.vz), Math.abs(b.vy));
  const n = Math.min(24, Math.max(1, Math.ceil(dt * 60 - 1e-6), Math.ceil((speed * dt) / 0.3)));
  for (let k = 0; k < n; k++) sub(b, i, s, env, dt / n, res);
}

function sub(b: Body, i: MoveInput, s: MoveStats, env: MoveEnv, dt: number, res: MoveResult): void {
  // Wish velocity in world space. yaw 0 looks to -Z, positive yaw turns left.
  let f = i.fwd, r = i.side;
  const len = Math.hypot(f, r);
  if (len > 1) { f /= len; r /= len; }
  const max = s.walkSpeed * (i.sprint && f > 0 ? SPRINT : 1);
  const sin = Math.sin(i.yaw), cos = Math.cos(i.yaw);
  const wx = (-sin * f + cos * r) * max, wz = (-cos * f - sin * r) * max;
  const wishing = len > 0.01;
  // Exponential approach: snappy start, short slide when stopping, gentle steering in the air.
  const rate = b.grounded ? (wishing ? 13 : 11) : b.launched ? (wishing ? 1.1 : 0) : (wishing ? 4.5 : 0.6);
  const a = 1 - Math.exp(-rate * dt);
  b.vx += (wx - b.vx) * a; b.vz += (wz - b.vz) * a;

  if (b.jumpBuffer > 0) b.jumpBuffer -= dt;
  if (b.jumpBuffer > 0 && (b.grounded || (b.air < COYOTE && !b.jumping && !b.launched))) {
    b.vy = Math.sqrt(2 * GRAVITY * Math.max(0.1, s.jumpHeight));
    b.grounded = false; b.jumping = true; b.jumpBuffer = 0; b.air = COYOTE; res.jumped = true;
  }

  flow.x = 0; flow.z = 0;
  if (b.grounded) env.drift(b.x, b.z, flow);
  const nx = b.x + (b.vx + flow.x) * dt, nz = b.z + (b.vz + flow.z) * dt;
  env.resolve(nx, nz, RADIUS, b.y, spot);
  let px = spot.x, pz = spot.z;
  if (!Number.isFinite(px) || !Number.isFinite(pz)) { px = b.x; pz = b.z; }
  // Remove only the velocity that points into the obstacle, so walls are slid along.
  const cx = px - nx, cz = pz - nz, cl = Math.hypot(cx, cz);
  if (cl > 1e-5) {
    const vn = (b.vx * cx + b.vz * cz) / cl;
    if (vn < 0) { b.vx -= (cx / cl) * vn; b.vz -= (cz / cl) * vn; }
  }
  let g = env.ground(px, pz, b.y);
  if (g > b.y + STEP_UP) {
    const here = env.ground(b.x, b.z, b.y);
    if (here <= b.y + STEP_UP) { // a ledge ahead: try each axis alone, else stay
      const gx = env.ground(px, b.z, b.y), gz = env.ground(b.x, pz, b.y);
      if (gx <= b.y + STEP_UP) { pz = b.z; b.vz = 0; g = gx; }
      else if (gz <= b.y + STEP_UP) { px = b.x; b.vx = 0; g = gz; }
      else { px = b.x; pz = b.z; b.vx = 0; b.vz = 0; g = here; }
    } // otherwise the ground rose under us: come up with it
  }
  const moved = Math.hypot(px - b.x, pz - b.z);
  b.x = px; b.z = pz;

  if (b.grounded) {
    if (b.y - g > STEP_UP) { b.grounded = false; b.air = 0; b.vy = 0; }
    else { b.y = g; b.vy = 0; b.air = 0; b.jumping = false; }
  }
  if (!b.grounded) {
    b.air += dt;
    const cut = b.jumping && !i.jumpHeld && b.vy > 0 ? 2.2 : 1;
    b.vy = Math.max(-MAX_FALL, b.vy - GRAVITY * cut * dt);
    b.y += b.vy * dt;
    if (b.y <= g) {
      if (b.vy > 0) b.y = g; // brushed a step while rising
      else {
        const impact = -b.vy, up = env.bounce(b.x, b.z, impact, i.jumpHeld);
        b.y = g; b.launched = false; b.jumping = false;
        if (up > 0) { b.vy = up; b.air = COYOTE; b.launched = false; res.bounced = Math.max(res.bounced, up); }
        else { b.vy = 0; b.air = 0; b.grounded = true; res.landed = Math.max(res.landed, impact); }
      }
    }
  }

  const v = b.grounded ? moved / dt : 0;
  const target = b.grounded && wishing ? Math.min(1, v / Math.max(1, s.walkSpeed)) : 0;
  b.amp += (target - b.amp) * (1 - Math.exp(-9 * dt));
  if (b.grounded && v > 0.3) {
    const before = Math.floor(b.phase / Math.PI);
    b.phase += (Math.min(moved, 1) / STRIDE) * Math.PI;
    if (Math.floor(b.phase / Math.PI) !== before) res.steps++;
    if (b.phase >= Math.PI * 2) b.phase -= Math.PI * 2;
  }
}

/** Throws the body into the air. */
export function launch(b: Body, vx: number, vy: number, vz: number): void {
  b.vx = vx; b.vy = vy; b.vz = vz; b.grounded = false; b.launched = true; b.jumping = false; b.jumpBuffer = 0; b.air = 1;
}
/** Horizontal speed needed to land `dist` metres away, starting `drop` metres above the target, with this vy. */
export function speedForRange(dist: number, vy: number, drop: number): number {
  const t = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, drop))) / GRAVITY;
  return dist / Math.max(0.1, t);
}
