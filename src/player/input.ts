/** Raw keyboard, mouse and pointer lock state. Edges (`pressed`) live for exactly one frame. */
const KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight',
  'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'KeyG', 'KeyU', 'KeyL', 'KeyV', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
]);
/** Browsers sometimes report one absurd mouse jump after a lock change. */
const SPIKE = 280;

export class Input {
  readonly held = new Set<string>();
  readonly pressed = new Set<string>();
  readonly released = new Set<string>();
  dx = 0; dy = 0; wheel = 0;
  locked = false;
  enabled = true;
  private off: (() => void)[] = [];
  private skipMoves = 0;

  constructor(private canvas: HTMLCanvasElement, private onLock: (locked: boolean) => void) {
    const on = <T extends EventTarget>(el: T, type: string, fn: (e: never) => void, opt?: AddEventListenerOptions): void => {
      el.addEventListener(type, fn as EventListener, opt); this.off.push(() => el.removeEventListener(type, fn as EventListener, opt));
    };
    on(window, 'keydown', (e: KeyboardEvent) => {
      if (!this.active || !KEYS.has(e.code) || e.metaKey) return;
      if (isTyping(e.target)) return;
      e.preventDefault();
      if (!e.repeat) this.down(e.code);
    });
    on(window, 'keyup', (e: KeyboardEvent) => this.up(e.code));
    on(canvas, 'mousedown', (e: MouseEvent) => {
      if (!this.enabled) return;
      e.preventDefault();
      if (!this.locked) { if (e.button === 0) this.lock(); return; } // the click that captures the mouse does nothing else
      this.down(`Mouse${e.button}`);
    });
    on(window, 'mouseup', (e: MouseEvent) => this.up(`Mouse${e.button}`));
    on(canvas, 'contextmenu', (e: Event) => e.preventDefault());
    on(canvas, 'auxclick', (e: Event) => e.preventDefault());
    on(window, 'mousemove', (e: MouseEvent) => {
      if (!this.active) return;
      if (this.skipMoves > 0) { this.skipMoves--; return; }
      if (Math.abs(e.movementX) > SPIKE || Math.abs(e.movementY) > SPIKE) return;
      this.dx += e.movementX; this.dy += e.movementY;
    });
    on(canvas, 'wheel', (e: WheelEvent) => { if (this.active) { e.preventDefault(); this.wheel += Math.sign(e.deltaY); } }, { passive: false });
    on(document, 'pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas; this.skipMoves = 1; this.clear(); this.onLock(this.locked);
    });
    on(window, 'blur', () => this.clear());
  }
  get active(): boolean { return this.enabled && this.locked; }

  lock(): void {
    if (this.locked || typeof this.canvas.requestPointerLock !== 'function') return;
    try {
      // Refused right after Esc or without a click; the next click on the canvas asks again.
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch { /* same */ }
  }
  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on; this.clear();
    if (on) this.lock(); else if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }
  private down(c: string): void { if (!this.held.has(c)) { this.held.add(c); this.pressed.add(c); } }
  private up(c: string): void { if (this.held.delete(c)) this.released.add(c); }
  axis(neg: string, pos: string, neg2: string, pos2: string): number {
    return (this.held.has(pos) || this.held.has(pos2) ? 1 : 0) - (this.held.has(neg) || this.held.has(neg2) ? 1 : 0);
  }
  clear(): void { this.held.clear(); this.pressed.clear(); this.released.clear(); this.dx = this.dy = this.wheel = 0; }
  endFrame(): void { this.pressed.clear(); this.released.clear(); this.dx = this.dy = this.wheel = 0; }
  dispose(): void { this.off.forEach((f) => f()); this.off = []; if (document.pointerLockElement === this.canvas) document.exitPointerLock(); }
}
const isTyping = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
