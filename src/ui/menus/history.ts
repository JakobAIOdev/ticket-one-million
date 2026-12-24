/** Keeps a few minutes of people per second for the journal's curve. Runs on the shared beat, also while the journal is closed. */
import { effect } from '@preact/signals';
import { beat, ui } from '../store';

const EVERY = 2, KEEP = 150;
export const samples: { t: number; v: number }[] = [];
export function record(time: number, value: number): void {
  const last = samples[samples.length - 1];
  if (last && time < last.t) samples.length = 0; // another save was loaded
  else if (last && time - last.t < EVERY) return;
  samples.push({ t: time, v: value }); if (samples.length > KEEP) samples.shift();
}
effect(() => { if (beat.value > 0) { const s = ui.sim.state; record(s.time, s.rates.peoplePerSec); } });
