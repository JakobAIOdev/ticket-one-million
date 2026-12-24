/**
 * Comic speech bubbles. `createSpeechCard` is one billboard card with a tail (also used by the finale), `createBubbles`
 * lets a few people near the camera mumble one of the bark.<n> lines.
 */
import * as THREE from 'three';
import { onLang, register, t } from '@/shared/i18n';
import type { RenderCtx } from '@/shared/render';
import { rng } from '@/world/kit';

export interface BubbleSource {
  /** Fills out with up to n people around (x, z) within r; returns how many. */
  nearby(x: number, z: number, r: number, n: number, out: { id: number; x: number; y: number; z: number }[]): number;
  /** Top of the head, false when the person is gone. */
  head(id: number, out: { x: number; y: number; z: number }): boolean;
}

register('en', {
  'bark.fallback.1': 'What are we queueing for, again?',
  'bark.fallback.2': 'I have been here since the old carpet.',
  'bark.fallback.3': 'Is this the line for the other line?',
  'bark.fallback.4': 'I brought a chair. Then I needed a permit for it.',
  'bark.fallback.5': 'My ticket has a ticket.',
  'bark.fallback.6': 'I think it moved. Did it move?',
  'bark.fallback.7': 'They said bring everything. So I did.',
  'bark.fallback.8': 'I only wanted to ask the time.',
  'bark.fallback.9': 'My form expired, but politely.',
  'bark.fallback.10': 'Nice weather for a signature.',
  'bark.fallback.11': 'I met my best friend in this queue.',
  'bark.fallback.12': 'Someone is working up front! Actually working!',
});

const CW = 640, CH = 352, FONT = 'ui-rounded, "Trebuchet MS", system-ui, sans-serif';

/**
 * Unlit, but the final pass has a filmic curve: undo it here, so the cream comes out as the cream of lit paper
 * and stays below the bloom threshold.
 */
function cardMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 y = diffuseColor.rgb * 0.82, a = 2.51 - 2.43 * y, b = 0.59 * y - 0.03; diffuseColor.rgb = (b + sqrt(b * b + 0.56 * a * y)) / (2.0 * a * 0.8); }`);
  };
  m.customProgramCacheKey = () => 'speech-card';
  return m;
}

const lines: string[] = [];
/** Breaks into at most `max` balanced lines at the current font. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number, max: number): boolean {
  lines.length = 0; let cur = '';
  for (const w of text.split(' ')) { const next = cur ? `${cur} ${w}` : w; if (cur && g.measureText(next).width > width) { lines.push(cur); cur = w; } else cur = next; }
  if (cur) lines.push(cur);
  return lines.length <= max && lines.every((l) => g.measureText(l).width <= width + 1);
}
function drawCard(g: CanvasRenderingContext2D, text: string, tail: number): void {
  g.clearRect(0, 0, CW, CH); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  let size = 58; const inner = CW - 108;
  for (; size > 26; size -= 3) { g.font = `800 ${size}px ${FONT}`; if (wrap(g, text, inner, 3)) break; }
  // narrow the column until the lines are about equally long
  const count = lines.length; let col = inner; while (col > 120 && wrap(g, text, col - 14, count)) col -= 14; wrap(g, text, col, 99);
  let tw = 0; for (const l of lines) tw = Math.max(tw, g.measureText(l).width);
  const lh = size * 1.14, w = Math.max(150, tw + 76), h = lines.length * lh + 50, foot = CH - 52, x = (CW - w) / 2, y = foot - h, r = Math.min(38, h * 0.42), mid = CW / 2;
  const path = (o: number) => {
    g.beginPath(); g.moveTo(x + r, y + o); g.lineTo(x + w - r, y + o); g.quadraticCurveTo(x + w, y + o, x + w, y + r + o); g.lineTo(x + w, foot - r + o); g.quadraticCurveTo(x + w, foot + o, x + w - r, foot + o);
    g.lineTo(mid + 30, foot + o); g.quadraticCurveTo(mid + 14 + tail * 14, foot + 18 + o, mid + tail * 34, foot + 40 + o); g.quadraticCurveTo(mid - 8 + tail * 8, foot + 20 + o, mid - 16, foot + o);
    g.lineTo(x + r, foot + o); g.quadraticCurveTo(x, foot + o, x, foot - r + o); g.lineTo(x, y + r + o); g.quadraticCurveTo(x, y + o, x + r, y + o); g.closePath();
  };
  path(5); g.fillStyle = '#8a6a45'; g.strokeStyle = '#8a6a45'; g.lineWidth = 9; g.stroke(); g.fill();
  path(0); g.fillStyle = '#fff5dc'; g.strokeStyle = '#3a333a'; g.lineWidth = 9; g.stroke(); g.fill();
  g.fillStyle = '#2b2a33'; const top = y + h / 2 - ((lines.length - 1) * lh) / 2 + size * 0.04;
  lines.forEach((l, i) => g.fillText(l, mid, top + i * lh));
}

const plane = () => { const g = new THREE.PlaneGeometry(1, CH / CW); g.translate(0, CH / CW / 2 - 0.02, 0); return g; };
const backOut = (k: number) => { const c = 2.2, x = k - 1; return 1 + (c + 1) * x * x * x + c * x * x; };

export interface SpeechCard {
  readonly mesh: THREE.Mesh;
  readonly active: boolean;
  /** Shows t(key) for `hold` seconds; hold = Infinity stays until hide(). */
  say(key: string, hold: number): void;
  hide(now?: boolean): void;
  /** Tail tip in world space, width in metres. */
  update(dt: number, cam: THREE.Camera, x: number, y: number, z: number, width: number): void;
  dispose(): void;
}
/** One reusable card: one canvas, one texture, one draw call (none while silent). */
export function createSpeechCard(seed = 1, fade = true): SpeechCard {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const material = cardMaterial(tex), mesh = new THREE.Mesh(plane(), material); mesh.visible = false; mesh.renderOrder = 1100 /* after sky and clouds */;
  const r = rng(seed * 101 + 7); let key = '', age = 0, hold = 0, out = 0, tilt = 0, on = false;
  const paint = () => { drawCard(g, t(key), tilt > 0 ? 1 : -1); tex.needsUpdate = true; };
  const off = onLang(() => { if (on) paint(); });
  return {
    mesh, get active() { return on; },
    say(k, h) { key = k; hold = h; age = 0; out = 0; on = true; tilt = (r() < 0.5 ? -1 : 1) * (0.02 + r() * 0.04); paint(); },
    hide(now = false) { if (now) { on = false; mesh.visible = false; } else if (on && hold > age) hold = age; },
    update(dt, cam, x, y, z, width) {
      if (!on) return;
      age += dt; if (age > hold) out += dt;
      if (out > 0.16) { on = false; mesh.visible = false; return; }
      const s = (out > 0 ? 1 - (out / 0.16) ** 2 : age < 0.3 ? Math.max(0.02, backOut(age / 0.3)) : 1) * width, d = Math.hypot(cam.position.x - x, cam.position.y - y, cam.position.z - z);
      mesh.visible = true; mesh.position.set(x, y, z); mesh.quaternion.copy(cam.quaternion); mesh.rotateZ(tilt + Math.sin(age * 1.7) * 0.012); mesh.scale.setScalar(s);
      if (fade) material.opacity = 1 - 0.35 * THREE.MathUtils.smoothstep(d, 9, 15);
    },
    dispose() { off(); mesh.geometry.dispose(); material.dispose(); tex.dispose(); },
  };
}

const NEAR = 3, FAR = 12, SLOTS = 4, REST = 30;
interface Slot { card: SpeechCard; id: number; x: number; y: number; z: number }
/** Two to four people near the camera say something, one after the other. At most 4 draw calls. */
export function createBubbles(ctx: RenderCtx, src: BubbleSource): { update(dt: number): void; dispose(): void } {
  const r = rng(4711), group = new THREE.Group(); group.name = 'bubbles'; ctx.scene.add(group);
  const slots: Slot[] = Array.from({ length: SLOTS }, (_, i) => { const card = createSpeechCard(i + 1); group.add(card.mesh); return { card, id: -1, x: 0, y: 0, z: 0 }; });
  const found = Array.from({ length: 32 }, () => ({ id: 0, x: 0, y: 0, z: 0 })), head = { x: 0, y: 0, z: 0 }, said = new Map<number, number>();
  const fwd = new THREE.Vector3();
  let time = 0, wait = 0.8, prefix = '', first = 1, count = 0, last = -1, probed = -1e9;
  const probe = () => {
    if (prefix === 'bark.' || time - probed < 5) return; probed = time; // dictionaries may arrive late
    const has = (p: string, i: number) => t(p + i) !== p + i, real = has('bark.', 1);
    prefix = real ? 'bark.' : 'bark.fallback.'; first = has(prefix, 0) ? 0 : 1; count = 0; while (has(prefix, first + count)) count++;
  };
  const speak = (slot: Slot) => {
    const cam = ctx.camera, p = cam.position; cam.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-4) return; fwd.normalize();
    const n = Math.min(found.length, src.nearby(p.x + fwd.x * 6, p.z + fwd.z * 6, 8, found.length, found));
    const from = Math.floor(r() * Math.max(1, n));
    search: for (let i = 0; i < n; i++) {
      const f = found[(from + i) % n]!, dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz);
      if (d < NEAR || d > FAR || (dx * fwd.x + dz * fwd.z) / d < 0.72 || (said.get(f.id) ?? -1e9) > time - REST) continue;
      // keep the cards apart on screen
      for (const s of slots) if (s.card.active) { const ex = s.x - p.x, ez = s.z - p.z, e = Math.hypot(ex, ez); if ((ex * dx + ez * dz) / (e * d + 1e-6) > 0.945) continue search; }
      if (!src.head(f.id, head)) continue;
      let k = Math.floor(r() * count); if (k === last) k = (k + 1) % count; last = k;
      slot.id = f.id; slot.x = head.x; slot.y = head.y; slot.z = head.z; said.set(f.id, time); slot.card.say(`${prefix}${first + k}`, 3 + r() * 2); return;
    }
  };
  return {
    update(dt) {
      time += dt; const p = ctx.camera.position; let free: Slot | null = null, busy = 0;
      for (const s of slots) {
        if (!s.card.active) { free ??= s; continue; }
        busy++;
        if (src.head(s.id, head)) { s.x = head.x; s.y = head.y; s.z = head.z; } else s.card.hide();
        const d = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
        if (d > FAR + 4 || d < 1.4) s.card.hide();
        s.card.update(dt, ctx.camera, s.x, s.y + 0.14, s.z, THREE.MathUtils.clamp(0.45 + d * 0.27, 1.1, 3.4));
      }
      if ((wait -= dt) > 0) return;
      wait = busy < 2 ? 0.5 + r() * 0.9 : 1.6 + r() * 2;
      if (said.size > 64) for (const [id, at] of said) if (at < time - REST) said.delete(id);
      probe(); if (free && count > 0) speak(free);
    },
    dispose() { ctx.scene.remove(group); for (const s of slots) s.card.dispose(); },
  };
}
