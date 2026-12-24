/** The arrow that hovers over a place worth going to: red for the objective, brass for an event. */
import * as THREE from 'three';
import { PAL } from '@/shared/render';

const NEAR = 3.2;
/** Grows with the distance, so that it can still be found across the plaza, and leaves when the player has arrived. */
export function beaconScale(distance: number): number { return distance < NEAR ? 0 : Math.min(1, (distance - NEAR) / 1.2) * Math.min(3.2, Math.max(1, distance / 14)); }

export function createBeacon(scene: THREE.Scene, color: number) {
  const outline: [number, number][] = [[-0.17, 0.62], [0.17, 0.62], [0.17, 0.2], [0.42, 0.2], [0, -0.32], [-0.42, 0.2], [-0.17, 0.2]];
  const shape = (grow: number) => new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x * (1 + grow), (y - 0.15) * (1 + grow) + 0.15)));
  const front = new THREE.ExtrudeGeometry(shape(0), { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).translate(0, 0, -0.06);
  const back = new THREE.ExtrudeGeometry(shape(0.3), { depth: 0.04, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 2 }).translate(0, 0, -0.02);
  const red = new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: 0.35 });
  const cream = new THREE.MeshStandardMaterial({ color: PAL.paper, roughness: 0.8, emissive: PAL.paper, emissiveIntensity: 0.25 });
  const group = new THREE.Group(); group.add(new THREE.Mesh(front, red), new THREE.Mesh(back, cream)); group.visible = false; scene.add(group);
  let time = 0, size = 0;
  return {
    update(dt: number, at: { x: number; z: number } | null, y: number, from: { x: number; z: number }, yaw: number, calm: boolean): void {
      time += dt;
      const want = at ? beaconScale(Math.hypot(at.x - from.x, at.z - from.z)) : 0;
      if (at) group.position.set(at.x, 0, at.z);
      size += (want - size) * (1 - Math.exp(-10 * dt));
      group.visible = size > 0.03; if (!group.visible) return;
      group.position.y = y + size * 0.4 + (calm ? 0 : Math.sin(time * 3.2) * 0.13 * size);
      group.rotation.y = yaw + (calm ? 0 : Math.sin(time * 1.6) * 0.35); group.scale.setScalar(size);
    },
    dispose(): void { group.removeFromParent(); front.dispose(); back.dispose(); red.dispose(); cream.dispose(); },
  };
}
