/** Everything painted on the ground: queue lines, footprints, the medallion, soft contact shadows. One mesh, one atlas. */
import * as THREE from 'three';
import { FEEDER, SECTIONS, type P3 } from '@/shared/queuePath';
import { PAL } from '@/shared/render';
import { onLang, register, t } from '@/shared/i18n';
import { WORLD_UNIFORMS, canvasTexture, type Part } from './kit';
import { FONT, fitText, arcText } from './landText';

register('en', {
  'sign.paint.wait': 'WAIT HERE', 'sign.paint.seal': 'THE OFFICE OF EVERYTHING', 'sign.paint.seal2': 'PLEASE STAND BY', 'sign.paint.here': 'YOU ARE HERE', 'sign.paint.now': 'for now',
  'sign.paint.keep': 'KEEP YOUR PLACE IN LINE AND IN LIFE', 'sign.paint.back': 'BACK OF THE LINE',
});

/** Atlas regions in pixels of a 2048 square: x, y, w, h. */
const R = { seal: [0, 0, 1024, 1024], feet: [1024, 0, 512, 512], here: [1536, 0, 512, 512], arrow: [1024, 512, 256, 512], solid: [1300, 540, 40, 40], blob: [1536, 512, 512, 512], keep: [0, 1024, 2048, 200], back: [0, 1224, 1400, 200] } as const;
type Region = keyof typeof R;
const css = (h: number) => '#' + h.toString(16).padStart(6, '0');

function paint(g: CanvasRenderingContext2D): void {
  g.clearRect(0, 0, 2048, 2048);
  const at = (r: Region, f: (w: number, h: number) => void) => { const [x, y, w, h] = R[r]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const white = css(0xfffaea), blue = css(0x24609c), terra = css(PAL.terracotta), brass = css(0xe0ae45);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  at('seal', () => {
    g.translate(512, 512); const ring = (r: number, w: number, c: string) => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
    ring(405, 180, blue); ring(500, 14, brass); ring(309, 12, brass);
    g.fillStyle = css(0xf3e6c6); arcText(g, t('sign.paint.seal'), 405, 96, -1, 3.9); arcText(g, t('sign.paint.seal2'), 405, 96, 1, 1.9);
    for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 392, 112, 17, 0, 7); g.fill(); }
    g.fillStyle = terra; for (let i = 0; i < 24; i++) { g.save(); g.rotate((i / 24) * Math.PI * 2); g.beginPath(); g.moveTo(-14, -292); g.lineTo(14, -292); g.lineTo(0, -245); g.fill(); g.restore(); }
    // rubber stamp emblem
    g.fillStyle = blue; g.beginPath(); g.arc(0, -120, 74, 0, 7); g.fill(); g.beginPath(); g.moveTo(-34, -80); g.lineTo(34, -80); g.quadraticCurveTo(30, 10, 78, 40); g.lineTo(-78, 40); g.quadraticCurveTo(-30, 10, -34, -80); g.fill();
    g.beginPath(); g.roundRect(-150, 40, 300, 64, 18); g.fill(); g.fillStyle = terra; g.beginPath(); g.roundRect(-164, 122, 328, 30, 10); g.fill();
    g.fillStyle = brass; g.beginPath(); g.arc(-22, -142, 18, 0, 7); g.fill();
  });
  at('feet', () => {
    g.fillStyle = white; for (const s of [-1, 1]) { g.save(); g.translate(256 + s * 70, 200); g.rotate(s * 0.14); g.beginPath(); g.ellipse(0, -46, 46, 78, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-s * 4, 78, 34, 42, 0, 0, 7); g.fill(); g.restore(); }
    fitText(g, t('sign.paint.wait'), 256, 415, 470, 104);
  });
  at('here', () => {
    g.translate(256, 256); g.strokeStyle = css(PAL.stampRed); g.lineWidth = 22; g.beginPath(); g.arc(0, 0, 232, 0, 7); g.stroke(); g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 205, 0, 7); g.stroke();
    g.fillStyle = css(PAL.stampRed); fitText(g, t('sign.paint.here'), 0, -14, 360, 84); g.font = `italic 500 54px ${FONT}`; g.fillText(t('sign.paint.now'), 0, 62);
    g.beginPath(); g.moveTo(-34, -96); g.lineTo(34, -96); g.lineTo(0, -160); g.fill();
  });
  at('arrow', () => { g.fillStyle = white; g.beginPath(); g.moveTo(128, 16); g.lineTo(236, 190); g.lineTo(168, 190); g.lineTo(168, 496); g.lineTo(88, 496); g.lineTo(88, 190); g.lineTo(20, 190); g.fill(); });
  g.fillStyle = '#fff'; g.fillRect(1290, 530, 60, 60);
  at('blob', () => { const q = g.createRadialGradient(256, 256, 20, 256, 256, 250); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.45, 'rgba(255,255,255,.62)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 512); });
  at('keep', (w, h) => { g.fillStyle = white; fitText(g, t('sign.paint.keep'), w / 2, h / 2, w - 60, 130); });
  at('back', (w, h) => { g.fillStyle = white; fitText(g, t('sign.paint.back'), w / 2, h / 2, w - 60, 170); });
}


/** contacts: soft shadows under props: x, z, radius x, radius z, strength. */
export function createDecals(contacts: readonly [number, number, number, number, number][]): Part {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const quad = (r: Region, x: number, z: number, w: number, h: number, ry: number, a: number, c = 0xffffff, y = 0.012) => {
    const [ux, uy, uw, uh] = R[r], b = pos.length / 3, co = Math.cos(ry), si = Math.sin(ry), k = new THREE.Color(c);
    for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) { const lx = (sx * w) / 2, lz = (sz * h) / 2;
      pos.push(x + lx * co + lz * si, y, z - lx * si + lz * co); uv.push((ux + (sx > 0 ? uw : 0)) / 2048, 1 - (uy + (sz > 0 ? uh : 0)) / 2048); col.push(k.r, k.g, k.b, a); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  /** Two thin lines left and right of a queue path, with a gap at the bends. */
  const lines = (pts: readonly P3[], a: number) => { for (let i = 1; i < pts.length; i++) { const p = pts[i - 1]!, q = pts[i]!, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); if (l < 5) continue;
    for (const s of [-0.62, 0.62]) quad('solid', (p.x + q.x) / 2 - (dz / l) * s, (p.z + q.z) / 2 + (dx / l) * s, l - 1.6, 0.07, -Math.atan2(dz, dx), a); } };
  const feet = (pts: readonly P3[], every: number, a: number) => { let left = every * 0.6; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1]!, q = pts[i]!, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz);
    while (left < l - 1) { if (left > 1) quad('feet', p.x + (dx / l) * left, p.z + (dz / l) * left, 0.95, 0.95, Math.atan2(-dx, -dz), a); left += every; } left -= l; if (left < 1) left = 1.5; } };
  for (const [x, z, rx, rz, k] of contacts) quad('blob', x, z, rx * 2, rz * 2, 0, k, 0x2a1c14, 0.008);
  lines(SECTIONS[0]!.points, 0.34); lines(SECTIONS[3]!.points, 0.26); lines(SECTIONS[2]!.points, 0.26); lines(FEEDER, 0.5);
  feet(SECTIONS[0]!.points, 23, 0.5); feet(SECTIONS[3]!.points, 41, 0.4); feet(SECTIONS[2]!.points, 37, 0.4); feet(FEEDER, 7, 0.6);
  quad('seal', 0, 23, 8.6, 8.6, 0, 0.72); quad('here', 0, 30, 1.7, 1.7, 0, 0.72);
  quad('keep', 0, 47, 22, 2.15, Math.PI, 0.5); quad('back', 0, 43.4, 9, 1.29, 0, 0.55);
  for (const z of [-60, -70, -80]) for (const x of [-2, 2]) quad('arrow', x, z, 1.3, 2.6, 0, 0.5);

  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
  const map = canvasTexture(2048, 2048, paint), ctx2 = (map.image as HTMLCanvasElement).getContext('2d')!;
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, WORLD_UNIFORMS);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPp = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPp; uniform sampler2D uNoise;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float w = texture2D(uNoise, vPp * 0.23).g * 0.6 + texture2D(uNoise, vPp * 1.3).g * 0.4; if (vColor.r > 0.5) diffuseColor.a *= smoothstep(0.30, 0.52, w) * 0.75 + 0.25; }`); };
  m.customProgramCacheKey = () => 'land-decals';
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.name = 'decals';
  const off = onLang(() => { paint(ctx2); map.needsUpdate = true; });
  return { group: mesh, dispose() { off(); g.dispose(); m.dispose(); map.dispose(); } };
}
