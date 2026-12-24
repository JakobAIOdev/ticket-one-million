import type * as THREE from 'three';
import type { EmoteId, Item, PlayerView } from '@/shared/types';

/** Internal contract of team "Spieler & Netz": hands, carried stack and first-person view model. */

export type HandPose = 'open' | 'relaxed' | 'grip' | 'fist' | 'point' | 'flat' | 'thumb';

/** A single cartoon hand, detached from any body. Fingers point to -Z, palm down, origin in the palm, about 0.2 m long. */
export interface Hand {
  readonly group: THREE.Group;
  /** Blends smoothly towards the pose; call update every frame. */
  setPose(p: HandPose): void;
  update(dt: number): void;
  dispose(): void;
}

/** Carried items as a wobbling pile. Origin = bottom centre of the pile, grows along +Y. */
export interface CarryStack {
  readonly group: THREE.Group;
  /** Cheap when nothing changed. Tall stacks are compressed so they never exceed maxHeight metres. */
  setItems(items: readonly Item[]): void;
  /** ax/az: acceleration in the parent's local space; drives a springy wobble with overshoot. */
  update(dt: number, ax: number, az: number): void;
  readonly height: number;
  dispose(): void;
}

export type HandAction = 'grab' | 'put' | 'throw' | 'shove' | 'stampOk' | 'stampPerfect' | 'stampMiss' | 'build' | 'demolish' | 'link' | 'press' | EmoteId;

export interface ViewModelInput {
  items: readonly Item[];
  /** Velocity in camera-yaw space, m/s. x right, z back. */
  vx: number; vz: number; vy: number;
  grounded: boolean;
  /** Radians per second, for sway. */
  yawRate: number; pitchRate: number;
  /** 0..2PI running phase of the walk cycle and its strength 0..1. */
  stepPhase: number; stepAmp: number;
  mode: PlayerView['mode'];
  ring: { t: number; window: number } | null;
  /** 0..1 while the throw button is held, else null. */
  aim: number | null;
  reducedMotion: boolean;
}

/** First-person hands. The group is added to the camera by the controller. */
export interface ViewModel {
  readonly group: THREE.Group;
  play(a: HandAction): void;
  update(dt: number, i: ViewModelInput): void;
  /** World position where a thrown item leaves the hand. */
  muzzle(out: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}
