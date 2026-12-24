/** One WebSocket connection to the relay: hello, framing, timeout, dead-connection watchdog. No game logic. */
import type { RelayControl, RelayHello } from './wire';
import { DEFAULT_PORT, isConn, parseControl } from './wire';

/** The part of WebSocket we use; tests wrap it to add latency. */
export interface SocketLike {
  readonly readyState: number;
  readonly bufferedAmount: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: never) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: never) => void) | null;
  onerror: ((ev: never) => void) | null;
}
export type SocketFactory = (url: string) => SocketLike;

export interface LinkHandlers {
  control(c: RelayControl): void;
  /** conn is null on the guest side, where everything comes from the host. */
  message(conn: number | null, payload: string): void;
  /** Called once, never after close(). */
  down(): void;
  /** Runs after every frame, also in throttled background tabs. */
  wake(): void;
  echo(n: number): void;
}

/** "localhost:8790" and "192.168.1.5" are what people type. */
export function relayUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = `ws://${s}`;
  s = s.replace(/^http/i, 'ws');
  try {
    const u = new URL(s);
    if (u.protocol !== 'ws:' && u.protocol !== 'wss:') return null;
    if (/[\s%]/.test(u.hostname)) return null; // Chrome accepts "ws://some words"
    if (u.protocol === 'ws:' && !u.port && !/^ws:\/\/[^/]*:\d+(\/|$)/i.test(s)) u.port = String(DEFAULT_PORT);
    u.hash = '';
    return u.href;
  } catch { return null; }
}

const DEAD_AFTER = 10_000;
const MAX_BUFFERED = 8 * 1024 * 1024;

export class Link {
  private socket: SocketLike | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private closed = false;
  /** The relay has answered the hello. Nothing else may be sent before that. */
  private ready = false;
  private lastRx: number;
  private lastCheck: number;

  constructor(
    factory: SocketFactory, url: string, hello: RelayHello,
    private readonly on: LinkHandlers, private readonly now: () => number, timeoutMs: number,
  ) {
    this.lastRx = this.lastCheck = now();
    this.timer = setTimeout(() => this.fail(), timeoutMs);
    let s: SocketLike;
    try { s = factory(url); } catch { queueMicrotask(() => this.fail()); return; }
    this.socket = s;
    s.onopen = () => this.write(JSON.stringify(hello));
    s.onclose = () => this.fail();
    s.onerror = () => this.fail();
    s.onmessage = (ev) => { if (!this.closed && typeof ev.data === 'string') this.receive(ev.data); };
  }

  private receive(text: string): void {
    clearTimeout(this.timer);
    this.lastRx = this.now();
    switch (text.charAt(0)) {
      case 'm':
        // Frames to the host carry "<conn>:"; payloads themselves always start with "{".
        if (text.charAt(1) === '{') this.on.message(null, text.slice(1));
        else {
          const colon = text.indexOf(':');
          const conn = Number(text.slice(1, colon));
          if (colon > 1 && colon < 14 && isConn(conn)) this.on.message(conn, text.slice(colon + 1));
        }
        break;
      case 'c': {
        const c = parseControl(text.slice(1));
        this.ready = true;
        if (c) this.on.control(c);
        break;
      }
      case 'p': this.on.echo(Number(text.slice(1))); break;
    }
    if (!this.closed) this.on.wake();
  }

  /** Periodic check. After a sleep of our own (laptop lid, throttled tab) silence proves nothing yet. */
  check(): void {
    const t = this.now();
    if (t - this.lastCheck > 3000) this.lastRx = Math.max(this.lastRx, t - DEAD_AFTER / 2);
    this.lastCheck = t;
    if ((this.ready && t - this.lastRx > DEAD_AFTER) || (this.socket?.bufferedAmount ?? 0) > MAX_BUFFERED) this.fail();
  }

  send(frame: string): void { if (this.ready) this.write(frame); }

  private write(frame: string): void {
    if (this.closed || this.socket?.readyState !== 1) return;
    try { this.socket.send(frame); } catch { /* close event follows */ }
  }

  private fail(): void {
    if (this.closed) return;
    this.close();
    this.on.down();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    const s = this.socket;
    if (!s) return;
    s.onopen = s.onmessage = s.onclose = null;
    s.onerror = () => { /* late errors of an abandoned socket */ };
    try { s.close(1000); } catch { /* already closed */ }
  }
}
