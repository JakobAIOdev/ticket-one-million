/**
 * Guest side of the lockstep: received ticks plus the clock that decides how fast to play them.
 *
 * Every batch tells how late its first tick arrived compared with an ideal 20 Hz clock. The largest lateness of
 * the last few seconds is the delay at which no batch would have come too late, so that is where we aim. It
 * grows at once when the line gets worse and shrinks again once the bad moment leaves the window.
 */
import { SIM_DT } from '../shared/types';
import type { Command, PlayerId } from '../shared/types';
import type { HostMsg } from './protocol';

export interface TickData { cmds: readonly (readonly [PlayerId, Command])[]; sum: number | null }
const EMPTY: TickData = { cmds: [], sum: null };

const TICK_MS = SIM_DT * 1000;
const WINDOW_MS = 2000; // three of these are remembered
const MARGIN = 0.5; // ticks
const FAR_BEHIND = 20; // ticks
const CATCH_UP = 40; // extra ticks per call when far behind
/** Two minutes. More backlog than that is cheaper to replace by a snapshot. */
const MAX_LOG = 2400;

export class Playback {
  /** Last executed tick. */
  current = 0;
  /** Position between `current` and the next tick, 0..1. */
  phase = 0;
  /** While a snapshot of tick n is on its way, later ticks stay in the log even after execution. */
  keepAfter: number | null = null;
  private log: TickData[] = [];
  private base = 1; // tick number of log[0]
  private late = [-Infinity, -Infinity, -Infinity];
  private windowAt = 0;

  get received(): number { return this.base + this.log.length - 1; }

  /** Starts over after tick n. */
  restart(n: number): void {
    this.log = [];
    this.base = n + 1;
    this.current = n;
    this.phase = 0;
    this.keepAfter = null;
    this.late = [-Infinity, -Infinity, -Infinity];
  }

  /** false: there is a gap or far too much backlog, only a snapshot helps. */
  push(m: Extract<HostMsg, { t: 'k' }>, nowMs: number): boolean {
    if (m.n > this.received + 1 || this.log.length > MAX_LOG) return false;
    const list: { cmds: [PlayerId, Command][]; sum: number | null }[] = [];
    const own = (i: number): { cmds: [PlayerId, Command][]; sum: number | null } => (list[i] ??= { cmds: [], sum: null });
    for (const [i, id, cmd] of m.q) own(i).cmds.push([id, cmd]);
    for (const [tick, sum] of m.h) own(tick - m.n).sum = sum;
    // Starts behind what we already have.
    for (let i = this.received + 1 - m.n; i < m.c; i++) this.log.push(list[i] ?? EMPTY);

    if (nowMs - this.windowAt > WINDOW_MS) {
      this.windowAt = nowMs;
      this.late = [-Infinity, this.late[0] ?? -Infinity, this.late[1] ?? -Infinity];
    }
    this.late[0] = Math.max(this.late[0] ?? -Infinity, nowMs / TICK_MS - m.n);
    return true;
  }

  /** Takes the next tick; the caller executes it. */
  next(): TickData | null {
    const d = this.log[this.current + 1 - this.base];
    if (!d) return null;
    this.current++;
    const done = Math.min(this.current, this.keepAfter ?? Infinity) + 1 - this.base;
    if (done > 256) { this.log.splice(0, done); this.base += done; }
    return d;
  }

  /** Continues after a snapshot of tick n; the ticks after n are still in the log. */
  rewind(n: number): void { this.current = n; this.keepAfter = null; }

  /** Lets time pass. Runs `exec` for every tick that is due and returns the alpha. */
  play(elapsedMs: number, nowMs: number, exec: (d: TickData) => void, outOfTime: () => boolean): number {
    const step = elapsedMs / TICK_MS;
    const target = nowMs / TICK_MS - Math.max(...this.late) - MARGIN;
    let advance = step;
    if (Number.isFinite(target)) {
      const error = target - (this.current + this.phase + step);
      // Gentle: at most 15 % slower or 25 % faster, closing the gap within about a second.
      if (error > FAR_BEHIND) advance = step + Math.min(error, CATCH_UP);
      else advance = step + Math.max(-0.15 * step, Math.min(0.25 * step, (error * step) / 20));
    }
    this.phase += advance;
    while (this.phase >= 1) {
      const d = outOfTime() ? null : this.next();
      if (!d) { this.phase = 1; break; } // starved: hold the last picture
      this.phase -= 1;
      exec(d);
    }
    return this.phase;
  }
}
