/** Internal contract between the crowd renderer (index.ts) and the speech bubbles (bubbles.ts). */
export interface BubbleSource {
  /** Fills out with up to n visible people near (x,z) within r, head position in world metres; returns the count. */
  nearby(x: number, z: number, r: number, n: number, out: { id: number; x: number; y: number; z: number }[]): number;
  /** Current head position of a person, false when gone. */
  head(id: number, out: { x: number; y: number; z: number }): boolean;
}
