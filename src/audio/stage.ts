/**
 * The clock of the staged ending, shared by subtitles and sound. It follows the same rules as the cursor in
 * src/crowd/finale.ts (hand-over scene, then farewell; a scene the sim has already left plays faster), so lines and
 * noises meet the picture without the modules knowing each other. Change the times there and here together.
 */
import type { FinalePhase } from '@/shared/types';

export const HAND_END = 22, LIFT = 24, GONE = 62;
export type Scene = 'off' | 'hand' | 'farewell' | 'over';
/** [from, to, i18n key], in seconds of the scene. The first six farewell lines are spoken, the rest is narration. */
export const LINES: Record<'hand' | 'farewell', readonly (readonly [number, number, string])[]> = {
  hand: [[3.4, 7, 'finale.handOver.0'], [8.9, 13.3, 'finale.handOver.1'], [13.6, 18.2, 'finale.handOver.2'], [18.4, 23, 'finale.handOver.3'], [23.4, 28.4, 'finale.handOver.4']],
  farewell: [[0.6, 5.4, 'finale.ending.0'], [5.6, 9.4, 'finale.ending.1'], [9.6, 14, 'finale.ending.2'], [14.2, 18.4, 'finale.ending.3'], [18.6, 22.6, 'finale.ending.4'], [22.8, 27.8, 'finale.ending.5'], [36, 42, 'ui.scr.fin.sit'], [50, 56, 'ui.scr.fin.drawn']],
};
export type Cue = 'take' | 'slam' | 'cap' | 'capOn' | 'suitcase' | 'lift' | 'arrive' | 'chair' | 'ticket';
const CUES: Record<'hand' | 'farewell', readonly (readonly [number, Cue])[]> = {
  hand: [[1.2, 'take'], [7.18, 'slam'], [15, 'cap']],
  farewell: [[0.9, 'capOn'], [1.1, 'suitcase'], [LIFT, 'lift'], [LIFT + 3.5, 'arrive'], [36, 'chair'], [50, 'ticket']],
};
export class StageClock {
  scene: Scene = 'off';
  t = 0;
  private fresh = true;
  /** After loading, an ending already under way is not staged again. */
  reset(): void { this.scene = 'off'; this.t = 0; this.fresh = true; }
  /** The player has seen enough. */
  finish(): void { if (this.scene !== 'off') { this.scene = 'over'; this.t = 0; } }
  step(dt: number, phase: FinalePhase, cue?: (c: Cue) => void): Scene {
    const first = this.fresh; this.fresh = false;
    if (phase !== 'handOver' && phase !== 'ending' && phase !== 'done') { this.scene = 'off'; this.t = 0; return this.scene; }
    if (this.scene === 'off') { this.scene = first && phase !== 'handOver' ? 'over' : 'hand'; this.t = first ? HAND_END + 9 : 0; return this.scene; }
    if (this.scene === 'over') return this.scene;
    const rush = this.scene === 'hand' ? phase !== 'handOver' : phase === 'done' && this.t < LIFT;
    const t0 = this.t; this.t += dt * (rush ? 2.4 : 1);
    if (cue) for (const [at, c] of CUES[this.scene]) if (t0 < at && this.t >= at) cue(c);
    if (this.scene === 'hand' && phase !== 'handOver' && this.t >= HAND_END) { this.scene = 'farewell'; this.t = 0; }
    else if (this.scene === 'farewell' && this.t >= GONE) { this.scene = 'over'; this.t = 0; }
    return this.scene;
  }
  /** The line to show now, or null. */
  line(): string | null { if (this.scene !== 'hand' && this.scene !== 'farewell') return null; for (const [a, b, k] of LINES[this.scene]) if (this.t >= a && this.t < b) return k; return null; }
}
