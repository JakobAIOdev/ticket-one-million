/** Everything printed on the Office: one canvas atlas, one mesh. Banners and flags move in the vertex shader. */
import * as THREE from 'three';
import { onLang, register, t } from '@/shared/i18n';
import { PAL } from '@/shared/render';
import { WORLD_UNIFORMS, canvasTexture } from '../kit';

register('en', {
  'sign.office.motto': 'ALL IN DUE COURSE', 'sign.office.ahead': 'PEOPLE AHEAD OF YOU', 'sign.office.thanks': 'Thank you for your patience. It has been filed.',
  'sign.office.lift': 'LIFT|out of order|since 1974', 'sign.office.counter1': 'COUNTER 1',
  'sign.office.file0': 'A – Az', 'sign.office.file1': 'MISC.', 'sign.office.file2': '27A', 'sign.office.file3': '27C', 'sign.office.file4': 'LOST', 'sign.office.file5': 'FOUND', 'sign.office.file6': 'LUNCH', 'sign.office.file7': 'URGENT (1931)',
});

type Rect = readonly [x: number, y: number, w: number, h: number];
const W = 2048, H = 1024;
export const R = {
  banner: [0, 0, 256, 1024], flag: [256, 0, 512, 288], crest: [768, 0, 288, 288], lift: [1056, 0, 288, 288], counter: [1344, 0, 704, 128],
  motto: [256, 300, 1792, 128], ahead: [256, 440, 1792, 128], thanks: [256, 580, 1792, 96], file: [256, 700, 440, 110],
} as const satisfies Record<string, Rect>;
export const fileRect = (i: number): Rect => [R.file[0] + (i % 4) * 448, R.file[1] + (i >> 2) * 120, R.file[2], R.file[3]];

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const BLUE = hex(PAL.officeBlue), DARK = hex(PAL.officeBlueDark), CREAM = hex(PAL.paper), GOLD = hex(PAL.gold), INK = hex(PAL.ink), TERRA = hex(PAL.terracotta);
const FONT = '"Avenir Next Condensed","Arial Narrow","Roboto Condensed","Helvetica Neue",Arial,sans-serif';

/** The crest: a rubber stamp held in a paperclip. Drawn around (0, 0) with radius 100. */
function crest(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = GOLD; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.stroke();
  g.lineWidth = 9; g.beginPath(); g.moveTo(-50, 28); g.lineTo(-50, -34); g.arc(0, -34, 50, Math.PI, 0); g.lineTo(50, 40); g.arc(12, 40, 38, 0, Math.PI); g.lineTo(-26, -26); g.arc(0, -26, 26, Math.PI, 0); g.stroke();
  g.fillStyle = CREAM; g.beginPath(); g.arc(0, -22, 19, 0, 7); g.fill(); g.beginPath(); g.moveTo(-9, -14); g.lineTo(9, -14); g.lineTo(15, 22); g.lineTo(-15, 22); g.fill();
  g.beginPath(); g.roundRect(-34, 20, 68, 17, 6); g.fill(); g.fillStyle = TERRA; g.fillRect(-34, 42, 68, 8); g.restore();
}
function draw(g: CanvasRenderingContext2D): void {
  g.fillStyle = CREAM; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
  const fill = (r: Rect, c: string) => { g.fillStyle = c; g.fillRect(r[0], r[1], r[2], r[3]); };
  const text = (s: string, r: Rect, size: number, c: string, spacing = 0, dy = 0) => {
    g.fillStyle = c; g.font = `800 ${size}px ${FONT}`; g.letterSpacing = `${spacing}px`; const w = g.measureText(s).width, k = Math.min(1, (r[2] - 24) / w);
    g.save(); g.translate(r[0] + r[2] / 2 + (spacing * k) / 2, r[1] + r[3] / 2 + size * 0.05 + dy); g.scale(k, 1); g.fillText(s, 0, 0); g.restore(); g.letterSpacing = '0px';
  };
  fill(R.banner, BLUE); g.fillStyle = DARK; for (let i = 0; i < 40; i++) g.fillRect(0, i * 26, 256, 3); // woven bands
  g.fillStyle = GOLD; g.fillRect(16, 0, 9, 1024); g.fillRect(231, 0, 9, 1024); crest(g, 128, 210, 1.02);
  g.fillStyle = CREAM; for (let i = 0; i < 5; i++) { g.globalAlpha = 0.9; g.fillRect(64, 372 + i * 38, i === 4 ? 76 : 128, 13); } g.globalAlpha = 1;
  g.fillStyle = TERRA; g.fillRect(0, 880, 256, 60); g.fillStyle = GOLD; g.fillRect(0, 868, 256, 12); g.fillRect(0, 940, 256, 84); g.fillStyle = BLUE; for (let i = 0; i < 9; i++) g.fillRect(i * 32 - 4, 950, 7, 80);
  fill(R.flag, BLUE); g.fillStyle = GOLD; g.fillRect(256, 0, 512, 16); g.fillRect(256, 272, 512, 16); crest(g, 500, 144, 1.12);
  fill(R.crest, BLUE); crest(g, 912, 144, 1.3);
  fill(R.lift, CREAM); g.strokeStyle = INK; g.lineWidth = 6; g.strokeRect(1068, 12, 264, 264); t('sign.office.lift').split('|').forEach((s, i) => text(s, R.lift, i ? 44 : 80, i ? INK : hex(PAL.stampRed), 0, [-66, 18, 74][i]));
  fill(R.counter, DARK); text(t('sign.office.counter1'), R.counter, 104, hex(PAL.gold), 10);
  fill(R.motto, hex(0xead9b6)); text(t('sign.office.motto'), R.motto, 122, DARK, 34);
  for (const r of [R.ahead, R.thanks]) fill([r[0] - 6, r[1] - 6, r[2] + 6, r[3] + 12], BLUE);
  text(t('sign.office.ahead'), R.ahead, 122, CREAM, 26);
  text(t('sign.office.thanks'), R.thanks, 66, GOLD, 8);
  for (let i = 0; i < 8; i++) { const r = fileRect(i); fill(r, CREAM); g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(r[0] + 8, r[1] + 8, r[2] - 16, r[3] - 16); text(t(`sign.office.file${i}`), r, 78, INK); }
}

export class Signs {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private sway: number[] = []; private idx: number[] = [];
  /** Quad of 1 x 1 (scaled by m) showing `r`. ax/ay: anchor (0.5 = centred). sway: how far the free end moves; 'x' free at the right, 'y' free at the bottom. */
  add(m: THREE.Matrix4, r: Rect, o: { ax?: number; ay?: number; sway?: number; free?: 'x' | 'y'; seg?: number; phase?: number } = {}): void {
    const { ax = 0.5, ay = 0.5, sway = 0, free = 'y', seg = 1, phase = 0 } = o, v = new THREE.Vector3(), n = new THREE.Vector3(0, 0, 1).transformDirection(m), b = this.pos.length / 3;
    const nx = free === 'x' ? seg : 1, ny = free === 'y' ? seg : 1;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = i / nx, y = j / ny; v.set(x - ax, y - ay, 0).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z);
      this.uv.push((r[0] + 1 + x * (r[2] - 2)) / W, 1 - (r[1] + 1 + (1 - y) * (r[3] - 2)) / H); this.sway.push(sway * (free === 'x' ? x : 1 - y), phase + (free === 'x' ? -x * 5 : y * 4));
      if (i < nx && j < ny) { const k = b + j * (nx + 1) + i; this.idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
    }
  }
  /** Round cut-out of `r`, diameter 1 before m. */
  disc(m: THREE.Matrix4, r: Rect, n = 28): void {
    const v = new THREE.Vector3(), nn = new THREE.Vector3(0, 0, 1).transformDirection(m), b = this.pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, x = i === n ? 0 : Math.cos(a) / 2, y = i === n ? 0 : Math.sin(a) / 2; v.set(x, y, 0).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.nor.push(nn.x, nn.y, nn.z);
      this.uv.push((r[0] + (x + 0.5) * r[2]) / W, 1 - (r[1] + (0.5 - y) * r[3]) / H); this.sway.push(0, 0); if (i < n) this.idx.push(b + n, b + i, b + ((i + 1) % n));
    }
  }
  build(): { mesh: THREE.Mesh; dispose(): void } {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 2)); g.setIndex(this.idx);
    const tex = canvasTexture(W, H, draw);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = WORLD_UNIFORMS.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSway; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += normal * aSway.x * (0.6 * sin(uTime * 1.7 + aSway.y) + 0.4 * sin(uTime * 2.9 + aSway.y * 1.7) + 0.35);`);
    };
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true;
    const off = onLang(() => { draw((tex.image as HTMLCanvasElement).getContext('2d')!); tex.needsUpdate = true; });
    return { mesh, dispose: () => { off(); g.dispose(); m.dispose(); tex.dispose(); } };
  }
}
