/** Canvas lettering for signs and ground paint. */
export const FONT = '"Avenir Next", "Futura", "Century Gothic", "Trebuchet MS", "Segoe UI", sans-serif';

/** One centred line, as large as fits. */
export function fitText(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, size: number, weight = 800): void {
  g.font = `${weight} ${size}px ${FONT}`; const w = g.measureText(s).width; if (w > maxW) g.font = `${weight} ${Math.floor((size * maxW) / w)}px ${FONT}`;
  g.fillText(s, x, y);
}
/** Text on an arc of `span` radians around the origin. side -1: over the top, 1: along the bottom, both upright. */
export function arcText(g: CanvasRenderingContext2D, s: string, r: number, size: number, side: -1 | 1, span: number): void {
  g.font = `800 ${size}px ${FONT}`; const w = [...s].map((c) => g.measureText(c).width), k = span / w.reduce((a, b) => a + b, 0); let a = -span / 2;
  [...s].forEach((c, i) => { const da = w[i]! * k; a += da / 2; g.save(); g.rotate(a * -side); g.translate(0, side * r); g.fillText(c, 0, 0); g.restore(); a += da / 2; });
}
/** Wraps to lines that fit maxW and shrinks until they fit maxH. Returns the font size used. */
export function wrapText(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, maxH: number, size: number, weight = 800, lead = 1.12): number {
  for (let fs = size; ; fs -= 4) {
    g.font = `${weight} ${fs}px ${FONT}`; const lines: string[] = [];
    for (const para of s.split('\n')) { let cur = ''; for (const w of para.split(' ')) { const n = cur ? `${cur} ${w}` : w; if (cur && g.measureText(n).width > maxW) { lines.push(cur); cur = w; } else cur = n; } lines.push(cur); }
    if (fs > 16 && (lines.length * fs * lead > maxH || lines.some((l) => g.measureText(l).width > maxW))) continue;
    lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * fs * lead)); return fs;
  }
}
