/** Particles: a ring buffer of camera-facing sprites, spawned on the CPU, moved entirely on the GPU. One draw call. */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import { DECALS, atlasTexture, type DecalId } from './atlas';

export type ParticleKind = 'dust' | 'steam' | 'smoke' | 'spark' | 'paper' | 'confetti' | 'star' | 'note' | 'heart' | 'coin' | 'leaf' | 'drop' | 'ring' | 'feather' | 'zzz';
interface Spec { cell: DecalId; life: number; size: number; grow: number; grav: number; drag: number; spread: number; up: number; add: number; spin: number; colors: number[]; alpha: number; flutter: number }
const S = (cell: DecalId, o: Partial<Spec>): Spec => ({ cell, life: 1, size: 0.2, grow: 0, grav: 0, drag: 1, spread: 0.6, up: 0.6, add: 0, spin: 1, colors: [0xffffff], alpha: 1, flutter: 0, ...o });
const SPECS: Record<ParticleKind, Spec> = {
  dust: S('pPuff', { life: 0.8, size: 0.28, grow: 1.9, drag: 3.2, spread: 2.2, up: 0.7, grav: 0.5, colors: [0xe2cfa6, 0xd4bd92], alpha: 0.75 }),
  steam: S('pPuff', { life: 1.5, size: 0.2, grow: 2.2, drag: 1.2, spread: 0.25, up: 1.1, grav: 0.4, colors: [0xffffff, 0xf4eee0], alpha: 0.7 }),
  smoke: S('pPuff', { life: 2.6, size: 0.36, grow: 2.4, drag: 0.8, spread: 0.3, up: 1.3, grav: 0.35, colors: [0xb3a99b, 0xc8bda9, 0x978d82], alpha: 0.6 }),
  spark: S('pSpark', { life: 0.45, size: 0.13, grow: -0.7, drag: 1.5, spread: 3, up: 2, grav: -9, add: 1, colors: [0xffb84a, 0xffe08a] }),
  paper: S('pBit', { life: 1.5, size: 0.11, drag: 2, spread: 1.6, up: 2.2, grav: -4, spin: 6, colors: [PAL.paper, 0xf1e6cb], flutter: 1 }),
  confetti: S('pBit', { life: 2.8, size: 0.13, drag: 1.7, spread: 2.6, up: 3.5, grav: -3.2, spin: 7, colors: [PAL.stampRed, PAL.gold, PAL.officeBlue, PAL.leaf, 0xd98a8a, 0x4a9a96, PAL.paper], flutter: 1 }),
  star: S('pStar', { life: 0.9, size: 0.2, grow: -0.5, drag: 2, spread: 1.8, up: 1.6, grav: -1, add: 0.5, colors: [PAL.gold, 0xffe08a], spin: 2 }),
  note: S('pNote', { life: 1.9, size: 0.27, grow: 0.2, drag: 0.8, spread: 0.45, up: 1, grav: 0.1, spin: 0.35, colors: [PAL.officeBlueDark, PAL.stampRed, PAL.leafDark], flutter: 0.6 }),
  heart: S('pHeart', { life: 1.6, size: 0.22, grow: 0.3, drag: 1, spread: 0.35, up: 0.9, spin: 0.3, colors: [0xd8504a, 0xe88a8a], flutter: 0.5 }),
  coin: S('pCoin', { life: 0.9, size: 0.17, drag: 0.6, spread: 1.1, up: 3.4, grav: -8, spin: 0.5, colors: [PAL.gold], add: 0.15 }),
  leaf: S('pLeaf', { life: 2.4, size: 0.15, drag: 1.6, spread: 0.8, up: 0.6, grav: -1.4, spin: 3, colors: [PAL.leaf, PAL.leafDark, PAL.sage], flutter: 1 }),
  drop: S('pDrop', { life: 0.7, size: 0.09, drag: 0.4, spread: 0.7, up: 1.5, grav: -8, spin: 0, colors: [PAL.water, 0xbfe4e0] }),
  ring: S('pRing', { life: 0.55, size: 0.5, grow: 4, drag: 1, spread: 0, up: 0, spin: 0, add: 0.6, colors: [0xffe08a], alpha: 0.9 }),
  feather: S('pFeather', { life: 2.4, size: 0.18, drag: 2, spread: 1, up: 1, grav: -1.2, spin: 2, colors: [0xffffff, 0xb9bcc6], flutter: 1 }),
  zzz: S('pZ', { life: 2.2, size: 0.12, grow: 0.9, drag: 0.6, spread: 0.08, up: 0.45, spin: 0.25, colors: [PAL.officeBlue, PAL.officeBlueDark], alpha: 0.9, flutter: 0.7 }),
};
const N = 3072;
export class Particles {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private head = 0; private time = 0; private seed = 99; private lastDeath = 0;
  private a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); // position, birth
  private b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); // velocity, life
  private c = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); // rgb, additive
  private d = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); // size, grow, gravity, drag
  private e = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); // cell u, v, spin, alpha + 2 * flutter
  private u = { uAtlas: { value: atlasTexture() as THREE.Texture }, uNow: { value: 0 } };
  /** 0..1, lowered by quality settings. */
  density = 1;
  private lin = new Map<number, THREE.Color>();
  constructor() {
    this.g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a.array.fill(-99); [this.a, this.b, this.c, this.d, this.e].forEach((t, i) => { t.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('p' + 'abcde'[i], t); });
    this.g.instanceCount = N; const fogless = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    const m = new THREE.ShaderMaterial({ ...fogless, uniforms: this.u,
      vertexShader: `attribute vec4 pa, pb, pc, pd, pe; uniform float uNow; varying vec2 vT; varying vec4 vC; varying float vA; varying float vL;
        void main(){ float t = uNow - pa.w, k = t / pb.w; if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float dr = pd.w, m = (1.0 - exp(-dr * t)) / dr; vec3 p = pa.xyz + pb.xyz * m; p.y += pd.z * (t - m) / dr; p.y = max(p.y, 0.06);
          float fl = floor(pe.w * 0.5), al = pe.w - fl * 2.0, h = fract(pa.w * 7.31 + pa.x * 3.7) * 6.28; fl *= 0.25;
          p.x += sin(t * 5.0 + h) * 0.12 * fl; p.z += cos(t * 4.0 + h) * 0.12 * fl;
          float s = pd.x * max(0.0, 1.0 + pd.y * k) * smoothstep(0.0, 0.08, k), r = h + pe.z * t; vec2 q = position.xy; if (abs(pe.z) < 1.0) r = sin(h + t * 3.0) * pe.z;
          if (abs(pe.z) > 5.0) q.y *= cos(t * 9.0 + h); q = mat2(cos(r), sin(r), -sin(r), cos(r)) * q * s;
          vec4 v = viewMatrix * vec4(p, 1.0); v.xy += q; gl_Position = projectionMatrix * v; vT = pe.xy + (position.xy + 0.5) * 0.121 + 0.002; vC = pc; vA = al * (1.0 - smoothstep(0.55, 1.0, k)); vL = position.y + 0.5; }`,
      fragmentShader: `uniform sampler2D uAtlas; varying vec2 vT; varying vec4 vC; varying float vA; varying float vL;
        void main(){ vec4 k = texture2D(uAtlas, vT); float a = k.a * vA; if (a < 0.01) discard; vec3 c = vC.rgb * (k.rgb / max(k.a, 0.01)) * (0.78 + 0.32 * vL) * (1.0 + vC.a * 1.8);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vC.a * 0.8)); }` });
    this.mesh = new THREE.Mesh(this.g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
  }
  rand(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  spawn(kind: ParticleKind, x: number, y: number, z: number, n = 1, vx = 0, vy = 0, vz = 0, scale = 1): void {
    const s = SPECS[kind], uv = DECALS[s.cell]; n = Math.max(1, Math.round(n * this.density));
    for (let j = 0; j < n; j++) {
      const i = this.head * 4, r = () => this.rand() * 2 - 1; this.head = (this.head + 1) % N;
      const life = s.life * (0.75 + this.rand() * 0.5), hex = s.colors[(this.rand() * s.colors.length) | 0]!; let col = this.lin.get(hex); if (!col) this.lin.set(hex, (col = new THREE.Color(hex)));
      const A = this.a.array, B = this.b.array, C = this.c.array, D = this.d.array, E = this.e.array;
      A[i] = x + r() * 0.06; A[i + 1] = y + r() * 0.04; A[i + 2] = z + r() * 0.06; A[i + 3] = this.time;
      B[i] = vx + r() * s.spread; B[i + 1] = vy + s.up * (0.6 + this.rand() * 0.8); B[i + 2] = vz + r() * s.spread; B[i + 3] = life;
      C[i] = col.r; C[i + 1] = col.g; C[i + 2] = col.b; C[i + 3] = s.add;
      D[i] = s.size * scale * (0.7 + this.rand() * 0.6); D[i + 1] = s.grow; D[i + 2] = s.grav; D[i + 3] = s.drag;
      E[i] = uv[0]; E[i + 1] = uv[1]; E[i + 2] = s.spin * (this.rand() < 0.5 ? -1 : 1); E[i + 3] = Math.min(0.99, s.alpha) + 2 * Math.round(s.flutter * 4);
      this.lastDeath = Math.max(this.lastDeath, this.time + life);
    }
    this.dirty = true;
  }
  private dirty = false;
  update(dt: number): void {
    this.time += dt; this.u.uNow.value = this.time; this.mesh.visible = this.time < this.lastDeath;
    if (this.dirty) { this.dirty = false; for (const t of [this.a, this.b, this.c, this.d, this.e]) t.needsUpdate = true; }
  }
  dispose(): void { this.mesh.removeFromParent(); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
