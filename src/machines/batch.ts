/** Instanced drawing of one machine geometry; instances are kept dense by swap-removal. */
import * as THREE from 'three';
import type { ModelData } from './kit';
import { machineDepthMaterial, machineMaterial } from './material';

/** Whoever owns a slot; the batch updates `slot` when instances move. */
export interface SlotOwner { slot: number }

export class Batch {
  mesh!: THREE.InstancedMesh; inst!: THREE.InstancedBufferAttribute; fx!: THREE.InstancedBufferAttribute;
  count = 0;
  private owners: SlotOwner[] = []; private cap = 0;
  readonly model: ModelData; private readonly root: THREE.Object3D; private readonly far: boolean;
  /** far = simplified version of the same geometry for distant machines. */
  constructor(root: THREE.Object3D, model: ModelData, cap = 8, far = false) { this.root = root; this.model = model; this.far = far; this.make(cap); }
  private make(cap: number): void {
    const old = this.mesh as THREE.InstancedMesh | undefined, g = new THREE.BufferGeometry(), src = this.model.geometry;
    for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]!); g.setIndex(src.index);
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    inst.setUsage(THREE.DynamicDrawUsage); fx.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInst', inst); g.setAttribute('aFx', fx);
    const m = new THREE.InstancedMesh(g, machineMaterial(), cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = machineDepthMaterial();
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false;
    const { near, far } = this.model, mine = this.far ? far : near, small = () => g.setDrawRange(far[0], far[1]), full = () => g.setDrawRange(mine[0], mine[1]); full(); m.onBeforeShadow = small; m.onAfterShadow = full; // shadows never need the details
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); inst.array.set(this.inst.array); fx.array.set(this.fx.array); this.root.remove(old); old.dispose(); }
    this.mesh = m; this.inst = inst; this.fx = fx; this.cap = cap; m.count = this.count; m.visible = this.count > 0; this.root.add(m);
  }
  add(o: SlotOwner): void {
    if (this.count === this.cap) this.make(this.cap * 2);
    o.slot = this.count; this.owners[this.count++] = o; this.mesh.count = this.count; this.mesh.visible = true; this.touch();
  }
  remove(o: SlotOwner): void {
    const i = o.slot, last = --this.count, moved = this.owners[last]!;
    if (i !== last) {
      this.mesh.instanceMatrix.array.copyWithin(i * 16, last * 16, last * 16 + 16);
      this.inst.array.copyWithin(i * 4, last * 4, last * 4 + 4); this.fx.array.copyWithin(i * 4, last * 4, last * 4 + 4);
      this.owners[i] = moved; moved.slot = i;
    }
    this.owners.length = last; o.slot = -1; this.mesh.count = last; this.mesh.visible = last > 0; this.touch();
  }
  clear(): void { this.count = this.owners.length = 0; this.mesh.count = 0; this.mesh.visible = false; }
  touch(): void { this.mesh.instanceMatrix.needsUpdate = true; this.inst.needsUpdate = true; this.fx.needsUpdate = true; }
  /** Rotation about Y plus scale, written without allocations. */
  setMatrix(i: number, x: number, y: number, z: number, yaw: number, sx = 1, sy = 1, sz = 1): void {
    const a = this.mesh.instanceMatrix.array, o = i * 16, c = Math.cos(yaw), s = Math.sin(yaw);
    a[o] = c * sx; a[o + 1] = 0; a[o + 2] = -s * sx; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = s * sz; a[o + 9] = 0; a[o + 10] = c * sz; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  setInst(i: number, base: number, mask: number, level: number, status: number): void {
    const a = this.inst.array, o = i * 4; if (a[o] === base && a[o + 1] === mask && a[o + 2] === level && a[o + 3] === status) return;
    a[o] = base; a[o + 1] = mask; a[o + 2] = level; a[o + 3] = status; this.inst.needsUpdate = true;
  }
  setFx(i: number, flash: number, speed: number, seed: number, run: number): void {
    const a = this.fx.array, o = i * 4; if (a[o] === flash && a[o + 1] === speed && a[o + 3] === run) return;
    a[o] = flash; a[o + 1] = speed; a[o + 2] = seed; a[o + 3] = run; this.fx.needsUpdate = true;
  }
  dispose(): void { this.root.remove(this.mesh); this.mesh.dispose(); this.mesh.geometry.dispose(); }
}
