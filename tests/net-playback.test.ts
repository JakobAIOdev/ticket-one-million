import { describe, expect, it } from 'vitest';
import { Playback } from '../src/net/playback';
import { rng } from './net-helpers';

/** Virtual time: a host sends two ticks every 100 ms, the line delays them, the guest draws at 60 fps. */
function simulate(seconds: number, delay: (sentAt: number) => number, frame = 1000 / 60) {
  const p = new Playback();
  p.restart(0);
  const inbox: { at: number; n: number }[] = [];
  let last = 0;
  for (let n = 1; n * 50 < seconds * 1000; n += 2) {
    last = Math.max(last, (n + 1) * 50 + delay((n + 1) * 50));
    inbox.push({ at: last, n });
  }
  const ticks: number[] = [];
  const positions: number[] = [];
  for (let t = 0; t < seconds * 1000; t += frame) {
    while (inbox[0] && inbox[0].at <= t) p.push({ t: 'k', n: (inbox.shift() as { n: number }).n, c: 2, q: [], h: [] }, t);
    const alpha = p.play(frame, t, () => { ticks.push(t); }, () => false);
    positions.push(p.current + alpha);
  }
  const gaps = (from: number, to: number): number[] => ticks.flatMap((t, i) => (i && t >= from * 1000 && t < to * 1000 ? [t - (ticks[i - 1] ?? 0)] : []));
  return { p, ticks, positions, gaps, lagAtEnd: seconds * 20 - (positions.at(-1) ?? 0) };
}

describe('jitter buffer', () => {
  it('plays evenly over a jittery line, without piling up delay', () => {
    const r = rng(4);
    const { gaps, positions, lagAtEnd } = simulate(30, () => 40 + r() * 80);
    const steady = gaps(8, 30);
    expect(steady.length).toBeGreaterThan(420);
    expect(Math.max(...steady)).toBeLessThan(85);
    expect(Math.min(...steady)).toBeGreaterThan(30);
    expect(lagAtEnd).toBeLessThan(6); // 300 ms: 50 batch + up to 120 line + buffer
    for (let i = 1; i < positions.length; i++) expect(positions[i] ?? 0).toBeGreaterThanOrEqual((positions[i - 1] ?? 0) - 1e-9);
  });
  it('buffers little on a good line and recovers after a stall', () => {
    expect(simulate(10, () => 5).lagAtEnd).toBeLessThan(3);
    const { gaps, lagAtEnd } = simulate(30, (t) => (t > 5000 && t < 7000 ? 7000 - t : 10));
    expect(Math.max(...gaps(16, 30))).toBeLessThan(85);
    expect(lagAtEnd).toBeLessThan(3);
  });
  it('catches up quickly but capped when far behind, and asks for help after a gap', () => {
    const p = new Playback();
    p.restart(0);
    for (let n = 1; n <= 600; n++) expect(p.push({ t: 'k', n, c: 1, q: [], h: [] }, n * 50)).toBe(true);
    let run = 0;
    p.play(16, 30_000, () => { run++; }, () => false);
    expect(run).toBeGreaterThan(20);
    expect(run).toBeLessThanOrEqual(42);
    for (let i = 0; i < 60; i++) p.play(16, 30_000, () => {}, () => false);
    expect(p.current).toBeGreaterThan(570);
    expect(p.push({ t: 'k', n: 650, c: 1, q: [], h: [] }, 30_000)).toBe(false);
    expect(p.push({ t: 'k', n: 599, c: 4, q: [[3, 'local', { type: 'shove' }]], h: [] }, 30_000)).toBe(true);
    expect(p.received).toBe(602);
  });
});
