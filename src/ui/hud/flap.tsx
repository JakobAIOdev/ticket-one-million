/** Split-flap display of the people still ahead. Seven cells, all animation written straight to the DOM. */
import { useEffect, useRef } from 'preact/hooks';
import { settings, ui, useEvent, useFrame } from '../store';

const CELLS = 7;
/** Seconds of one flip. */
const FLIP = 0.26;
/** Changes per second at which a digit stops flipping and just whirrs, and at which it settles again. */
const FAST = 6, SLOW = 4;
interface Cell { el: HTMLElement; halves: HTMLElement[]; shown: string; next: string; left: number; fast: boolean; zero: boolean }

const digits = (n: number): string => String(Math.min(9_999_999, Math.max(0, n))).padStart(CELLS, '0');

export function FlapCounter() {
  const root = useRef<HTMLDivElement>(null), cells = useRef<Cell[]>([]);
  const prev = useRef(-1), speed = useRef(0), tickLeft = useRef(0);

  const put = (c: Cell, ch: string) => { c.shown = c.next = ch; c.left = 0; for (const h of c.halves) h.textContent = ch; c.el.classList.remove('flip'); };
  const flip = (c: Cell, ch: string) => {
    const [top, bottom, front, back] = c.halves as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    c.next = ch; c.left = FLIP; top.textContent = back.textContent = ch; front.textContent = bottom.textContent = c.shown; c.el.classList.add('flip');
    const half = (FLIP * 1000) / 2, turn = 'perspective(9rem) rotateX';
    front.parentElement!.animate([{ transform: `${turn}(0deg)` }, { transform: `${turn}(-90deg)` }], { duration: half, easing: 'ease-in', fill: 'both' });
    back.parentElement!.animate([{ transform: `${turn}(90deg)` }, { transform: `${turn}(0deg)` }], { duration: half, delay: half, easing: 'ease-out', fill: 'both' });
  };
  useEffect(() => {
    cells.current = [...root.current!.querySelectorAll<HTMLElement>('.cell')].map((el) => ({ el, halves: [...el.querySelectorAll<HTMLElement>('i')], shown: '', next: '', left: 0, fast: false, zero: false }));
    const s = digits(Math.ceil(ui.sim.state.remaining)); cells.current.forEach((c, i) => put(c, s[i]!));
  }, []);
  // A loaded save is a jump, not a high rate: every digit flips once to its new place.
  useEvent('loaded', () => { prev.current = -1; speed.current = 0; });

  useFrame((dt) => {
    const v = Math.ceil(ui.sim.state.remaining), still = settings.value.reducedMotion;
    if (prev.current < 0) prev.current = v;
    if (dt > 0) speed.current += (Math.abs(v - prev.current) / dt - speed.current) * (1 - Math.exp(-dt / 0.4));
    prev.current = v; tickLeft.current -= dt;
    const beat = tickLeft.current <= 0; if (beat) tickLeft.current = still ? 0.25 : 0.075;
    const s = digits(v); let lead = true;
    for (let i = 0; i < cells.current.length; i++) {
      const c = cells.current[i]!, ch = s[i]!, per = speed.current / 10 ** (CELLS - 1 - i);
      if (ch !== '0' || i === CELLS - 1) lead = false;
      if (lead !== c.zero) { c.zero = lead; c.el.classList.toggle('lead', lead); }
      if (still) { if (beat && c.shown !== ch) put(c, ch); continue; }
      const fast = c.fast ? per > SLOW : per > FAST;
      if (fast !== c.fast) { c.fast = fast; c.el.classList.toggle('fast', fast); if (fast) put(c, ch); }
      if (fast) { if (beat && c.shown !== ch) put(c, ch); continue; }
      // One flip at a time. Whatever changed meanwhile is caught up with by the next flip, straight to the current digit.
      if (c.left > 0) { c.left -= dt; if (c.left <= 0) put(c, c.next); }
      if (c.left <= 0 && c.shown !== ch) flip(c, ch);
    }
  });

  const half = (cls: string) => <b class={cls}><i /></b>;
  return <div ref={root} class="h-flaps" data-clip aria-hidden="true">
    {Array.from({ length: CELLS }, (_, i) => <>
      {(i === 1 || i === 4) && <u>,</u>}
      <span class="cell">{half('top')}{half('bot')}{half('top front')}{half('bot back')}</span>
    </>)}
  </div>;
}
