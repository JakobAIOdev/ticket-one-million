/** Unconditionally stable damped spring (implicit Euler). freq in Hz, damp 1 = critical. */
export class Spring {
  v = 0;
  constructor(public x = 0, public freq = 5, public damp = 0.6) {}
  step(target: number, dt: number): number {
    const w = this.freq * 6.2831853;
    const f = 1 + 2 * dt * this.damp * w;
    const hoo = dt * w * w;
    const inv = 1 / (f + dt * hoo);
    const x = (f * this.x + dt * this.v + dt * hoo * target) * inv;
    this.v = (this.v + hoo * (target - this.x)) * inv;
    this.x = x;
    return x;
  }
  reset(x = 0): void { this.x = x; this.v = 0; }
}

/** Many springs with common tuning in flat arrays. */
export class SpringBank {
  readonly x: Float32Array;
  readonly v: Float32Array;
  constructor(readonly n: number, public freq: number, public damp: number) {
    this.x = new Float32Array(n);
    this.v = new Float32Array(n);
  }
  step(target: ArrayLike<number>, dt: number): void {
    const { x, v } = this;
    const w = this.freq * 6.2831853;
    const f = 1 + 2 * dt * this.damp * w;
    const hoo = dt * w * w;
    const inv = 1 / (f + dt * hoo);
    for (let i = 0; i < this.n; i++) {
      const x0 = x[i]!, t = target[i]!;
      x[i] = (f * x0 + dt * v[i]! + dt * hoo * t) * inv;
      v[i] = (v[i]! + hoo * (t - x0)) * inv;
    }
  }
  snap(target: ArrayLike<number>): void {
    for (let i = 0; i < this.n; i++) { this.x[i] = target[i]!; this.v[i] = 0; }
  }
}

export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const smooth = (t: number): number => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
/** 0 to 1 with overshoot. */
export const backOut = (t: number): number => { const c = clamp(t, 0, 1) - 1; return 1 + 2.7 * c * c * c + 1.7 * c * c; };
