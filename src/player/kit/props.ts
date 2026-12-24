import * as THREE from 'three';
import { PAL, tint } from '@/shared/render';
import { ellipsoid, lathe, merge, paint, vertexMat } from './geo';
import { Spring } from './spring';

/** Things a right hand can hold. Built with the grip at the origin and "up" = +Y, then laid into the fist. */
export type PropId = 'stamp' | 'mallet' | 'blueprint' | 'plug' | 'letter';
const IDS: readonly PropId[] = ['stamp', 'mallet', 'blueprint', 'plug', 'letter'];

const geos = new Map<PropId, THREE.BufferGeometry>();
function build(id: PropId): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const wood = tint(PAL.wood, 0.12), dark = new THREE.Color(PAL.woodDark);
  if (id === 'stamp') {
    parts.push(paint(lathe([[0, -0.076], [0.05, -0.076], [0.052, -0.056], [0.02, -0.03], [0.0165, 0.0], [0.018, 0.034], [0, 0.036]], 0.014, 28), wood));
    parts.push(paint(ellipsoid(0.031, 0.027, 0.031, 0, 0.052, 0, 24), PAL.terracotta));
    parts.push(paint(lathe([[0, -0.082], [0.0545, -0.082], [0.0545, -0.072], [0.03, -0.07]], 0.003, 28), PAL.brass));
    parts.push(paint(lathe([[0, -0.096], [0.049, -0.096], [0.051, -0.08], [0, -0.08]], 0.005, 28), PAL.stampRed));
  } else if (id === 'mallet') {
    parts.push(paint(lathe([[0, -0.07], [0.017, -0.07], [0.0135, -0.02], [0.013, 0.13], [0, 0.132]], 0.006, 18), wood));
    const head = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(Math.PI / 2).translate(0, 0.142, 0);
    parts.push(paint(head(lathe([[0, -0.074], [0.036, -0.074], [0.047, -0.04], [0.049, 0], [0.047, 0.04], [0.036, 0.074], [0, 0.074]], 0.014, 26)), PAL.terracotta));
    for (const z of [-0.05, 0.05]) parts.push(paint(head(new THREE.TorusGeometry(0.0455, 0.0058, 10, 28).rotateX(Math.PI / 2).translate(0, z, 0)), PAL.gold));
    parts.push(paint(ellipsoid(0.02, 0.008, 0.02, 0, 0.191, 0), dark));
  } else if (id === 'blueprint' || id === 'letter') {
    const blue = id === 'blueprint', L = blue ? 0.155 : 0.1, r = blue ? 0.0235 : 0.021;
    const main = blue ? PAL.officeBlue : PAL.paper, inner = blue ? tint(PAL.officeBlue, 0.45) : tint(PAL.paper, -0.18);
    parts.push(paint(lathe([[r * 0.72, -L], [r, -L], [r, L], [r * 0.72, L]], 0.003, 26), main));
    // Open ends show the coiled paper.
    for (const s of [-1, 1]) {
      const end = lathe([[r * 0.8, 0], [r * 0.6, -0.02], [0, -0.022]], 0.004, 26);
      if (s < 0) end.rotateX(Math.PI);
      parts.push(paint(end.translate(0, s * L, 0), inner));
      parts.push(paint(new THREE.TorusGeometry(r * 0.42, 0.0022, 6, 22, 5).rotateX(Math.PI / 2).translate(0, s * (L - 0.012), 0), main));
    }
    parts.push(paint(new THREE.CylinderGeometry(r + 0.0012, r + 0.0012, L * 2 - 0.004, 26, 1, true, 0, 0.12), blue ? PAL.paper : PAL.concreteDark));
    for (const y of blue ? [-0.085, 0.085] : [0.058]) parts.push(paint(lathe([[r, y - 0.009], [r + 0.003, y - 0.009], [r + 0.003, y + 0.009], [r, y + 0.009]], 0.002, 26), PAL.stampRed));
  } else {
    // Plug: body along +Y, prongs at the top, cable hanging out of the fist.
    parts.push(paint(lathe([[0, -0.05], [0.013, -0.05], [0.017, -0.02], [0.021, 0.035], [0.037, 0.05], [0.038, 0.092], [0, 0.094]], 0.009, 26), PAL.gold));
    parts.push(paint(lathe([[0.03, 0.062], [0.0398, 0.063], [0.0398, 0.075], [0.03, 0.076]], 0.003, 26), PAL.officeBlueDark));
    for (const x of [-0.016, 0.016]) parts.push(paint(new THREE.CapsuleGeometry(0.0062, 0.035, 5, 12).translate(x, 0.112, 0), PAL.metal));
    const c = new THREE.CatmullRomCurve3([[0, -0.045, 0], [0, -0.08, 0.005], [0.01, -0.12, -0.012], [0.02, -0.16, -0.045], [0.0, -0.19, -0.1], [0.02, -0.26, -0.2]].map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    parts.push(paint(new THREE.TubeGeometry(c, 36, 0.0085, 10), PAL.rubber));
  }
  // A plug points where the fingers point; for everything else +Y becomes the thumb side (-X) of a right fist.
  if (id === 'plug') return merge(parts).rotateX(-Math.PI / 2).translate(0, -0.004, -0.03);
  return merge(parts).rotateZ(Math.PI / 2);
}

export class PropSet {
  current: PropId | null = null;
  private readonly meshes = new Map<PropId, THREE.Mesh>();
  private readonly pop = new Spring(0, 6, 0.45);
  private shown: PropId | null = null;
  constructor(private readonly hand: THREE.Group, private readonly shadow: boolean) {}

  update(dt: number): void {
    const want = this.current;
    if (want === null && this.shown === null) return;
    if (this.shown !== want) {
      // Old one shrinks away fast, then the new one pops in.
      const s = want === null || this.shown !== null ? this.pop.step(-0.4, dt * 1.6) : 0;
      if (s <= 0.12 || this.shown === null) {
        if (this.shown) this.meshes.get(this.shown)!.visible = false;
        this.shown = want; this.pop.reset(0.1);
      }
    } else this.pop.step(1, dt);
    if (this.shown) {
      const m = this.mesh(this.shown);
      m.visible = true; m.scale.setScalar(Math.max(0.05, this.pop.x));
    }
  }
  /** Vanishes at once, e.g. when a letter leaves the hand. */
  release(): void {
    if (this.shown) this.meshes.get(this.shown)!.visible = false;
    this.shown = null; this.pop.reset(0);
  }
  private mesh(id: PropId): THREE.Mesh {
    let m = this.meshes.get(id);
    if (!m) {
      let g = geos.get(id);
      if (!g) { g = build(id); geos.set(id, g); }
      m = new THREE.Mesh(g, vertexMat());
      m.name = `prop-${id}`; m.position.set(0, -0.031, -0.045);
      m.castShadow = this.shadow; m.receiveShadow = true;
      this.meshes.set(id, m); this.hand.add(m);
    }
    return m;
  }
}
/** Build all shared prop geometry up front to avoid a hitch on first use. */
export function warmProps(): void { for (const id of IDS) if (!geos.has(id)) geos.set(id, build(id)); }
