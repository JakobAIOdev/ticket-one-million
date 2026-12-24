import * as THREE from 'three';
import type { Sim, WorldView } from '@/shared/types';
import type { RenderCtx } from '@/shared/render';
import { WORLD_UNIFORMS, noiseTexture, type Part } from './kit';
import { createLighting, type Lighting } from './lighting';
import { createSky } from './sky';
import { createOffice } from './office';
import { createGround } from './ground';
import { createScenery } from './scenery';
import { createSkyline } from './skyline';
import { createSigns } from './signs';
import { createZoneRopes } from './zoneRopes';
import { createClouds } from './clouds';
export { createComposer, configureRenderer, type Composer } from './post';

export interface WorldDeps { ctx: RenderCtx; sim: Sim; lighting: Lighting }
type Factory = (d: WorldDeps) => Part;
const PARTS: [string, Factory][] = [
  ['office', createOffice],
  ['ground', createGround],
  ['scenery', createScenery],
  ['skyline', createSkyline],
  ['signs', createSigns],
  ['ropes', createZoneRopes],
];

/** `opts.parts` limits what is built (dev pages only). */
export function createWorld(ctx: RenderCtx, sim: Sim, opts: { parts?: string[] } = {}): WorldView {
  WORLD_UNIFORMS.uNoise.value ??= noiseTexture();
  if (ctx.camera.far < 1500) { ctx.camera.far = 2000; ctx.camera.updateProjectionMatrix(); }
  const lighting = createLighting(ctx), deps: WorldDeps = { ctx, sim, lighting };
  const parts: Part[] = [createSky(ctx), createClouds(ctx)];
  for (const [name, make] of PARTS) if (!opts.parts || opts.parts.includes(name)) parts.push(make(deps));
  for (const p of parts) ctx.scene.add(p.group);
  const cam = new THREE.Vector3(), pos = { x: 0, z: 0 };
  return {
    update(dt) { WORLD_UNIFORMS.uTime.value += dt; cam.copy(ctx.camera.position); lighting.update(dt); for (const p of parts) p.update?.(dt, cam); },
    groundHeight(x, z) { for (const p of parts) { const h = p.height?.(x, z); if (h != null) return h; } return 0; },
    collide(x, z, radius) { pos.x = x; pos.z = z; for (const p of parts) p.collide?.(pos, radius); return { x: pos.x, z: pos.z }; },
    dispose() { for (const p of parts) { ctx.scene.remove(p.group); p.dispose?.(); } lighting.dispose(); },
  };
}
