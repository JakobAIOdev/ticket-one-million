import * as THREE from 'three';
import type { Quality } from './types';

export interface RenderCtx {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  quality: Quality;
  /** Unit vector pointing from the ground to the sun. */
  sunDir: THREE.Vector3;
}

/** The only colours to use; derive shades with tint(). */
export const PAL = {
  skyTop: 0x9fb9cf, skyHorizon: 0xf3e2bd, fog: 0xecd9b2, sun: 0xffe0a6,
  concrete: 0xe6d7b8, concreteDark: 0xc4b08a, paving: 0xdcc9a0, pavingAlt: 0xd2bc90,
  terracotta: 0xc9714a, brass: 0xd9a63a, gold: 0xf5c02c,
  officeBlue: 0x2f5488, officeBlueDark: 0x1f3758, sage: 0x8fa876, leaf: 0x7fae3e, leafDark: 0x4f7d35,
  wood: 0x9a6236, woodDark: 0x6b4126, metal: 0x8d9298, rubber: 0x3d3a3a,
  paper: 0xfbf5e4, ink: 0x2b2a33, stampRed: 0xc8372d, water: 0x6fc0bd,
  skin: [0xf2c9a0, 0xe0a878, 0xb97a4e, 0x8a5636, 0x5f3a26],
  cloth: [0xc9714a, 0x2f5488, 0x8fa876, 0xd9a63a, 0x8a5a86, 0x4a9a96, 0xd98a8a, 0x6b4126, 0xefe3c4],
} as const;
export const PLAYER_COLORS = [0x3f7fd0, 0xd0503f, 0x55a84a, 0xe0a52a, 0x9a5cc0, 0x34aaa6, 0xe07aa8, 0x6d6f78] as const;

export function tint(hex: number, amount: number): THREE.Color {
  const c = new THREE.Color(hex);
  return amount >= 0 ? c.lerp(new THREE.Color(0xffffff), amount) : c.lerp(new THREE.Color(0x3a2618), -amount);
}

const cache = new Map<string, THREE.MeshStandardMaterial>();
/** Shared matte material per colour. Never mutate the result; clone it if you must. */
export function mat(hex: number, opts: { rough?: number; metal?: number; emissive?: number } = {}): THREE.MeshStandardMaterial {
  const key = `${hex}|${opts.rough ?? 0.82}|${opts.metal ?? 0}|${opts.emissive ?? 0}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness: opts.rough ?? 0.82, metalness: opts.metal ?? 0, emissive: hex, emissiveIntensity: opts.emissive ?? 0 });
    cache.set(key, m);
  }
  return m;
}
