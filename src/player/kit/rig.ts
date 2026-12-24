import type * as THREE from 'three';
import { CH, sample, type Clip } from './clips';
import { createHand } from './hands';
import { PropSet, type PropId } from './props';
import { clamp, smooth, SpringBank } from './spring';
import type { Hand, HandAction, HandPose } from './types';

/** Right hand first, then left. Left values are written as if it were a right hand and mirrored on output. */
export const R = 0, L = CH;
const N = CH * 2;

/**
 * Drives a pair of detached hands: springy resting places + keyframed clips + held prop.
 * Shared by the first-person view model and the avatars.
 */
export class HandRig {
  readonly right: Hand;
  readonly left: Hand;
  readonly props: PropSet;
  /** Resting place the hands spring to; fill every frame or on change. */
  readonly base = new Float32Array(N);
  /** Added on top without smoothing (walk swing, breathing). */
  readonly extra = new Float32Array(N);
  poseR: HandPose = 'relaxed';
  poseL: HandPose = 'relaxed';
  prop: PropId | null = null;
  /** 1 while the left hand is busy carrying, so clips leave it alone. */
  leftBusy = false;
  /** Scales relative clip offsets. */
  motion = 1;
  squash = true;
  action: HandAction | null = null;
  private clip: Clip | null = null;
  private t = 0;
  private readonly bank = new SpringBank(N, 4.6, 0.62);
  private readonly key = new Float32Array(N);
  private readonly out = new Float32Array(N);
  private readonly residual = new Float32Array(N);
  private fade = 0;
  private first = true;

  constructor(private readonly clips: Record<HandAction, Clip>, opts: { skin?: number; cuff?: number; scale: number; shadow: boolean }) {
    this.right = createHand('right', opts);
    this.left = createHand('left', opts);
    this.scale = opts.scale;
    this.props = new PropSet(this.right.group, opts.shadow);
  }
  private readonly scale: number;

  get clipTime(): number { return this.t; }

  play(a: HandAction): void {
    this.capture();
    this.action = a; this.clip = this.clips[a]; this.t = 0;
  }
  stop(): void {
    if (!this.clip) return;
    this.capture();
    this.clip = null; this.action = null;
  }
  /** Remembers where the hands are; the difference to the new motion fades out, so nothing ever snaps. */
  private capture(): void {
    this.residual.set(this.out);
    this.fade = 1;
  }

  update(dt: number): void {
    if (this.first) { this.bank.snap(this.base); }
    this.bank.step(this.base, dt);
    let c = this.clip;
    if (c) {
      const before = this.t;
      this.t += dt;
      if (c.release > before && c.release <= this.t) this.props.release();
      if (this.t >= c.dur) { if (c.abs) this.capture(); c = this.clip = null; this.action = null; }
    }
    const { key, out, bank, extra, residual } = this;
    const m = this.motion;
    for (let i = 0; i < N; i++) out[i] = bank.x[i]! + extra[i]!;
    if (c) {
      sample(c.r, this.t, key, R);
      const both = c.l !== null && !this.leftBusy;
      if (both) sample(c.l!, this.t, key, L);
      const end = both ? N : CH;
      if (c.abs) { for (let i = 0; i < end; i++) out[i] = key[i]!; }
      else for (let i = 0; i < end; i++) out[i] = out[i]! + key[i]! * (i % CH === 6 ? 1 : m);
    }
    if (this.fade > 0) {
      // residual holds an absolute pose; turn it into an offset on the first frame of the new motion.
      if (this.fade === 1) for (let i = 0; i < N; i++) residual[i] = residual[i]! - out[i]!;
      this.fade = Math.max(1e-6, this.fade - dt / 0.16);
      if (this.fade <= 1e-6) this.fade = 0;
      const k = smooth(this.fade);
      for (let i = 0; i < N; i++) out[i] = out[i]! + residual[i]! * k;
    }
    this.first = false;
    this.place(this.right.group, R, 1);
    this.place(this.left.group, L, -1);

    let pr = this.poseR, pl = this.poseL;
    if (c) {
      for (const p of c.poseR) if (this.t >= p[0]) pr = p[1];
      if (!this.leftBusy) for (const p of c.poseL) if (this.t >= p[0]) pl = p[1];
    }
    this.right.setPose(pr); this.left.setPose(pl);
    this.right.update(dt); this.left.update(dt);
    this.props.current = c && c.prop !== undefined ? (this.t >= c.release ? null : c.prop) : this.prop;
    this.props.update(dt);
  }

  private place(g: THREE.Group, o: number, m: 1 | -1): void {
    const v = this.out;
    g.position.set(m * v[o]!, v[o + 1]!, v[o + 2]!);
    g.rotation.set(v[o + 3]!, m * v[o + 4]!, m * v[o + 5]!, 'YXZ');
    const s = this.squash ? clamp(v[o + 6]!, -0.5, 0.5) : 0, k = this.scale;
    // Stretch along the fingers' plane, flatten in thickness: reads as rubbery impact from any side.
    g.scale.set(k * (1 - s * 0.45), k * (1 + s * 0.5), k * (1 + s * 0.6));
  }

  /** Shorthand for filling base. */
  rest(o: number, x: number, y: number, z: number, rx: number, ry: number, rz: number): void {
    const b = this.base;
    b[o] = x; b[o + 1] = y; b[o + 2] = z; b[o + 3] = rx; b[o + 4] = ry; b[o + 5] = rz; b[o + 6] = 0;
  }
  dispose(): void { this.right.dispose(); this.left.dispose(); }
}
