/** Queue behind the slips on the right. At most three are out; time stands still while a menu covers them. */
import { signal } from '@preact/signals';
import { screen } from '../store';

export type ToastKind = 'achievement' | 'upgrade' | 'machines' | 'permit' | 'save';
export interface Toast { id: number; kind: ToastKind; icon: string; title: string; text?: string; key?: string; left: number; /** For merging. */ n: number }
export const MAX = 3, LIFE = 4.6, LEAVE = 0.25;
export const toasts = signal<Toast[]>([]);
let queue: Toast[] = [], next = 1;

export function pushToast(x: Pick<Toast, 'kind' | 'icon' | 'title' | 'text' | 'key'>, merge?: (n: number) => string): void {
  if (merge) { // a burst of the same kind becomes one slip
    const up = (o: Toast): Toast => ({ ...o, n: o.n + 1, title: merge(o.n + 1), text: undefined, left: LIFE });
    const q = queue.findIndex((o) => o.kind === x.kind); if (q >= 0) { queue[q] = up(queue[q]!); return; }
    if (toasts.value.some((o) => o.kind === x.kind && o.left > LEAVE)) { toasts.value = toasts.value.map((o) => (o.kind === x.kind && o.left > LEAVE ? up(o) : o)); return; }
  }
  queue.push({ ...x, id: next++, left: LIFE, n: 1 }); if (queue.length > 12) queue.shift();
}
export function clearToasts(): void { queue = []; toasts.value = []; }
/** Per frame. Writes the signal only when a slip comes, starts to leave or is gone. */
export function tickToasts(dt: number): void {
  if (screen.value !== 'none') return;
  let changed = false;
  for (const o of toasts.value) { const before = o.left; o.left -= dt; if ((before > LEAVE && o.left <= LEAVE) || o.left <= 0) changed = true; }
  if (changed) toasts.value = toasts.value.filter((o) => o.left > 0);
  if (queue.length && toasts.value.length < MAX) toasts.value = [...toasts.value, queue.shift()!];
}
