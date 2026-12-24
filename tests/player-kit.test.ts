import { describe, expect, test } from 'vitest';
import { angleDelta, NAME_MAX, PoseBuffer, rayCapsule, sanitizeName } from '@/net/avatars-core';
import { Spring, SpringBank } from '@/player/kit/spring';
import { CH, FP_CLIPS, sample } from '@/player/kit/clips';
import { TP_CLIPS } from '@/net/avatars-clips';

describe('spring', () => {
  test('settles on the target, overshoots when underdamped, survives huge steps', () => {
    const s = new Spring(0, 5, 0.4); let peak = 0;
    for (let i = 0; i < 240; i++) peak = Math.max(peak, s.step(1, 1 / 120));
    expect(peak).toBeGreaterThan(1.05); expect(s.x).toBeCloseTo(1, 3);
    const b = new Spring(0, 9, 0.1);
    for (let i = 0; i < 50; i++) expect(Math.abs(b.step(1, 0.5))).toBeLessThan(3);
  });
  test('bank behaves like single springs', () => {
    const b = new SpringBank(2, 4, 0.6), s = new Spring(0, 4, 0.6);
    for (let i = 0; i < 30; i++) { b.step([1, -2], 1 / 60); s.step(1, 1 / 60); }
    expect(b.x[0]).toBeCloseTo(s.x, 4); expect(b.x[1]).toBeCloseTo(-2 * s.x, 4);
  });
});

describe('pose buffer', () => {
  const out = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  test('constant speed stays constant between 15 Hz samples', () => {
    const b = new PoseBuffer(0.12); let prev = NaN;
    for (let f = 0; f < 120; f++) {
      const t = f / 60; if (f % 4 === 0) b.push(t, t * 4, 0, 0, 0, 0);
      b.sample(t, out);
      if (t > 0.3) expect(out.x - prev).toBeCloseTo(4 / 60, 5);
      prev = out.x;
    }
  });
  test('starting to move after a pause does not jump', () => {
    const b = new PoseBuffer(0.12); b.push(0, 0, 0, 0, 0, 0);
    b.push(10, 0.4, 0, 0, 0, 0); b.sample(10, out);
    expect(out.x).toBeLessThan(0.01);
  });
  test('teleports snap and yaw takes the short way', () => {
    const b = new PoseBuffer(0.1); b.push(0, 0, 0, 0, 3.1, 0);
    expect(b.push(0.066, 0, 0, 0, -3.1, 0)).toBe(false);
    b.sample(0.133, out); expect(Math.abs(angleDelta(Math.PI, out.yaw))).toBeLessThan(0.06);
    expect(b.push(0.133, 40, 0, 0, 0, 0)).toBe(true); b.sample(0.14, out); expect(out.x).toBe(40);
  });
  test('ignores broken numbers', () => {
    const b = new PoseBuffer(); b.push(0, 1, 2, 3, 0, 0); b.push(0.1, NaN, 0, Infinity, 0, 0);
    b.sample(5, out); expect(out.x).toBe(1);
  });
});

test('names are plain, short and never empty', () => {
  expect(sanitizeName('  Ada \n\t Lovelace ')).toBe('Ada Lovelace');
  expect(sanitizeName('a\u202Eb\u200Bc\u0007')).toBe('abc');
  expect(sanitizeName('<b>Bo</b>')).toBe('<b>Bo</b>'); // drawn as text on a canvas, never parsed
  for (const bad of ['', '\u200B\u200B', undefined, 7, {}]) expect(sanitizeName(bad)).toBe('Colleague');
  expect(Array.from(sanitizeName('x'.repeat(5000)))).toHaveLength(NAME_MAX);
  expect(sanitizeName('e' + '\u0301'.repeat(50)).length).toBeLessThan(5);
});

test('ray against capsule', () => {
  const hit = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => rayCapsule(ox, oy, oz, dx, dy, dz, 0, 0, -5, 0.4, 1.7);
  expect(hit(0, 1, 0, 0, 0, -1)).toBeCloseTo(4.6); expect(hit(0, 1, 0, 0, 0, 1)).toBeNull();
  expect(hit(1, 1, 0, 0, 0, -1)).toBeNull(); expect(hit(0, 5, -5, 0, -1, 0)).toBeCloseTo(3.3);
  expect(hit(0, 1, -5, 1, 0, 0)).toBe(0); expect(hit(0, 1.9, 0, 0, 0, -1)).toBeNull();
});

test('clips are well formed: rising times, relative ones end at rest, readable length', () => {
  const v = new Float32Array(CH);
  for (const set of [FP_CLIPS, TP_CLIPS]) for (const [name, c] of Object.entries(set)) {
    for (const tr of [c.r, c.l]) if (tr) {
      for (let i = 1; i < tr.n; i++) expect(tr.t[i]!, name).toBeGreaterThan(tr.t[i - 1]!);
      expect(tr.t[tr.n - 1]!, name).toBeCloseTo(c.dur, 5);
      if (!c.abs) { sample(tr, c.dur + 1e-4, v, 0); for (const x of v) expect(x, name).toBe(0); }
    }
    expect(c.dur, name).toBeGreaterThanOrEqual(0.25); expect(c.dur, name).toBeLessThanOrEqual(c.abs ? 2 : 0.6 + 1e-6);
  }
});
