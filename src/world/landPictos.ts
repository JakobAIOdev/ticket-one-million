/** Pictograms for signs, drawn in a box of about -90..90 with the current fill and stroke; `bg` cuts holes. */
type P = (g: CanvasRenderingContext2D, bg: string) => void;
const poly = (g: CanvasRenderingContext2D, ...p: number[]) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fill(); };
const dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const ring = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
const rr = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const hole = (g: CanvasRenderingContext2D, bg: string, f: () => void) => { const a = g.fillStyle, b = g.strokeStyle; g.fillStyle = g.strokeStyle = bg; f(); g.fillStyle = a; g.strokeStyle = b; };
const line = (g: CanvasRenderingContext2D, ...p: number[]) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); };
const person = (g: CanvasRenderingContext2D, x: number, y: number, s: number) => { dot(g, x, y - 34 * s, 17 * s); rr(g, x - 18 * s, y - 14 * s, 36 * s, 62 * s, 16 * s); };

export const PICTOS = {
  queue: (g) => { for (let i = 0; i < 4; i++) person(g, -66 + i * 40, 26 - i * 14, 1.05 - i * 0.18); },
  hourglass: (g, bg) => { rr(g, -52, -84, 104, 20, 8); rr(g, -52, 64, 104, 20, 8); poly(g, -40, -62, 40, -62, 7, 0, 40, 62, -40, 62, -7, 0); hole(g, bg, () => { poly(g, -26, -52, 26, -52, 16, -32, -16, -32); poly(g, -24, 52, 24, 52, 0, 22); }); g.fillRect(-2, 0, 4, 50); poly(g, -22, 54, 22, 54, 0, 34); },
  pin: (g, bg) => { dot(g, 0, -28, 50); poly(g, -44, -4, 44, -4, 0, 82); hole(g, bg, () => dot(g, 0, -28, 20)); },
  stop: (g, bg) => { dot(g, 0, 0, 80); hole(g, bg, () => { dot(g, 0, 0, 62); }); person(g, 0, 0, 1); hole(g, bg, () => { g.lineWidth = 26; line(g, -50, -50, 50, 50); }); g.lineWidth = 14; line(g, -52, -52, 52, 52); },
  clock: (g, bg) => { dot(g, 0, 0, 80); hole(g, bg, () => { g.lineWidth = 11; line(g, 0, -48, 0, 0, 34, 22); for (let i = 0; i < 12; i++) dot(g, Math.sin(i * 0.5236) * 64, Math.cos(i * 0.5236) * 64, 5); }); },
  sheet: (g, bg) => { poly(g, -52, -80, 26, -80, 56, -50, 56, 80, -52, 80); hole(g, bg, () => { dot(g, -20, -26, 10); dot(g, 24, -26, 10); g.beginPath(); g.arc(2, 14, 34, 0.1, 3.04); g.closePath(); g.fill(); }); poly(g, -22, 18, -10, 18, -16, 32); poly(g, 6, 18, 18, 18, 12, 32); },
  stamp: (g) => { dot(g, 0, -48, 32); poly(g, -14, -26, 14, -26, 34, 26, -34, 26); rr(g, -64, 22, 128, 30, 9); rr(g, -72, 64, 144, 13, 6); },
  grass: (g) => { for (let i = 0; i < 7; i++) { const x = -66 + i * 22, h = 50 + ((i * 37) % 40); g.beginPath(); g.moveTo(x - 10, 60); g.quadraticCurveTo(x - 4, 60 - h * 0.6, x + (i - 3) * 6, 60 - h); g.quadraticCurveTo(x + 10, 60 - h * 0.5, x + 12, 60); g.fill(); } rr(g, -80, 58, 160, 14, 7); },
  arrows: (g) => { for (let i = 0; i < 4; i++) { g.save(); g.rotate((i * Math.PI) / 2 + 0.785); poly(g, 0, -20, 28, -52, 11, -52, 11, -88, -11, -88, -11, -52, -28, -52); g.restore(); } dot(g, 0, 0, 13); },
  up: (g) => { poly(g, 0, -86, 58, -20, 22, -20, 22, 20, -22, 20, -22, -20, -58, -20); rr(g, -22, 34, 44, 18, 4); rr(g, -22, 64, 44, 14, 4); },
  drop: (g, bg) => { g.beginPath(); g.moveTo(0, -84); g.bezierCurveTo(30, -30, 58, 0, 52, 34); g.arc(0, 28, 52, 0.1, 3.04); g.bezierCurveTo(-58, 0, -30, -30, 0, -84); g.fill(); hole(g, bg, () => { g.lineWidth = 9; g.beginPath(); g.arc(0, 28, 32, 0.4, 1.6); g.stroke(); }); },
  bike: (g) => { g.lineWidth = 10; ring(g, -46, 28, 32); ring(g, 46, 28, 32); line(g, -46, 28, -16, -24, 32, -24, 0, 28, -46, 28); line(g, 0, 28, -22, -40); line(g, 46, 28, 26, -48, 44, -52); line(g, -36, -42, -10, -42); },
  bench: (g) => { rr(g, -76, -34, 152, 18, 7); rr(g, -76, -8, 152, 18, 7); rr(g, -82, 20, 164, 18, 7); rr(g, -62, 36, 16, 38, 4); rr(g, 46, 36, 16, 38, 4); },
  note: (g) => { dot(g, -38, 46, 24); dot(g, 42, 30, 24); g.fillRect(-26, -62, 13, 110); g.fillRect(54, -78, 13, 110); poly(g, -26, -62, 67, -80, 67, -50, -26, -32); },
  pigeon: (g, bg) => { g.beginPath(); g.ellipse(-8, 16, 58, 38, -0.25, 0, 7); g.fill(); poly(g, -50, 14, -92, 46, -40, 44); dot(g, 42, -34, 24); poly(g, 22, -26, 62, -20, 44, 26, 0, 14); poly(g, 62, -42, 86, -32, 62, -26); g.lineWidth = 7; line(g, -8, 50, -8, 78, 6, 78); line(g, 14, 50, 14, 78, 28, 78); hole(g, bg, () => dot(g, 46, -38, 6)); rr(g, 14, -74, 52, 12, 5); rr(g, 24, -90, 34, 20, 5); },
  camera: (g, bg) => { rr(g, -78, -44, 156, 104, 18); rr(g, -34, -64, 68, 30, 9); hole(g, bg, () => dot(g, 0, 8, 38)); dot(g, 0, 8, 26); hole(g, bg, () => dot(g, 56, -24, 8)); },
} satisfies Record<string, P>;
