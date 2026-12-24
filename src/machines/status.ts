/** Floating status badges and in-world icon thumbnails. */
import * as THREE from 'three';
import type { MachineStatus } from '@/shared/types';
import { DECALS, atlasTexture, type DecalId } from './atlas';

export const STATUS_ICON: Partial<Record<MachineStatus, DecalId>> = { noInput: 'sNoInput', outputBlocked: 'sBlocked', noPower: 'sNoPower', noPeople: 'sNoPeople', jammed: 'sJammed' };
const N = 192;
export class StatusIcons {
  readonly mesh: THREE.Mesh; private n = 0;
  private g = new THREE.InstancedBufferGeometry();
  private p = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); private c = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  constructor() {
    this.g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]);
    this.p.setUsage(THREE.DynamicDrawUsage); this.c.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('aP', this.p); this.g.setAttribute('aC', this.c);
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uAtlas: { value: atlasTexture() } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP, aC; varying vec2 vT; varying float vA; void main(){ vec4 v = viewMatrix * vec4(aP.xyz, 1.0); float d = -v.z;
        float s = aP.w * clamp(d * 0.055, 0.55, 1.7); v.xy += position.xy * s; v.z += 0.4; gl_Position = projectionMatrix * v; vT = aC.xy + (position.xy + vec2(0.5, 0.0)) * vec2(${(DECALS.form[2] - DECALS.form[0]).toFixed(5)}); vA = aC.z * (1.0 - smoothstep(48.0, 70.0, d)); }`,
      fragmentShader: `uniform sampler2D uAtlas; varying vec2 vT; varying float vA; void main(){ vec4 k = texture2D(uAtlas, vT); if (k.a * vA < 0.01) discard; gl_FragColor = vec4(k.rgb / max(k.a, 0.01) * 1.25, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * k.a * vA, k.a * vA); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  begin(): void { this.n = 0; }
  add(icon: DecalId, x: number, y: number, z: number, size: number, alpha: number): void {
    if (this.n === N) return; const i = this.n++ * 4, u = DECALS[icon], P = this.p.array, C = this.c.array;
    P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = size; C[i] = u[0]; C[i + 1] = u[1]; C[i + 2] = alpha;
  }
  end(): void { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.p.needsUpdate = true; this.c.needsUpdate = true; } }
  dispose(): void { this.mesh.removeFromParent(); this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
