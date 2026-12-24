/** Little stars, puffs and paper confetti around the crowd: one instanced draw, fixed pool, nothing drawn when idle. */
import * as THREE from 'three';
import { PAL } from '@/shared/render';

const MAX = 256;
export type FxKind = 'star' | 'puff' | 'paper';
const PAPER = [PAL.paper, PAL.terracotta, PAL.brass, PAL.sage, PAL.officeBlue, PAL.stampRed].map((c) => new THREE.Color(c)), GOLD = new THREE.Color(PAL.gold), DUST = new THREE.Color(PAL.paper);
export function createFx(scene: THREE.Scene, rand: () => number) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const A = mk(4), B = mk(4), C = mk(3); g.setAttribute('aA', A); g.setAttribute('aB', B); g.setAttribute('aC', C); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `attribute vec4 aA, aB; attribute vec3 aC; varying vec2 vQ; varying vec4 vC; varying float vK;
      void main() { float c = cos(aB.x), s = sin(aB.x); vec2 q = position.xy; vQ = q; vK = aB.y; vC = vec4(aC, aB.z); if (aB.y > 1.5) q *= vec2(1.0, 0.65 * cos(aB.w)); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
        vec4 mv = viewMatrix * vec4(aA.xyz, 1.0); mv.xy += q * aA.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vQ; varying vec4 vC; varying float vK;
      void main() { float a; vec3 c = vC.rgb; vec2 q = abs(vQ);
        if (vK < 0.5) { float d = pow(q.x, 0.5) + pow(q.y, 0.5); a = 1.0 - smoothstep(0.86, 1.0, d); c *= 1.6 + 1.5 * (1.0 - smoothstep(0.0, 0.5, d)); }
        else if (vK < 1.5) { a = (1.0 - smoothstep(0.35, 1.0, length(vQ))) * 0.8; c *= 0.85 + 0.25 * vQ.y; }
        else a = 1.0;
        if (a * vC.a < 0.01) discard; gl_FragColor = vec4(c, a * vC.a); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'crowdFx'; mesh.visible = false; scene.add(mesh);
  const px = new Float32Array(MAX), py = new Float32Array(MAX), pz = new Float32Array(MAX), vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX), t = new Float32Array(MAX), life = new Float32Array(MAX), size = new Float32Array(MAX), rot = new Float32Array(MAX), kind = new Uint8Array(MAX), col = new Float32Array(MAX * 3);
  let next = 0;
  return {
    burst(k: FxKind, x: number, y: number, z: number, n: number, spread = 1): void {
      for (let j = 0; j < n; j++) {
        const i = next; next = (next + 1) % MAX; const a = rand() * 6.283, r = Math.sqrt(rand()) * spread;
        px[i] = x + Math.cos(a) * 0.2 * spread; py[i] = y + (rand() - 0.5) * 0.5; pz[i] = z + Math.sin(a) * 0.2 * spread; t[i] = 0; rot[i] = rand() * 6.283;
        const c = k === 'star' ? GOLD : k === 'puff' ? DUST : PAPER[Math.floor(rand() * PAPER.length)]!; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        const s = k === 'star' ? 1.3 : k === 'puff' ? 1.1 : 1.7; vx[i] = Math.cos(a) * r * s; vz[i] = Math.sin(a) * r * s; vy[i] = k === 'puff' ? 0.5 + rand() * 0.6 : k === 'star' ? 1 + rand() * 1.4 : 2.4 + rand() * 1.8;
        life[i] = k === 'puff' ? 0.5 + rand() * 0.25 : k === 'star' ? 0.8 + rand() * 0.6 : 1.2 + rand() * 0.7; size[i] = k === 'puff' ? 0.16 + rand() * 0.12 : k === 'star' ? 0.07 + rand() * 0.08 : 0.035 + rand() * 0.025; kind[i] = k === 'star' ? 0 : k === 'puff' ? 1 : 2;
      }
    },
    update(dt: number): void {
      let n = 0; const a = A.array, b = B.array, c = C.array;
      for (let i = 0; i < MAX; i++) {
        if (life[i]! <= 0) continue; t[i]! += dt; const k = t[i]! / life[i]!; if (k >= 1) { life[i] = 0; continue; }
        const pk = kind[i]!, drag = Math.exp(-(pk === 1 ? 4 : 1.8) * dt); vx[i]! *= drag; vz[i]! *= drag; vy[i] = vy[i]! * drag - (pk === 2 ? 4.2 : pk === 0 ? 1.2 : -0.3) * dt;
        px[i]! += vx[i]! * dt; py[i]! += vy[i]! * dt; pz[i]! += vz[i]! * dt; rot[i]! += (pk === 0 ? 1.2 : 2.5) * dt;
        const grow = pk === 1 ? 0.6 + 1.1 * Math.sqrt(k) : Math.min(1, k * 8) * (pk === 0 ? 0.75 + 0.25 * Math.sin(t[i]! * 22) : 1), o = n * 4;
        a[o] = px[i]!; a[o + 1] = py[i]!; a[o + 2] = pz[i]!; a[o + 3] = size[i]! * grow; b[o] = rot[i]!; b[o + 1] = pk; b[o + 2] = 1 - k * k * k; b[o + 3] = t[i]! * 9 + i;
        c[n * 3] = col[i * 3]!; c[n * 3 + 1] = col[i * 3 + 1]!; c[n * 3 + 2] = col[i * 3 + 2]!; n++;
      }
      g.instanceCount = n; mesh.visible = n > 0; if (n) A.needsUpdate = B.needsUpdate = C.needsUpdate = true;
    },
    dispose(): void { scene.remove(mesh); g.dispose(); m.dispose(); },
  };
}
export type Fx = ReturnType<typeof createFx>;
