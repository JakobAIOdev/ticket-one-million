/** Build-menu thumbnails: isometric renders of the real models on transparent ground, made lazily and cached. */
import * as THREE from 'three';
import type { MachineId } from '@/shared/types';
import { MACHINE_IDS } from '@/shared/types';
import { MACHINES } from '@/content/machines';
import { Batch } from './batch';
import type { PartStore } from './material';

const SIZE = 256;
export class Thumbs {
  private cache = new Map<MachineId, string>(); private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  private rt: THREE.WebGLRenderTarget | null = null; private px = new Uint8Array(SIZE * SIZE * 4); private canvas = document.createElement('canvas'); private next = 0;
  private readonly renderer: THREE.WebGLRenderer; private readonly store: PartStore; private readonly make: (root: THREE.Object3D, id: MachineId) => { batch: Batch; done(): void };
  constructor(renderer: THREE.WebGLRenderer, store: PartStore, make: (root: THREE.Object3D, id: MachineId) => { batch: Batch; done(): void }) {
    this.renderer = renderer; this.store = store; this.make = make;
    const key = new THREE.DirectionalLight(0xffe6bd, 2.0); key.position.set(-3, 6, 4.5); const rim = new THREE.DirectionalLight(0xbcd4f0, 0.5); rim.position.set(4, 3, -2);
    this.scene.add(key, rim, new THREE.HemisphereLight(0xe4ecf6, 0xcaa882, 0.95)); this.canvas.width = this.canvas.height = SIZE;
  }
  private warm: 'no' | 'busy' | 'yes' = 'no';
  /** Compiles the thumbnail shaders in the background so that the first icon does not stall a frame. */
  private prepare(): void {
    this.warm = 'busy'; const r = this.renderer, { batch, done } = this.make(this.scene, 'belt'), old = r.getRenderTarget(); this.scene.environment = this.env;
    this.target(); r.setRenderTarget(this.rt); const wait = r.compileAsync(this.scene, this.cam); r.setRenderTarget(old);
    const end = () => { this.warm = 'yes'; }; batch.mesh.removeFromParent(); wait.then(end, end).finally(() => { batch.dispose(); done(); });
  }
  private target(): void { if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4, type: THREE.UnsignedByteType }); this.rt.texture.colorSpace = THREE.SRGBColorSpace; } }
  /** Renders one missing thumbnail; call when there is time. Returns false when all are done. */
  step(): boolean { if (this.warm === 'no') this.prepare(); if (this.warm === 'busy') return true; while (this.next < MACHINE_IDS.length) { const id = MACHINE_IDS[this.next++]!; if (!this.cache.has(id)) { this.get(id); return true; } } return false; }
  get(id: MachineId): string {
    const hit = this.cache.get(id); if (hit) return hit;
    const r = this.renderer, { batch, done } = this.make(this.scene, id), def = MACHINES[id];
    this.scene.environment = this.env ?? null; this.scene.environmentIntensity = 0.5; this.store.tex.needsUpdate = true;
    // fit the model's bounds seen from the front left
    batch.model.geometry.computeBoundingBox(); const b = batch.model.geometry.boundingBox!, h = Math.max(b.max.y, 0.5), c = new THREE.Vector3((b.min.x + b.max.x) / 2, h / 2, (b.min.z + b.max.z) / 2);
    this.cam.position.copy(c).add(new THREE.Vector3(-0.72, 0.62, 1).normalize().multiplyScalar(30)); this.cam.lookAt(c); this.cam.updateMatrixWorld(); const inv = this.cam.matrixWorldInverse;
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const v = new THREE.Vector3(), p = batch.model.geometry.getAttribute('position'), step = Math.max(1, Math.floor(p.count / 3000));
    for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(inv); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const s = (Math.max(x1 - x0, y1 - y0, Math.max(def.w, def.h) * 0.9) / 2) * 1.08, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    Object.assign(this.cam, { left: mx - s, right: mx + s, top: my + s, bottom: my - s }); this.cam.updateProjectionMatrix();
    this.target();
    const old = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), auto = r.shadowMap.autoUpdate, ac = r.autoClear;
    r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.readRenderTargetPixels(this.rt!, 0, 0, SIZE, SIZE, this.px);
    r.setRenderTarget(old); r.setClearColor(col, alpha); r.shadowMap.autoUpdate = auto; r.autoClear = ac;
    batch.dispose(); done();
    const g = this.canvas.getContext('2d')!, img = g.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = ((SIZE - 1 - y) * SIZE + x) * 4, o = (y * SIZE + x) * 4, a = this.px[i + 3]!, k = a ? 255 / a : 0;
      for (let c = 0; c < 3; c++) { const l = Math.min(255, this.px[i + c]! * k) / 255; img.data[o + c] = 255 * Math.min(1, l * (1.06 + 0.1 * (1 - l))); } img.data[o + 3] = a;
    }
    g.putImageData(img, 0, 0); const url = this.canvas.toDataURL('image/png'); this.cache.set(id, url); return url;
  }
  env: THREE.Texture | null = null;
  dispose(): void { this.rt?.dispose(); this.cache.clear(); }
}
