/** Every visible item in the factory: follows sim positions with interpolation, survives hops between machines. */
import type { Item } from '@/shared/types';
import { createItemMesh, packLook, type ItemMesh } from './items';

export class Goods {
  /** Rebuilt every frame: detailed goods nearby, plain boxes in the distance. */
  readonly near: ItemMesh = createItemMesh(512); readonly far: ItemMesh = createItemMesh(512, true);
  private looks = new Float32Array(512 * 4);
  private slot = new Map<number, number>(); private ids: number[] = [];
  private cap = 512; private prev = new Float32Array(512 * 5); private cur = new Float32Array(512 * 5); private off = new Float32Array(512 * 3); private seen = new Uint32Array(512); private pop = new Float32Array(512);
  private refs: (Item | null)[] = []; private marks = new Uint32Array(512);
  private stamp = 0; private n = 0;
  constructor() { this.far.mesh.castShadow = false; }
  get count(): number { return this.n; }
  private grow(): void {
    const c = this.cap * 2, f = (a: Float32Array, k: number) => { const b = new Float32Array(c * k); b.set(a); return b; };
    this.prev = f(this.prev, 5); this.cur = f(this.cur, 5); this.off = f(this.off, 3); this.pop = f(this.pop, 1); this.looks = f(this.looks, 4);
    const s = new Uint32Array(c); s.set(this.seen); this.seen = s; const m = new Uint32Array(c); m.set(this.marks); this.marks = m; this.cap = c;
  }
  private static look(i: Item): number { return (i.kind === 'paper' ? 0 : i.kind === 'form' ? 1 : 2) + i.refinements.length * 4 + (i.golden ? 32 : 0); }
  /** Start of a sim tick. */
  begin(): void { this.stamp++; }
  /** Item is here in this tick. fx..fz: where a flight that just ended was, or NaN. belt: large steps are normal. */
  put(it: Item, x: number, y: number, z: number, yaw: number, tilt: number, fx = NaN, fy = 0, fz = 0, belt = false): void {
    let i = this.slot.get(it.id);
    if (i === undefined) {
      if (this.n === this.cap) this.grow();
      i = this.n++; this.slot.set(it.id, i); this.ids[i] = it.id; this.refs[i] = it; this.marks[i] = Goods.look(it); packLook(it, this.looks, i * 4);
      const p = this.prev, o = i * 5; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = yaw; p[o + 4] = tilt; this.cur.set(p.subarray(o, o + 5), o);
      const w = i * 3; this.off[w] = this.off[w + 1] = this.off[w + 2] = 0; this.pop[i] = Number.isNaN(fx) ? 0 : 1;
      if (!Number.isNaN(fx)) { this.off[w] = fx - x; this.off[w + 1] = fy - y; this.off[w + 2] = fz - z; }
    } else {
      const m = Goods.look(it); if (m !== this.marks[i]) { this.marks[i] = m; packLook(it, this.looks, i * 4); this.pop[i] = 0.4; }
      const o = i * 5, p = this.prev, c = this.cur, dx = x - c[o]!, dy = y - c[o + 1]!, dz = z - c[o + 2]!, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > (belt ? 5 : 0.3)) { // a hop: glide there instead of jumping
        const w = i * 3; if (d2 < 30) { this.off[w] = this.off[w]! - dx; this.off[w + 1] = this.off[w + 1]! - dy; this.off[w + 2] = this.off[w + 2]! - dz; } else this.off[w] = this.off[w + 1] = this.off[w + 2] = 0;
        p[o] = x; p[o + 1] = y; p[o + 2] = z;
      } else { p[o] = c[o]!; p[o + 1] = c[o + 1]!; p[o + 2] = c[o + 2]!; }
      let r = c[o + 3]!; while (yaw - r > Math.PI) r += Math.PI * 2; while (r - yaw > Math.PI) r -= Math.PI * 2;
      p[o + 3] = r; p[o + 4] = c[o + 4]!; c[o] = x; c[o + 1] = y; c[o + 2] = z; c[o + 3] = yaw; c[o + 4] = c[o + 4]! + (tilt - c[o + 4]!) * 0.3;
    }
    this.seen[i] = this.stamp;
  }
  /** End of a sim tick: forget items that are gone. */
  end(): void {
    for (let i = this.n - 1; i >= 0; i--) if (this.seen[i] !== this.stamp) {
      const l = --this.n; this.slot.delete(this.ids[i]!);
      if (i !== l) {
        this.prev.copyWithin(i * 5, l * 5, l * 5 + 5); this.cur.copyWithin(i * 5, l * 5, l * 5 + 5); this.off.copyWithin(i * 3, l * 3, l * 3 + 3);
        this.seen[i] = this.seen[l]!; this.pop[i] = this.pop[l]!; this.marks[i] = this.marks[l]!; this.ids[i] = this.ids[l]!; this.refs[i] = this.refs[l]!; this.slot.set(this.ids[i]!, i); this.looks.copyWithin(i * 4, l * 4, l * 4 + 4);
      }
      this.ids.length = this.refs.length = l;
    }
  }
  update(dt: number, a: number, cx: number, cz: number, farAt: number): void {
    const p = this.prev, c = this.cur, f = this.off, k = Math.exp(-dt * 13), lim = farAt * farAt; this.near.begin(); this.far.begin();
    for (let i = 0; i < this.n; i++) {
      const o = i * 5, w = i * 3; f[w] = f[w]! * k; f[w + 1] = f[w + 1]! * k; f[w + 2] = f[w + 2]! * k;
      let s = this.pop[i]!; if (s < 1) { s = this.pop[i] = Math.min(1, s + dt * 6); s = 0.55 + 0.45 * s + Math.sin(s * Math.PI) * 0.18; }
      const x = p[o]! + (c[o]! - p[o]!) * a + f[w]!, z = p[o + 2]! + (c[o + 2]! - p[o + 2]!) * a + f[w + 2]!;
      ((x - cx) * (x - cx) + (z - cz) * (z - cz) < lim ? this.near : this.far).addPacked(this.looks, i * 4, x, p[o + 1]! + (c[o + 1]! - p[o + 1]!) * a + f[w + 1]!, z, p[o + 3]! + (c[o + 3]! - p[o + 3]!) * a, p[o + 4]! + (c[o + 4]! - p[o + 4]!) * a, s);
    }
    this.near.end(); this.far.end();
  }
  clear(): void { this.slot.clear(); this.ids.length = this.refs.length = this.n = 0; }
  dispose(): void { this.near.dispose(); this.far.dispose(); }
}
