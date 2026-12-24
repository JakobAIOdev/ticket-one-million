import * as THREE from 'three';
import { PAL } from '@/shared/render';
import { sanitizeName } from './avatars-core';

const W = 512, H = 112, WORLD_W = 1.5;
const css = (h: number): string => `#${h.toString(16).padStart(6, '0')}`;

/** Name plate that always faces the camera: office card with a stripe in the player's colour. */
export class NameTag {
  readonly sprite: THREE.Sprite;
  private readonly canvas = document.createElement('canvas');
  private readonly map: THREE.CanvasTexture;
  private raw: string | null = null;
  private color = -1;
  constructor() {
    this.canvas.width = W; this.canvas.height = H;
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, depthWrite: false, fog: false }));
    this.sprite.scale.set(WORLD_W, WORLD_W * H / W, 1);
    this.sprite.renderOrder = 5;
  }
  set(raw: string, color: number): void {
    if (raw === this.raw && color === this.color) return;
    this.raw = raw; this.color = color;
    const name = sanitizeName(raw), c = this.canvas.getContext('2d')!;
    c.clearRect(0, 0, W, H);
    let size = 54;
    const font = (): void => { c.font = `800 ${size}px ui-rounded, "Trebuchet MS", system-ui, sans-serif`; };
    font();
    while (c.measureText(name).width > W - 90 && size > 24) { size -= 2; font(); }
    const w = Math.min(W - 12, c.measureText(name).width + 78), x = (W - w) / 2;
    c.fillStyle = 'rgba(43,42,51,0.28)'; c.beginPath(); c.roundRect(x, 20, w, 84, 24); c.fill();
    c.fillStyle = css(PAL.paper); c.beginPath(); c.roundRect(x, 12, w, 84, 24); c.fill();
    c.save(); c.clip(); c.fillStyle = css(color); c.fillRect(x, 12, 24, 84); c.restore();
    c.fillStyle = css(PAL.ink); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, W / 2 + 12, 57, W - 80);
    this.map.needsUpdate = true;
  }
  /** Constant size nearby, slightly larger far away, gone beyond 36 m. */
  update(distance: number): void {
    const a = Math.min(1, Math.max(0, (36 - distance) / 10)) * Math.min(1, Math.max(0, (distance - 0.9) / 0.9));
    this.sprite.visible = a > 0.01; this.sprite.material.opacity = a;
    const s = WORLD_W * (1 + Math.min(1.1, Math.max(0, distance - 6) * 0.05));
    this.sprite.scale.set(s, s * H / W, 1);
  }
  dispose(): void { this.sprite.removeFromParent(); this.sprite.material.dispose(); this.map.dispose(); }
}
