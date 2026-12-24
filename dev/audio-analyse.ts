/** Numbers and pictures of rendered sound, for judging without ears. */
export interface Report { peak: number; bad: number; dc: number; loud: number; momentary: number; centroid: number; harsh: number; left: number; right: number; first: number; last: number; length: number; onsets: number }
const db = (v: number): number => 10 * Math.log10(Math.max(1e-12, v));
/** ITU-R BS.1770 K-weighting for 48 kHz. */
function weigh(x: Float32Array): Float32Array {
  const run = (d: Float32Array, b: number[], a: number[]): Float32Array => { const o = new Float32Array(d.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < d.length; i++) { const v = d[i]!, y = b[0]! * v + b[1]! * x1 + b[2]! * x2 - a[0]! * y1 - a[1]! * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; o[i] = y; } return o; };
  return run(run(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]), [1, -2, 1], [-1.99004745483398, 0.99007225036621]);
}
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, xr = re[q]! * cr - im[q]! * ci, xi = re[q]! * ci + im[q]! * cr; re[q] = re[p]! - xr; im[q] = im[p]! - xi; re[p]! += xr; im[p]! += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
export interface Spectro { frames: Float32Array[]; n: number; sr: number }
export function spectrogram(b: AudioBuffer, columns: number, n = 4096): Spectro {
  const l = b.getChannelData(0), r = b.getChannelData(1), frames: Float32Array[] = [], hop = Math.max(256, Math.floor(b.length / columns)); const win = Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  for (let s = 0; s < b.length; s += hop) { const re = new Float32Array(n), im = new Float32Array(n); for (let i = 0; i < n; i++) { const k = s + i - n / 2; re[i] = k >= 0 && k < b.length ? (l[k]! + r[k]!) * 0.5 * win[i]! : 0; } fft(re, im); const m = new Float32Array(n / 2); for (let i = 0; i < n / 2; i++) m[i] = (re[i]! ** 2 + im[i]! ** 2) / (n * n * 0.06); frames.push(m); }
  return { frames, n, sr: b.sampleRate };
}
export function analyse(b: AudioBuffer, spec = spectrogram(b, 600)): Report {
  const l = b.getChannelData(0), r = b.getChannelData(1), kl = weigh(l), kr = weigh(r), sr = b.sampleRate; let peak = 0, bad = 0, dc = 0, el = 0, er = 0;
  for (let i = 0; i < b.length; i++) { const x = l[i]!, y = r[i]!; if (!Number.isFinite(x + y)) { bad++; continue; } peak = Math.max(peak, Math.abs(x), Math.abs(y)); dc += x + y; el += x * x; er += y * y; }
  const blocks: number[] = [], w = Math.floor(sr * 0.4); for (let s = 0; s + w <= b.length; s += w >> 2) { let e = 0; for (let i = s; i < s + w; i++) e += kl[i]! ** 2 + kr[i]! ** 2; blocks.push(e / w); }
  const top = Math.max(...blocks), gate = blocks.filter((e) => db(e) - 0.691 > -70 && e > top * 0.01), mean = gate.reduce((a, e) => a + e, 0) / Math.max(1, gate.length);
  let sum = 0, cf = 0, mid = 0; for (const f of spec.frames) for (let i = 1; i < f.length; i++) { const hz = (i * spec.sr) / spec.n; sum += f[i]!; cf += f[i]! * hz; if (hz >= 2000 && hz <= 5000) mid += f[i]!; }
  // Onsets: 10 ms energy that jumps over the recent average.
  let onsets = 0, avg = 0, wait = 0; const h = Math.floor(sr * 0.01); for (let s = 0; s + h < b.length; s += h) { let e = 0; for (let i = s; i < s + h; i++) e += kl[i]! ** 2 + kr[i]! ** 2; e /= h; if (wait-- <= 0 && e > avg * 2.2 && e > top * 0.004) { onsets++; wait = 3; } avg += (e - avg) * 0.25; }
  return { peak, bad, dc: dc / (2 * b.length), loud: db(mean) - 0.691, momentary: db(top) - 0.691, centroid: cf / Math.max(1e-20, sum), harsh: mid / Math.max(1e-20, sum), left: db(el / b.length), right: db(er / b.length), first: Math.max(Math.abs(l[0]!), Math.abs(r[0]!)), last: Math.max(Math.abs(l[b.length - 1]!), Math.abs(r[b.length - 1]!)), length: b.length / sr, onsets };
}
const RAMP = ['#17151f', '#2b2a55', '#2f5488', '#4a9a96', '#d9a63a', '#f5e6b0'].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
/** Waveform on top, spectrogram 40 Hz - 16 kHz (log) below, with lines at 100, 1000, 2000 and 5000 Hz. */
export function picture(b: AudioBuffer, spec: Spectro, title: string, w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d')!, wave = Math.floor(h * 0.26), sh = h - wave, l = b.getChannelData(0), r = b.getChannelData(1); g.fillStyle = '#fbf5e4'; g.fillRect(0, 0, w, h);
  let top = 0.02; for (let i = 0; i < b.length; i += 7) top = Math.max(top, Math.abs(l[i]!), Math.abs(r[i]!));
  for (let x = 0; x < w; x++) { let a = 0, c = 0; for (let i = Math.floor((x / w) * b.length); i < Math.floor(((x + 1) / w) * b.length); i++) { a = Math.max(a, l[i]!); c = Math.min(c, r[i]!); } g.fillStyle = '#2f5488'; g.fillRect(x, wave / 2 - (a / top) * wave * 0.48, 1, Math.max(1, ((a - c) / top) * wave * 0.48)); }
  const img = g.createImageData(w, sh); let max = 1e-12; for (const f of spec.frames) for (let i = 2; i < f.length; i++) max = Math.max(max, f[i]!);
  for (let x = 0; x < w; x++) { const f = spec.frames[Math.min(spec.frames.length - 1, Math.floor((x / w) * spec.frames.length))]!; for (let y = 0; y < sh; y++) { const hz = 40 * 400 ** (1 - y / sh), up = 40 * 400 ** (1 - (y - 1) / sh); let e = 0; for (let i = Math.floor((hz * spec.n) / spec.sr); i <= (up * spec.n) / spec.sr; i++) e = Math.max(e, f[i] ?? 0); const k = Math.min(0.999, Math.max(0, 1 + db(e / max) / 65)) * 5, i = Math.floor(k), p = (y * w + x) * 4; for (let c = 0; c < 3; c++) img.data[p + c] = RAMP[i]![c]! + (RAMP[i + 1]![c]! - RAMP[i]![c]!) * (k - i); img.data[p + 3] = 255; } }
  g.putImageData(img, 0, wave); g.fillStyle = '#ffffff44'; for (const hz of [100, 1000, 2000, 5000]) g.fillRect(0, wave + sh * (1 - Math.log(hz / 40) / Math.log(400)), w, 1); g.fillStyle = '#c8372d'; g.font = 'bold 12px sans-serif'; g.fillText(`${title}  ${(b.length / b.sampleRate).toFixed(1)}s  max ${top.toFixed(2)}`, 4, 12); return cv;
}
