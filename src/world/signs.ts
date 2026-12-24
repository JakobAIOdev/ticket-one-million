/** Official signage. One atlas for all faces, one mesh for all boards; redrawn when the language changes. */
import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { onLang, register, t } from '@/shared/i18n';
import type { WorldDeps } from './index';
import { GeoBuilder, bevelBox, canvasTexture, groundShade, makeCollider, surface, xf, type Part } from './kit';
import { pen } from './landProps';
import { sitePlan } from './landPlan';
import { PICTOS } from './landPictos';
import { FONT, fitText, wrapText } from './landText';

register('en', {
  'sign.start.h': 'QUEUE STARTS HERE', 'sign.start.s': '(ends elsewhere)',
  'sign.patience.h': 'PLEASE HAVE YOUR PATIENCE READY', 'sign.patience.s': 'It will be inspected.',
  'sign.here.h': 'YOU ARE HERE', 'sign.here.s': 'So is everybody else.',
  'sign.cutting.h': 'QUEUE JUMPING', 'sign.cutting.s': 'only with Form 9-C, available at the front of the queue',
  'sign.time.h': 'WAITING TIME FROM THIS POINT', 'sign.time.s': 'yes',
  'sign.loiter.h': 'NO LOITERING', 'sign.loiter.s': 'Waiting is fine.',
  'sign.feed.h': 'DO NOT FEED THE FORMS', 'sign.feed.s': 'They will only come back with an appendix.',
  'sign.approved.h': 'THIS SIGN IS APPROVED', 'sign.approved.s': 'by the Department of Signs. See other sign.',
  'sign.grass.h': 'KEEP OFF THE GRASS', 'sign.grass.s': 'It was here first and has a lower number.',
  'sign.progress.h': 'BEWARE OF SUDDEN PROGRESS', 'sign.progress.s': 'Last incident: 1974',
  'sign.counter1.h': 'COUNTER 1', 'sign.counter1.s': 'straight on, then up, then up, then up',
  'sign.muster.h': 'ASSEMBLY POINT', 'sign.muster.s': 'in case of efficiency',
  'sign.fountain.h': 'WISHING FOUNTAIN', 'sign.fountain.s': 'Wishes are processed in order of arrival.',
  'sign.garden.h': 'THE FORM GARDEN', 'sign.garden.s': 'Please do not fill in the flower beds.',
  'sign.bikes.h': 'BICYCLES WAIT HERE', 'sign.bikes.s': 'They have numbers too.',
  'sign.bench.h': 'BENCH', 'sign.bench.s': 'Sitting counts as waiting.',
  'sign.concert.h': 'TODAY: HOLD MUSIC, LIVE', 'sign.concert.s': 'Your applause is important to us.',
  'sign.quiet.h': 'QUIET ZONE', 'sign.quiet.s': 'Please stamp softly.',
  'sign.pigeons.h': 'THE PIGEONS ARE STAFF', 'sign.pigeons.s': 'They are on their break. They are always on their break.',
  'sign.photo.h': 'PHOTOGRAPHY PERMITTED', 'sign.photo.s': 'in triplicate',
  'sign.suggest.h': 'SUGGESTION BOX', 'sign.suggest.s': 'Suggested contents: a larger box.',
  'sign.lost.h': 'LOST PROPERTY', 'sign.lost.s': 'moved. We are looking for it.',
  'sign.plaque.h': 'THE UNKNOWN APPLICANT', 'sign.plaque.s': 'had every document with them',
  'sign.kiosk.forms': 'FORMS & FORMS FOR FORMS', 'sign.kiosk.ink': 'INK  •  SANDWICHES (KEPT APART)', 'sign.kiosk.tickets': 'DOUGHNUTS, PRE-NUMBERED', 'sign.kiosk.lost': 'UMBRELLAS, PREVIOUSLY YOURS',
});

const CW = 640, CH = 320, COLS = 4, ROWS = 7, W = CW * COLS, H = CH * ROWS;
type Style = 'blue' | 'cream' | 'terra' | 'yellow' | 'sage';
const STYLE: Record<Style, { bg: number; fg: number; sub: number; edge: number }> = {
  blue: { bg: 0x295a94, fg: 0xfff6e2, sub: 0xf5d27a, edge: 0xfff6e2 }, cream: { bg: 0xf6ebd0, fg: 0x26456f, sub: 0xb4532f, edge: 0x26456f }, terra: { bg: 0xc4643e, fg: 0xfff4dd, sub: 0xffe2b0, edge: 0xfff4dd },
  yellow: { bg: 0xf0bb3c, fg: 0x3a2b22, sub: 0x3a2b22, edge: 0x3a2b22 }, sage: { bg: 0x6f8f68, fg: 0xfff6e2, sub: 0xf6e3a8, edge: 0xfff6e2 } };
interface Sign { style: Style; pic: keyof typeof PICTOS; /** board width in metres */ w: number; one?: boolean }
const SIGNS: Record<string, Sign> = {
  start: { style: 'blue', pic: 'queue', w: 3.5 }, patience: { style: 'cream', pic: 'hourglass', w: 3.5 }, here: { style: 'blue', pic: 'pin', w: 2.6 }, cutting: { style: 'yellow', pic: 'stop', w: 2.6 }, time: { style: 'cream', pic: 'clock', w: 2.6 }, loiter: { style: 'terra', pic: 'stop', w: 2.2, one: true },
  feed: { style: 'yellow', pic: 'sheet', w: 2.4 }, approved: { style: 'cream', pic: 'stamp', w: 2.4 }, grass: { style: 'sage', pic: 'grass', w: 2.0, one: true }, progress: { style: 'yellow', pic: 'arrows', w: 2.2, one: true }, counter1: { style: 'blue', pic: 'up', w: 3.0 }, muster: { style: 'sage', pic: 'arrows', w: 2.4, one: true },
  fountain: { style: 'blue', pic: 'drop', w: 2.0, one: true }, garden: { style: 'cream', pic: 'grass', w: 2.6 }, bikes: { style: 'blue', pic: 'bike', w: 2.0, one: true }, bench: { style: 'terra', pic: 'bench', w: 1.8, one: true }, concert: { style: 'cream', pic: 'note', w: 2.6 }, quiet: { style: 'blue', pic: 'stamp', w: 2.0, one: true },
  pigeons: { style: 'yellow', pic: 'pigeon', w: 2.2, one: true }, photo: { style: 'sage', pic: 'camera', w: 2.0, one: true }, suggest: { style: 'terra', pic: 'sheet', w: 2.2, one: true }, lost: { style: 'cream', pic: 'pin', w: 2.4 },
};
const IDS = Object.keys(SIGNS), KIOSKS = ['forms', 'ink', 'tickets', 'lost'], css = (h: number) => '#' + h.toString(16).padStart(6, '0');
const slot = (i: number): [number, number] => [(i % COLS) * CW, Math.floor(i / COLS) * CH];
const PLAQUE = IDS.length, FASCIA = PLAQUE + 1; // two fascias per slot

function paint(g: CanvasRenderingContext2D): void {
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = css(0xf3e6c6); g.fillRect(0, 0, W, H);
  IDS.forEach((id, i) => { const [x, y] = slot(i), s = SIGNS[id]!, c = STYLE[s.style]; g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip(); g.translate(x, y);
    g.fillStyle = css(c.bg); g.fillRect(0, 0, CW, CH); g.strokeStyle = css(c.edge); g.lineWidth = 7; g.beginPath(); g.roundRect(20, 20, CW - 40, CH - 40, 26); g.stroke();
    if (s.style === 'yellow') { g.fillStyle = css(0x3a2b22); g.save(); g.beginPath(); g.rect(23, CH - 60, CW - 46, 24); g.clip(); for (let k = -1; k < 24; k++) { g.beginPath(); g.moveTo(k * 40, CH - 36); g.lineTo(k * 40 + 20, CH - 36); g.lineTo(k * 40 + 44, CH - 60); g.lineTo(k * 40 + 24, CH - 60); g.fill(); } g.restore(); }
    const lift = s.style === 'yellow' ? -12 : 0; g.save(); g.translate(120, 160 + lift); g.fillStyle = g.strokeStyle = css(c.fg); g.lineWidth = 12; g.lineCap = g.lineJoin = 'round'; PICTOS[s.pic](g, css(c.bg)); g.restore();
    g.fillStyle = css(c.fg); wrapText(g, t(`sign.${id}.h`), 406, 122 + lift, 400, 136, 72, 800, 1.04); g.fillStyle = css(c.sub); wrapText(g, t(`sign.${id}.s`), 406, 236 + lift, 400, 78, 36, 600);
    g.restore(); });
  { const [x, y] = slot(PLAQUE); g.fillStyle = css(0x8a6a34); g.fillRect(x, y, CW, CH); g.strokeStyle = css(0xf3d58c); g.lineWidth = 8; g.strokeRect(x + 22, y + 22, CW - 44, CH - 44); g.fillStyle = css(0xffe9b4); wrapText(g, t('sign.plaque.h'), x + CW / 2, y + 124, 540, 130, 68, 800, 1.05); g.font = `italic 500 34px ${FONT}`; g.fillText(t('sign.plaque.s'), x + CW / 2, y + 238, 540); }
  KIOSKS.forEach((k, i) => { const [x, y] = slot(FASCIA + (i >> 1)), yy = y + (i % 2) * 160; g.fillStyle = css([0x295a94, 0xc4643e, 0x5f8d79, 0x9d7630][i]!); g.fillRect(x, yy, CW, 107); g.fillStyle = css(0xfff6e2); fitText(g, t(`sign.kiosk.${k}`), x + CW / 2, yy + 56, CW - 50, 60); });
}

export function createSigns(_d: WorldDeps): Part {
  const s = { stone: new GeoBuilder(), metal: new GeoBuilder(), glow: new GeoBuilder(), leaf: new GeoBuilder() }, pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], v = new THREE.Vector3(), nv = new THREE.Vector3();
  const faceQuad = (m: THREE.Matrix4, w: number, h: number, x: number, y: number, z: number, px: number, py: number, pw: number, ph: number) => { const b = pos.length / 3; nv.set(0, 0, 1).transformDirection(m);
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { v.set(x + (sx * w) / 2, y + (sy * h) / 2, z).applyMatrix4(m); pos.push(v.x, v.y, v.z); nor.push(nv.x, nv.y, nv.z); uv.push((px + (sx > 0 ? pw - 1 : 1)) / W, 1 - (py + (sy < 0 ? ph - 1 : 1)) / H); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const colliders: { kind: 'circle'; x: number; z: number; r: number }[] = [];
  for (const i of sitePlan()) {
    const m = xf(i.x, 0, i.z, i.ry), p = pen(s, m);
    if (i.k === 'kiosk') { const n = KIOSKS.indexOf(i.id), [x, y] = slot(FASCIA + (n >> 1)); faceQuad(m, 3.4, 0.5, 0, 3.32, 1.436, x, y + (n % 2) * 160, CW, 107); continue; }
    if (i.k === 'statue') { const [x, y] = slot(PLAQUE); p.box(2.1, 1.1, 0.1, PAL.brass, 0, 1.75, 1.48, 0, 0.04, s.metal); faceQuad(m, 1.96, 0.98, 0, 1.75, 1.535, x, y, CW, CH); continue; }
    if (i.k !== 'sign') continue; const q = SIGNS[i.id]!, n = IDS.indexOf(i.id), w = q.w, h = w / 2, [x, y] = slot(n), y0 = q.one ? 1.35 : w > 3 ? 1.05 : 0.95, c = STYLE[q.style], cy = y0 + h / 2, dark = tint(c.bg, -0.35);
    if (q.one) { p.cyl(0.055, 0.07, y0 + h + 0.12, 0xe9dcc0, 0, (y0 + h + 0.12) / 2, -0.07, 8, s.metal); p.ball(0.1, PAL.brass, 0, y0 + h + 0.18, -0.07, 1, s.metal, 8); p.cyl(0.2, 0.26, 0.2, groundShade(PAL.concrete, 0, 0.2), 0, 0.1, -0.07, 8); }
    else for (const sx of [-1, 1]) { const px = sx * (w / 2 - 0.16); p.box(0.2, y0 + h + 0.12, 0.2, groundShade(PAL.wood, 0, 1.4, 0.4), px, (y0 + h + 0.12) / 2, -0.12, 0, 0.04); p.box(0.28, 0.1, 0.28, PAL.brass, px, y0 + h + 0.16, -0.12, 0, 0.03, s.metal); p.box(0.46, 0.18, 0.46, groundShade(PAL.concrete, 0, 0.2), px, 0.09, -0.12, 0, 0.05); }
    p.box(w + 0.12, h + 0.12, 0.12, dark, 0, cy, 0, 0, 0.045); faceQuad(m, w - 0.02, h - 0.02, 0, cy, 0.063, x, y, CW, CH);
    colliders.push({ kind: 'circle', x: i.x, z: i.z, r: q.one ? 0.2 : 0.4 }); if (!q.one) for (const sx of [-1, 1]) colliders.push({ kind: 'circle', x: i.x + Math.cos(i.ry) * sx * w * 0.36, z: i.z - Math.sin(i.ry) * sx * w * 0.36, r: 0.35 });
    if (i.id === 'suggest') { p.box(0.5, 0.42, 0.36, PAL.terracotta, 0, 1.0, 0.16, 0, 0.05); p.box(0.3, 0.03, 0.05, PAL.ink, 0, 1.215, 0.2, 0, 0.01); for (let k = 0; k < 5; k++) p.geo(bevelBox(0.22, 0.16, 0.01, 0.004), PAL.paper, xf(-0.1 + k * 0.05, 1.27, 0.16, 0.2 * k, 0, 0.3 * (k - 2))); }
  }
  const group = new THREE.Group(), geos: THREE.BufferGeometry[] = [];
  for (const [b, k] of [[s.stone, 'matte'], [s.metal, 'metal']] as const) { const g = b.build(), me = new THREE.Mesh(g, surface(k)); me.castShadow = k === 'matte'; me.receiveShadow = true; geos.push(g); group.add(me); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); geos.push(g);
  const map = canvasTexture(W, H, paint), c2 = (map.image as HTMLCanvasElement).getContext('2d')!, m = new THREE.MeshStandardMaterial({ map, roughness: 0.72, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.10 });
  const faces = new THREE.Mesh(g, m); faces.receiveShadow = true; group.add(faces); group.name = 'signs';
  const off = onLang(() => { paint(c2); map.needsUpdate = true; });
  return { group, collide: makeCollider(colliders), dispose() { off(); for (const x of geos) x.dispose(); m.dispose(); map.dispose(); } };
}
