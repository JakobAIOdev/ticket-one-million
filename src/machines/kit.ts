/**
 * Modelling kit. Every machine is ONE merged geometry, drawn instanced with one shared material, so models are
 * written as a function that places primitives and returns an animation function.
 *
 *   export const myModel: ModelFn = (k) => {
 *     k.base();                                              // coherent plinth
 *     k.box(0, .12, 0, 1.6, 1, 1.6, PAL.concrete);           // x, BOTTOM y, z, width, height, depth, colour
 *     const drum = k.part([0, 1.3, 0], () => k.cyl(0, 1.3, 0, .4, 1.2, PAL.brass, { axis: 'x' }));
 *     k.lvl(3, 5, () => k.ball(0, 2, 0, .1, 'trim'));        // only visible at levels 3..5
 *     return (a) => { drum.rx = a.t * 4; if (a.hit(.5)) a.emit('steam', 0, 2, 0, 3); };
 *   };
 *
 * Space: metres, model centre of the footprint at x=z=0, ground y=0, modelled for dir 0: -Z is north (goods leave),
 * +Z is south (goods enter), +X east. A w*h footprint spans [-w, w] x [-h, h] (CELL = 2 m).
 * All coordinates are MODEL space, also inside parts; a part only adds a pivot for its animation.
 */
import * as THREE from 'three';
import { STEP } from '@/shared/grid';
import { PAL } from '@/shared/render';
import type { MachineDef, MachineStatus } from '@/shared/types';
import { HAND_REST, createHandGeometry, createPersonGeometry, randomLook, type PersonLod, type PersonLook } from '@/crowd/person';
import { DECALS, type DecalId } from './atlas';
import type { ParticleKind } from './fx';

export type V3 = [number, number, number];
/** 'trim' takes its colour from the machine level: wood, blue enamel, steel, brass, gold. */
export type Colour = number | 'trim' | THREE.Color;
export const SURF = {
  paint: 0, concrete: 1, wood: 2, metal: 3, brass: 4, paper: 5, conveyor: 6, fabric: 7,
  glow: 8, lamp: 9, rubber: 10, glass: 11, decal: 12, skin: 13,
} as const;
export type Surf = keyof typeof SURF;
export interface PrimOpt {
  /** Rotation in radians (XYZ) around the primitive's own centre. */
  rot?: V3;
  /** Overrides the surface that is otherwise derived from the colour. */
  surf?: Surf;
}
export interface BoxOpt extends PrimOpt {
  /** Bevel size; 0 = hard box (12 instead of 44 triangles, use for tiny things). */
  r?: number;
  /** Scale of the top face in x and z, for tapered shapes. */
  taper?: [number, number];
}
export interface CylOpt extends PrimOpt {
  /** 'y' (default): y is the BOTTOM. 'x' / 'z': (x, y, z) is the CENTRE. */
  axis?: 'x' | 'y' | 'z';
  r2?: number; // radius at the top
  seg?: number;
  bevel?: number;
}

/** Animated group. The framework resets all fields before every animate call. Offsets in metres, angles in radians. */
export class Part {
  x = 0; y = 0; z = 0; rx = 0; ry = 0; rz = 0; sx = 1; sy = 1; sz = 1;
  readonly index: number; readonly px: number; readonly py: number; readonly pz: number; readonly parent: Part | null;
  constructor(index: number, px: number, py: number, pz: number, parent: Part | null) { this.index = index; this.px = px; this.py = py; this.pz = pz; this.parent = parent; }
  reset(): void { this.x = this.y = this.z = this.rx = this.ry = this.rz = 0; this.sx = this.sy = this.sz = 1; }
  /** Uniform scale; 0 hides the part. */
  set s(v: number) { this.sx = this.sy = this.sz = v; }
}

export interface Anim {
  /** Seconds this machine has been working (stands still when it stops, eases in and out). */
  t: number;
  /** Wall clock, for idle motion that never stops. */
  time: number;
  dt: number;
  /** Visual cycle 0..1, follows the sim's progress; very fast machines are slowed to a readable 0.45 s loop. */
  p: number;
  /** 0..1 smoothed: is it working? */
  run: number;
  status: MachineStatus;
  level: number;
  /** 0..1, constant per machine: use it to desynchronise. */
  seed: number;
  /** Buffer fill 0..1. */
  fillIn: number; fillOut: number;
  /** Jumps to 1 when the machine produced / served something, decays to 0 within ~0.4 s. */
  pulse: number;
  /** True in the one frame in which p passes this value. */
  hit(at: number): boolean;
  /** Particles from a point in model space; v = initial velocity in model space (m/s). */
  emit(kind: ParticleKind, x: number, y: number, z: number, n?: number, vx?: number, vy?: number, vz?: number): void;
  /** True on average `perSecond` times per second (only for effects). */
  chance(perSecond: number): boolean;
  /** Four floats of per-machine memory, start at 0. */
  mem: Float32Array;
}
export type AnimateFn = (a: Anim) => void;
export type ModelFn = (k: Kit, def: MachineDef) => AnimateFn | void;

/** Where buffered goods are displayed. Item i sits at (x, y, z) + i * step. */
export interface Slot { kind: 'in' | 'out'; x: number; y: number; z: number; yaw: number; max: number; dx: number; dy: number; dz: number }
export interface PersonParts { body: Part; handL: Part; handR: Part }
export interface PersonOpt {
  ry?: number; scale?: number; seed?: number; parent?: Part;
  /** high = 2,500 triangles (default), mid = 500: use mid for groups or far-off figures. */
  detail?: PersonLod;
  /** Any field of the crowd's PersonLook: hat, hair, cloth, trim, skin, outfit, glasses, ... */
  look?: Partial<PersonLook>;
}

export interface ModelData {
  geometry: THREE.BufferGeometry;
  parts: Part[]; // parts[0] is static
  animate: AnimateFn | null;
  slots: Slot[];
  height: number;
  tris: number;
  /** Index range [start, count] of the detailed version and of the simplified far version. */
  near: [number, number]; far: [number, number];
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _n = new THREE.Vector3();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _n3 = new THREE.Matrix3(), _c = new THREE.Color(), _vc = new THREE.Color();
interface Occ { inv: THREE.Matrix4; hx: number; hy: number; hz: number }
interface Ring { r: number; y: number; nr: number; ny: number; v: number }

/** Primitives smaller than this (metres) vanish in the far version. */
const FAR_SIZE = 0.5;
/** Height of every belt surface; goods lie on it. */
export const BELT_TOP = 0.42;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Smooth 0..1 while x runs from a to b. */
export const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** 0 -> 1 -> 0: rises over [a, b], falls over [c, d]. */
export const bump = (a: number, b: number, c: number, d: number, x: number) => smooth(a, b, x) * (1 - smooth(c, d, x));
/** Hammer curve: slow lift until `at`, slams down, small bounce. Returns height 0..1. */
export const slam = (p: number, at = 0.6) => {
  if (p < at) { const t = p / at; return t * t * (3 - 2 * t); }
  const t = (p - at) / (1 - at);
  if (t < 0.18) { const q = t / 0.18; return 1 - q * q; }
  return Math.max(0, Math.sin((t - 0.18) * 7.5)) * 0.12 * (1 - t);
};

function surfOf(c: Colour): Surf {
  switch (c) {
    case PAL.concrete: case PAL.concreteDark: case PAL.paving: case PAL.pavingAlt: return 'concrete';
    case PAL.wood: case PAL.woodDark: return 'wood';
    case PAL.metal: return 'metal';
    case PAL.brass: case PAL.gold: return 'brass';
    case PAL.paper: return 'paper';
    case PAL.rubber: return 'rubber';
    default: return 'paint';
  }
}
function segs(r: number): number { return r < 0.05 ? 6 : r < 0.12 ? 8 : r < 0.3 ? 12 : r < 0.6 ? 16 : r < 1 ? 20 : 28; }

export class Kit {
  readonly parts: Part[] = [new Part(0, 0, 0, 0, null)];
  readonly slots: Slot[] = [];
  /** Height used for picking and the status icon; defaults to the static bounds. */
  pickHeight = 0;
  /** Set to false when the model draws its own openings at the ports. */
  autoPorts = true;
  readonly def: MachineDef;
  private pos: number[] = []; private nor: number[] = []; private uvs: number[] = []; private col: number[] = []; private dat: number[] = [];
  private idx: number[] = [];
  private occ: Occ[] = [];
  /** First index of every primitive and whether it is for near (1), far (2) or both (0). */
  private prims: { at: number; lod: number }[] = []; private lod = 0;
  private part_ = 0; private mask = 255; private seed = 7; private jitter = 1;
  constructor(def: MachineDef) { this.def = def; }

  // ---------- structure ----------
  /** Everything drawn in fn belongs to an animated part that turns around `pivot` (model space). */
  part(pivot: V3, fn: () => void, parent: Part | null = null): Part {
    const p = new Part(this.parts.length, pivot[0], pivot[1], pivot[2], parent);
    this.parts.push(p); this.into(p, fn);
    return p;
  }
  /** Draw more geometry into an existing part. */
  into(p: Part, fn: () => void): void { const old = this.part_; this.part_ = p.index; fn(); this.part_ = old; }
  /** Geometry only visible from level min to max. */
  lvl(min: number, max: number, fn: () => void): void {
    let m = 0; for (let i = min; i <= max; i++) m |= 1 << (i - 1);
    this.masked(m, fn);
  }
  /** Raw visibility bits (belts use them for their variants). */
  masked(m: number, fn: () => void): void { const old = this.mask; this.mask = m & old; fn(); this.mask = old; }
  slot(kind: 'in' | 'out', x: number, y: number, z: number, max: number, o: { yaw?: number; dx?: number; dy?: number; dz?: number } = {}): void {
    this.slots.push({ kind, x, y, z, yaw: o.yaw ?? 0, max, dx: o.dx ?? 0, dy: o.dy ?? 0.15, dz: o.dz ?? 0 });
  }

  /**
   * Turns everything drawn so far by 180 degrees (for counters modelled facing south whose visitors stand in the north)
   * and wraps the animation accordingly. Draw what must stay put (lamp, plaque) inside `rest`.
   */
  faceNorth(fn: AnimateFn, rest: () => void): AnimateFn {
    const turn = new THREE.Matrix4().makeRotationY(Math.PI);
    for (const l of [this.pos, this.nor]) for (let i = 0; i < l.length; i += 3) { l[i] = -l[i]!; l[i + 2] = -l[i + 2]!; }
    for (const o of this.occ) o.inv.multiply(turn);
    for (const p of this.parts as { px: number; pz: number }[]) { p.px = -p.px; p.pz = -p.pz; }
    for (const q of this.slots) { q.x = -q.x; q.z = -q.z; q.dx = -q.dx; q.dz = -q.dz; q.yaw += Math.PI; }
    const parts = this.parts.slice(1); rest();
    return (a) => { fn(a); for (let i = 0; i < parts.length; i++) { const p = parts[i]!; p.x = -p.x; p.z = -p.z; p.rx = -p.rx; p.rz = -p.rz; } };
  }

  // ---------- primitives ----------
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Colour, o: BoxOpt = {}): void {
    const min = Math.min(w, h, d), r = Math.min(o.r ?? Math.min(0.07, min * 0.28), min * 0.49);
    this.xf(x, y + h / 2, z, o.rot);
    const H: V3 = [w / 2, h / 2, d / 2], long = w >= h && w >= d ? 0 : d >= h ? 2 : 1;
    const [tx, tz] = o.taper ?? [1, 1], base = this.count(), ou = this.rnd() * 3, ov = this.rnd() * 3;
    for (let c = 0; c < 8; c++) {
      const s: V3 = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
      for (let a = 0; a < 3; a++) {
        const q: V3 = [0, 0, 0];
        for (let i = 0; i < 3; i++) q[i] = s[i]! * (H[i]! - (i === a ? 0 : r));
        const ua = a === long ? (long === 0 ? 2 : 0) : long, va = 3 - a - ua;
        const u = q[ua]! + ou, v = q[va]! + ov;
        if (s[1] > 0) { q[0] *= tx; q[2] *= tz; }
        this.vert(q[0], q[1], q[2], a === 0 ? s[0] : 0, a === 1 ? s[1] : 0, a === 2 ? s[2] : 0, u, v, color, o.surf);
      }
    }
    // Convex around the centre: orient every triangle outwards.
    const P = this.pos, cx = x, cy = y + h / 2, cz = z;
    const tri = (a: number, b: number, c: number) => {
      const ax = P[a * 3]!, ay = P[a * 3 + 1]!, az = P[a * 3 + 2]!;
      const ux = P[b * 3]! - ax, uy = P[b * 3 + 1]! - ay, uz = P[b * 3 + 2]! - az, vx = P[c * 3]! - ax, vy = P[c * 3 + 1]! - ay, vz = P[c * 3 + 2]! - az;
      const d = (uy * vz - uz * vy) * (ax - cx) + (uz * vx - ux * vz) * (ay - cy) + (ux * vy - uy * vx) * (az - cz);
      if (d >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
    };
    const V = (c: number, a: number) => base + c * 3 + a;
    for (let a = 0; a < 3; a++) {
      const b1 = 1 << ((a + 1) % 3), b2 = 1 << ((a + 2) % 3);
      for (const f of [0, 1 << a]) { tri(V(f, a), V(f | b1, a), V(f | b1 | b2, a)); tri(V(f, a), V(f | b1 | b2, a), V(f | b2, a)); }
      if (r > 0) for (let e = 0; e < 4; e++) { // bevels along axis a
        const c0 = (e & 1 ? b1 : 0) | (e & 2 ? b2 : 0), c1 = c0 | (1 << a), f1 = (a + 1) % 3, f2 = (a + 2) % 3;
        tri(V(c0, f1), V(c1, f1), V(c1, f2)); tri(V(c0, f1), V(c1, f2), V(c0, f2));
      }
    }
    if (r > 0) for (let c = 0; c < 8; c++) tri(V(c, 0), V(c, 1), V(c, 2));
    this.addOcc(w / 2, h / 2, d / 2);
    if (r === 0 || !this.twin(Math.hypot(w, h, d))) return;
    // far twin: hard box, 12 triangles
    const fb = this.count();
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const v: V3 = [0, 0, 0], i = (a + 1) % 3, j = (a + 2) % 3; v[a] = s * H[a]!; v[i] = p * H[i]!; v[j] = q * H[j]!; const y1 = v[1] > 0;
      this.vert(v[0] * (y1 ? tx : 1), v[1], v[2] * (y1 ? tz : 1), a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0, v[i]! + ou, v[j]! + ov, color, o.surf);
    }
    for (let f = 0; f < 6; f++) { const t = fb + f * 4; tri(t, t + 1, t + 2); tri(t, t + 2, t + 3); }
  }

  cyl(x: number, y: number, z: number, r: number, h: number, color: Colour, o: CylOpt = {}): void {
    const r2 = o.r2 ?? r, axis = o.axis ?? 'y', R = Math.max(r, r2);
    const b = Math.min(o.bevel ?? (R > 0.06 ? Math.min(0.05, R * 0.25, h * 0.25) : 0), h * 0.49);
    this.xf(x, axis === 'y' ? y + h / 2 : y, z, o.rot, axis);
    const y0 = -h / 2, y1 = h / 2, sl = Math.hypot(h, r - r2) || 1, nr = h / sl, ny = (r - r2) / sl;
    const rings: Ring[] = [];
    if (r > 0) rings.push({ r: 0, y: y0, nr: 0, ny: -1, v: 0 }, { r: Math.max(0, r - b), y: y0, nr: 0, ny: -1, v: r });
    rings.push({ r, y: y0 + b, nr, ny, v: 0 }, { r: r2, y: y1 - b, nr, ny, v: h });
    if (r2 > 0) rings.push({ r: Math.max(0, r2 - b), y: y1, nr: 0, ny: 1, v: r2 }, { r: 0, y: y1, nr: 0, ny: 1, v: 0 });
    const far: Ring[] = []; // far twin without bevels
    if (r > 0) far.push({ r: 0, y: y0, nr: 0, ny: -1, v: 0 }, { r, y: y0, nr: 0, ny: -1, v: r }); far.push({ r, y: y0, nr, ny, v: 0 }, { r: r2, y: y1, nr, ny, v: h }); if (r2 > 0) far.push({ r: r2, y: y1, nr: 0, ny: 1, v: r2 }, { r: 0, y: y1, nr: 0, ny: 1, v: 0 });
    this.rev(rings, o.seg ?? segs(R), 0, Math.PI * 2, color, o.surf, Math.hypot(R * 2, h), far);
    this.addOcc(R * 0.86, h / 2, R * 0.86);
  }
  /** Surface of revolution around Y; profile = [radius, height above y] from bottom to top. arc/start sweep only a sector (open ends). */
  lathe(x: number, y: number, z: number, profile: [number, number][], color: Colour, o: PrimOpt & { seg?: number; axis?: 'x' | 'y' | 'z'; start?: number; arc?: number } = {}): void {
    this.xf(x, y, z, o.rot, o.axis);
    const rings: Ring[] = []; let v = 0, R = 0, top = 0;
    const nrm = (i: number): [number, number] => { const a = profile[i]!, b = profile[i + 1]!; const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
    for (let i = 0; i < profile.length; i++) {
      const [r, py] = profile[i]!; R = Math.max(R, r); top = Math.max(top, py);
      if (i) v += Math.hypot(r - profile[i - 1]![0], py - profile[i - 1]![1]);
      const a = i ? nrm(i - 1) : null, b = i < profile.length - 1 ? nrm(i) : null;
      if (a && b && a[0] * b[0] + a[1] * b[1] < 0.6) rings.push({ r, y: py, nr: a[0], ny: a[1], v }, { r, y: py, nr: b[0], ny: b[1], v });
      else { const nr = (a?.[0] ?? 0) + (b?.[0] ?? 0), ny = (a?.[1] ?? 0) + (b?.[1] ?? 0), l = Math.hypot(nr, ny) || 1; rings.push({ r, y: py, nr: nr / l, ny: ny / l, v }); }
    }
    this.rev(rings, o.seg ?? segs(R), o.start ?? 0, o.arc ?? Math.PI * 2, color, o.surf, Math.hypot(R * 2, top), rings);
    if (!o.arc) { _m.multiply(new THREE.Matrix4().makeTranslation(0, top / 2, 0)); this.addOcc(R * 0.7, top / 2, R * 0.7); }
  }
  /** Ellipsoid; (x, y, z) is the CENTRE. scale stretches it per axis. */
  ball(x: number, y: number, z: number, r: number, color: Colour, o: PrimOpt & { scale?: V3; seg?: number } = {}): void {
    const sc = o.scale ?? [1, 1, 1], seg = o.seg ?? segs(r), lat = Math.max(4, Math.round(seg * 0.55));
    this.xf(x, y, z, o.rot, 'y', sc);
    const rings: Ring[] = [];
    for (let i = 0; i <= lat; i++) { const a = -Math.PI / 2 + (i / lat) * Math.PI, c = i === 0 || i === lat ? 0 : Math.cos(a); rings.push({ r: c * r, y: Math.sin(a) * r, nr: c, ny: Math.sin(a), v: (i / lat) * r * 3 }); }
    this.rev(rings, seg, 0, Math.PI * 2, color, o.surf, r * 2 * Math.max(...sc), rings.filter((_, i) => i % 2 === 0 || i === lat));
    _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    this.addOcc(r * 0.75 * sc[0], r * 0.75 * sc[1], r * 0.75 * sc[2]);
  }
  /** Torus around `axis` (default y), centre at (x, y, z); arc in radians. */
  ring(x: number, y: number, z: number, R: number, r: number, color: Colour, o: PrimOpt & { axis?: 'x' | 'y' | 'z'; arc?: number; start?: number; seg?: number; tube?: number } = {}): void {
    this.xf(x, y, z, o.rot, o.axis);
    const n = o.tube ?? (r < 0.05 ? 5 : 8), rings: Ring[] = [], arc = o.arc ?? Math.PI * 2;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; rings.push({ r: R + Math.cos(a) * r, y: Math.sin(a) * r, nr: Math.cos(a), ny: Math.sin(a), v: (i / n) * r * 6 }); }
    this.rev(rings, o.seg ?? Math.max(4, Math.round((segs(R) * 1.3 * arc) / (Math.PI * 2))), o.start ?? 0, arc, color, o.surf, R * 2, [0, 1, 2, 3].map((i) => rings[Math.round((i / 3) * n)]!));
  }
  /** Round pipe through points (smoothed unless straight). */
  pipe(points: V3[], r: number, color: Colour, o: { surf?: Surf; seg?: number; straight?: boolean; steps?: number } = {}): void {
    const pts = points.map((p) => new THREE.Vector3(...p));
    let curve: THREE.Curve<THREE.Vector3>;
    if (o.straight || pts.length === 2) { const cp = new THREE.CurvePath<THREE.Vector3>(); for (let i = 1; i < pts.length; i++) cp.add(new THREE.LineCurve3(pts[i - 1]!, pts[i]!)); curve = cp; }
    else curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.geo(new THREE.TubeGeometry(curve, o.steps ?? (pts.length === 2 ? 1 : (pts.length - 1) * 5), r, o.seg ?? (r < 0.05 ? 5 : 8), false), 0, 0, 0, color, { surf: o.surf });
  }
  /** Bevelled plate cut from a 2D outline (x right, y up), centred at (x, y, z), thickness along z. */
  plate(x: number, y: number, z: number, outline: [number, number][], thick: number, color: Colour, o: PrimOpt & { bevel?: number } = {}): void {
    const b = o.bevel ?? Math.min(0.03, thick * 0.3), s = new THREE.Shape(outline.map(([a, c]) => new THREE.Vector2(a, c)));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, thick - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, -(thick - 2 * b) / 2);
    this.geo(g, x, y, z, color, o);
  }
  gear(x: number, y: number, z: number, r: number, thick: number, teeth: number, color: Colour, o: PrimOpt & { axis?: 'x' | 'y' | 'z' } = {}): void {
    const pts: [number, number][] = [];
    for (let i = 0; i < teeth; i++) for (const [f, q] of [[-0.3, 0.82], [-0.18, 1], [0.18, 1], [0.3, 0.82]] as const) { const a = ((i + f) / teeth) * Math.PI * 2; pts.push([Math.cos(a) * r * q, Math.sin(a) * r * q]); }
    const rot: V3 = o.axis === 'x' ? [0, Math.PI / 2, 0] : o.axis === 'y' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    this.plate(x, y, z, pts, thick, color, { rot: o.rot ?? rot, surf: o.surf });
  }
  /** Picture from the atlas on a flat quad facing +Z before rotation; the colour is the background. */
  decal(id: DecalId, x: number, y: number, z: number, w: number, h: number, color: Colour, o: { rot?: V3 } = {}): void {
    this.xf(x, y, z, o.rot);
    const [u0, v0, u1, v1] = DECALS[id], b = this.count();
    this.vert(-w / 2, -h / 2, 0, 0, 0, 1, u0, v0, color, 'decal'); this.vert(w / 2, -h / 2, 0, 0, 0, 1, u1, v0, color, 'decal');
    this.vert(w / 2, h / 2, 0, 0, 0, 1, u1, v1, color, 'decal'); this.vert(-w / 2, h / 2, 0, 0, 0, 1, u0, v1, color, 'decal');
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** Raw belt-surface quads: corners a, b, c, d counter-clockwise from above; uv.v runs along the travel direction in metres. */
  beltQuad(p: [V3, V3, V3, V3], uv: [number, number][]): void {
    this.prims.push({ at: this.idx.length, lod: this.lod }); _m.identity(); _n3.identity(); const b = this.count();
    p.forEach((q, i) => this.vert(q[0], q[1], q[2], 0, 1, 0, uv[i]![0], uv[i]![1], PAL.rubber, 'conveyor'));
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** Any three.js geometry, indexed or not; a 'color' attribute wins over the colour. */
  geo(g: THREE.BufferGeometry, x: number, y: number, z: number, color: Colour, o: PrimOpt & { scale?: V3 } = {}): void {
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    this.xf(x, y, z, o.rot, 'y', o.scale);
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv'), vc = g.getAttribute('color'), b = this.count();
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, vc ? _vc.setRGB(vc.getX(i), vc.getY(i), vc.getZ(i)) : color, o.surf);
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(b + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(b + i);
    g.dispose();
  }

  // ---------- coherent building blocks ----------
  /** Standard bevelled plinth, slightly smaller than the footprint. */
  base(color: Colour = PAL.concreteDark, h = 0.14, inset = 0.1): void {
    this.box(0, 0, 0, this.def.w * 2 - inset * 2, h, this.def.h * 2 - inset * 2, color, { r: 0.05 });
  }
  /** Flat paper sheet with its bottom at y, printed with an atlas picture. */
  sheet(x: number, y: number, z: number, print: 'paper' | 'form' | 'stamped' = 'paper', o: { rot?: V3; w?: number; d?: number; h?: number; color?: number } = {}): void {
    const w = o.w ?? 0.72, d = o.d ?? 0.95, h = o.h ?? 0.05, c = o.color ?? PAL.paper;
    this.box(x, y, z, w, h, d, c, { r: 0.012, rot: o.rot, surf: 'paper' });
    if (print === 'paper') return;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0])));
    const up = new THREE.Vector3(0, h / 2 + 0.004, 0).applyQuaternion(q);
    const r = new THREE.Euler().setFromQuaternion(q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))));
    this.decal(print, x + up.x, y + h / 2 + up.y, z + up.z, w * 0.94, d * 0.94, c, { rot: [r.x, r.y, r.z] });
  }
  /** Moving belt surface in a frame; travels towards -Z before `ry`. y = height of the surface at its centre. */
  conveyor(x: number, y: number, z: number, w: number, len: number, o: { ry?: number; tilt?: number; frame?: Colour } = {}): void {
    const e = new THREE.Euler(o.tilt ?? 0, o.ry ?? 0, 0, 'YXZ'), q = new THREE.Quaternion().setFromEuler(e), f = new THREE.Euler().setFromQuaternion(q);
    const rot: V3 = [f.x, f.y, f.z], up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    this.box(x - up.x * 0.07, y - up.y * 0.07 - 0.06, z - up.z * 0.07, w, 0.12, len, o.frame ?? PAL.metal, { rot, r: 0.03 });
    this.xf(x, y, z, rot);
    const b = this.count(), a = w * 0.46, l = len / 2;
    this.vert(-a, 0, l, 0, 1, 0, -a, -l, PAL.rubber, 'conveyor'); this.vert(a, 0, l, 0, 1, 0, a, -l, PAL.rubber, 'conveyor');
    this.vert(a, 0, -l, 0, 1, 0, a, l, PAL.rubber, 'conveyor'); this.vert(-a, 0, -l, 0, 1, 0, -a, l, PAL.rubber, 'conveyor');
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** Lamp whose colour shows the machine status (green / amber / red). */
  lamp(x: number, y: number, z: number, r = 0.09): void {
    this.cyl(x, y, z, r * 1.25, r * 0.7, PAL.rubber); this.ball(x, y + r * 0.9, z, r, PAL.sage, { surf: 'lamp' });
  }
  /** Small enamel plate with one gold stud per level. Faces +Z before ry. */
  plaque(x: number, y: number, z: number, ry = 0): void {
    const c = Math.cos(ry), s = Math.sin(ry), at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
    this.box(x, y - 0.09, z, 0.62, 0.18, 0.05, PAL.officeBlueDark, { rot: [0, ry, 0], r: 0.015 });
    for (let i = 0; i < 5; i++) this.lvl(i + 1, 5, () => { const [sx, sz] = at(-0.22 + i * 0.11, 0.035); this.ball(sx, y, sz, 0.035, PAL.gold, { seg: 6 }); });
  }
  /**
   * Colleague from the crowd's people kit, about 1.6 m tall, feet at y, looks towards +Z before ry.
   * Move handL (their left, +X) and handR freely; body squashes and leans. Clerks default to visor and glasses.
   */
  person(x: number, y: number, z: number, o: PersonOpt = {}): PersonParts {
    const ry = o.ry ?? 0, s = o.scale ?? 1, R: V3 = [0, ry, 0], S: V3 = [s, s, s];
    const base = randomLook(o.seed ?? 3);
    const look: PersonLook = { ...base, hat: 'visor', cloth: PAL.officeBlue, hatColor: PAL.stampRed, trim: 0xefe3c4, glasses: 'round', bag: 'none', height: 1, girth: 1, ...o.look };
    const lod = o.detail ?? 'high', w = look.height * look.girth, c = Math.cos(ry), sn = Math.sin(ry);
    const at = (dx: number, dy: number, dz: number): V3 => [x + (dx * c + dz * sn) * s, y + dy * s, z + (-dx * sn + dz * c) * s];
    const body = this.part([x, y, z], () => {
      this.lod = 1; this.geo(createPersonGeometry(look, lod, { hands: false }), x, y, z, 0xffffff, { rot: R, scale: S, surf: 'skin' });
      this.lod = 2; this.geo(createPersonGeometry(look, 'low', { hands: false }), x, y, z, 0xffffff, { rot: R, scale: S, surf: 'skin' }); this.lod = 0;
    }, o.parent ?? null);
    const hand = (f: 1 | -1) => { const p = at(HAND_REST.x * w * f, HAND_REST.y * look.height, HAND_REST.z * look.height); return this.part(p, () => this.geo(createHandGeometry(look, f), p[0], p[1], p[2], 0xffffff, { rot: R, scale: S, surf: 'skin' }), body); };
    return { body, handL: hand(1), handR: hand(-1) };
  }

  /** Opening with a short belt lip at the cell edge; blue frame = in, terracotta frame = out. Drawn for every port. */
  port(dx: number, dy: number, side: number, input: boolean): void {
    const cx = -this.def.w + dx * 2 + 1, cz = -this.def.h + dy * 2 + 1, a = [0, -Math.PI / 2, Math.PI, Math.PI / 2][side]!;
    const c = Math.cos(a), s = Math.sin(a), at = (lx: number, y: number, lz: number): V3 => [cx + lx * c + lz * s, y, cz - lx * s + lz * c];
    const frame = input ? PAL.officeBlue : PAL.terracotta, R: V3 = [0, a, 0]; // local -z points out of the machine
    for (const f of [-1, 1]) this.box(...at(f * 0.68, 0.08, -0.72), 0.16, 0.86, 0.42, frame, { rot: R });
    this.box(...at(0, 0.86, -0.72), 1.52, 0.22, 0.46, frame, { rot: R });
    this.box(...at(0, 0.08, -0.72), 1.24, 0.22, 0.5, PAL.rubber, { rot: R, r: 0.02 });
    this.box(...at(0, 0.34, -0.56), 1.22, 0.56, 0.06, 0x17151a, { rot: R, r: 0, surf: 'rubber' });
    this.conveyor(...at(0, BELT_TOP, -0.77), 1.16, 0.44, { ry: input ? a + Math.PI : a });
    this.decal(input ? 'arrowIn' : 'arrowOut', ...at(0, 0.97, -0.956), 0.2, 0.17, frame, { rot: [0, a + Math.PI, 0] });
  }

  // ---------- internals ----------
  private rnd(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  private count(): number { return this.pos.length / 3; }
  private xf(x: number, y: number, z: number, rot?: V3, axis?: 'x' | 'y' | 'z', scale?: V3): void {
    this.prims.push({ at: this.idx.length, lod: this.lod });
    _e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0); _q.setFromEuler(_e);
    if (axis === 'x') _q.multiply(new THREE.Quaternion(0, 0, -Math.SQRT1_2, Math.SQRT1_2));
    else if (axis === 'z') _q.multiply(new THREE.Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2));
    _m.compose(_p.set(x, y, z), _q, scale ? _s.set(...scale) : _s.set(1, 1, 1)); _n3.getNormalMatrix(_m);
    this.jitter = 1 + (this.rnd() - 0.5) * 0.07;
  }
  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, color: Colour, surf?: Surf): void {
    _v.set(x, y, z).applyMatrix4(_m); _n.set(nx, ny, nz).applyMatrix3(_n3).normalize();
    this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x, _n.y, _n.z); this.uvs.push(u, v);
    const trim = color === 'trim';
    if (color instanceof THREE.Color) _c.copy(color); else _c.set(trim ? 0xffffff : color);
    const j = trim ? 1 : this.jitter, enc = (f: number) => Math.min(255, Math.round(Math.sqrt(f * j) * 255));
    this.col.push(enc(_c.r), enc(_c.g), enc(_c.b), 255);
    this.dat.push(this.part_, this.mask, SURF[surf ?? surfOf(color)] + (trim ? 32 : 0), this.lod);
  }
  /** Starts the simplified far version of the primitive just drawn, unless it is too small to be seen from afar. */
  private twin(size: number): boolean {
    if (this.lod) return false;
    this.prims[this.prims.length - 1]!.lod = 1; if (size <= FAR_SIZE) return false;
    this.prims.push({ at: this.idx.length, lod: 2 }); return true;
  }
  private rev(rings: Ring[], seg: number, start: number, arc: number, color: Colour, surf: Surf | undefined, size: number, far: Ring[]): void {
    this.sweep(rings, seg, start, arc, color, surf);
    if (this.twin(size)) this.sweep(far, Math.min(seg, Math.max(3, Math.ceil(Math.max(5, seg * 0.55) * (arc / (Math.PI * 2))))), start, arc, color, surf);
  }
  private sweep(rings: Ring[], seg: number, start: number, arc: number, color: Colour, surf: Surf | undefined): void {
    const b = this.count(), n = rings.length;
    for (const g of rings) for (let i = 0; i <= seg; i++) {
      const a = start + (i / seg) * arc, c = Math.cos(a), s = Math.sin(a);
      this.vert(c * g.r, g.y, s * g.r, c * g.nr, g.ny, s * g.nr, g.v, (i / seg) * Math.max(0.2, g.r) * 6, color, surf);
    }
    for (let j = 0; j < n - 1; j++) {
      const r0 = rings[j]!, r1 = rings[j + 1]!;
      if (r0.r === r1.r && r0.y === r1.y) continue; // split normal
      for (let i = 0; i < seg; i++) {
        const p = b + j * (seg + 1) + i, q = p + seg + 1;
        if (r1.r > 0) this.idx.push(p, q, q + 1);
        if (r0.r > 0) this.idx.push(p, q + 1, p + 1);
      }
    }
  }
  private addOcc(hx: number, hy: number, hz: number): void { this.occ.push({ inv: _m.clone().invert(), hx, hy, hz }); }

  finish(animate: AnimateFn | null): ModelData {
    if (this.autoPorts) { for (const p of this.def.inputs) this.port(p.dx, p.dy, p.side, true); for (const p of this.def.outputs) this.port(p.dx, p.dy, p.side, false); }
    if (this.autoPorts) for (const kind of ['in', 'out'] as const) if (!this.slots.some((s) => s.kind === kind)) for (const p of kind === 'in' ? this.def.inputs : this.def.outputs) {
      const f = STEP[p.side]!; // no tray in the model: goods wait in the port's mouth
      this.slot(kind, -this.def.w + p.dx * 2 + 1 + f.x * 0.64, BELT_TOP + 0.012, -this.def.h + p.dy * 2 + 1 + f.y * 0.64, 3, { yaw: -(kind === 'in' ? (p.side + 2) % 4 : p.side) * Math.PI / 2 });
    }
    const n = this.count(), P = this.pos, N = this.nor; let height = 0;
    // Ambient occlusion from the primitives' boxes, sampled along the normal.
    const steps = [0.07, 0.2, 0.42], weight = [0.34, 0.3, 0.22];
    for (let i = 0; i < n; i++) {
      const x = P[i * 3]!, y = P[i * 3 + 1]!, z = P[i * 3 + 2]!, nx = N[i * 3]!, ny = N[i * 3 + 1]!, nz = N[i * 3 + 2]!;
      if (this.dat[i * 4] === 0 && y > height) height = y;
      let occ = 0;
      for (let s = 0; s < 3; s++) {
        const h = steps[s]!, sx = x + nx * h, sy = y + ny * h, sz = z + nz * h; let dist = Math.min(h, Math.max(0, sy));
        for (const o of this.occ) {
          const e = o.inv.elements;
          const qx = Math.abs(e[0]! * sx + e[4]! * sy + e[8]! * sz + e[12]!) - o.hx; if (qx > dist) continue;
          const qy = Math.abs(e[1]! * sx + e[5]! * sy + e[9]! * sz + e[13]!) - o.hy; if (qy > dist) continue;
          const qz = Math.abs(e[2]! * sx + e[6]! * sy + e[10]! * sz + e[14]!) - o.hz; if (qz > dist) continue;
          const a = qx > 0 ? qx : 0, b = qy > 0 ? qy : 0, c = qz > 0 ? qz : 0, d = Math.sqrt(a * a + b * b + c * c); if (d < dist) dist = d;
        }
        occ += ((h - dist) / h) * weight[s]!;
      }
      this.col[i * 4 + 3] = Math.round(255 * Math.max(0.28, 1 - occ));
    }
    // order: far only | both | near only, so that either version is one draw range
    const far: number[] = [], both: number[] = [], near: number[] = [], lo = [0, 0, 0], hi = [0, 0, 0];
    this.prims.forEach((q, i) => {
      const end = this.prims[i + 1]?.at ?? this.idx.length; lo.fill(1e9); hi.fill(-1e9);
      for (let j = q.at; j < end; j++) for (let a = 0; a < 3; a++) { const v = P[this.idx[j]! * 3 + a]!; if (v < lo[a]!) lo[a] = v; if (v > hi[a]!) hi[a] = v; }
      const size = Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!), out = q.lod === 2 ? far : q.lod === 0 && size > FAR_SIZE ? both : near;
      for (let j = q.at; j < end; j++) out.push(this.idx[j]!);
    });
    const nf = far.length, nb = both.length; this.idx = far.concat(both, near);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true)); g.setAttribute('aDat', new THREE.BufferAttribute(new Uint8Array(this.dat), 4, false));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return { geometry: g, parts: this.parts, animate, slots: this.slots, height: this.pickHeight || height, tris: (this.idx.length - nf) / 3, near: [nf, this.idx.length - nf], far: [0, nf + nb] };
  }
}
