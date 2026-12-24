/**
 * The people behind the events: whoever the event card talks about stands at `state.event` until somebody takes care
 * of them, and then leaves. The paper jam has no visitor, its machine shows the trouble itself.
 */
import * as THREE from 'three';
import { PAL } from '@/shared/render';
import type { RenderCtx } from '@/shared/render';
import type { EventId, Sim, WorldView } from '@/shared/types';
import { GeoBuilder, bevelBox, rng, surface, xf } from '@/world/kit';
import type { Fx } from './fx';
import { createPerson, randomLook, type Person, type PersonLook } from './person';

/** Room the visitors of an event need, so that nobody walks into them. */
export const EVENT_ROOM: Record<EventId, number> = { queueJumper: 0, windyDay: 0, goldenApplicant: 0.75, lostChild: 0.6, lunchBreak: 1.55, tourBus: 2, inspector: 1.4, paperJam: 0 };

type Id = Exclude<EventId, 'paperJam'>;
/** `x`, `z` relative to the event, `way` = direction in which the figure leaves. */
interface Guest { p: Person; x: number; z: number; way: number; phase: number; size: number }
interface Scene {
  group: THREE.Group; guests: Guest[];
  /** Everything that moves by itself. `t` = seconds since the start, `go` = 0 while waiting, then 0..1 while leaving. */
  play?(t: number, go: number, calm: boolean): void;
  dispose(): void;
}
const LEAVE = 1.9;
const look = (seed: number, o: Partial<PersonLook>): PersonLook => ({ ...randomLook(seed), hat: 'none', bag: 'none', glasses: 'none', ...o });
const cylinder = (a: number, b: number, h: number, n = 14) => new THREE.CylinderGeometry(a, b, h, n);

export interface EventActors { update(dt: number): void; dispose(): void }
export function createEventActors(ctx: RenderCtx, sim: Sim, world: WorldView, fx: Fx): EventActors {
  const gold = new THREE.MeshStandardMaterial({ color: PAL.gold, metalness: 0.6, roughness: 0.34, emissive: PAL.brass, emissiveIntensity: 0.12 });

  function stage(): Scene & { add(l: PersonLook, x: number, z: number, way?: number, size?: number): Person; prop(b: GeoBuilder, parent?: THREE.Object3D): THREE.Mesh; own: { dispose(): void }[] } {
    const group = new THREE.Group(), guests: Guest[] = [], own: { dispose(): void }[] = []; group.name = 'eventActors';
    return {
      group, guests, own,
      add(l, x, z, way = 1, size = 1) { const p = createPerson(l); p.group.position.set(x, 0, z); p.group.scale.setScalar(size); group.add(p.group); guests.push({ p, x, z, way, phase: guests.length * 1.7, size }); own.push(p); return p; },
      prop(b, parent = group) { const g = b.build(), m = new THREE.Mesh(g, surface('matte')); m.castShadow = m.receiveShadow = true; parent.add(m); own.push(g); return m; },
      dispose() { for (const o of own) o.dispose(); group.removeFromParent(); },
    };
  }

  const SCENES: Record<Id, () => Scene> = {
    queueJumper() { // on tiptoe, past everyone, looking at the clouds
      const s = stage(), p = s.add(look(11, { cloth: 0x5a4a3c, trim: PAL.woodDark, hat: 'bowler', hatColor: PAL.rubber, outfit: 'buttons', height: 1.1, girth: 0.94 }), 0, 0, -1);
      const coat = new GeoBuilder(); coat.add(cylinder(0.375, 0.47, 0.62, 20), 0x5a4a3c, xf(0, 0.42, 0)); coat.add(new THREE.TorusGeometry(0.33, 0.07, 8, 20), 0x453729, xf(0, 1.06, 0, 0, Math.PI / 2)); s.prop(coat, p.group);
      s.play = (t, go, calm) => { if (go > 0 || calm) return; const g = s.guests[0]!; g.x = Math.sin(t * 0.7) * 1.1; p.group.position.x = g.x; p.group.position.y = Math.abs(Math.sin(t * 5)) * 0.07; p.group.rotation.y = Math.cos(t * 0.7) > 0 ? Math.PI / 2 : -Math.PI / 2; p.group.rotation.x = -0.12; };
      return s;
    },
    windyDay() { // a small whirl of loose sheets
      const s = stage(), n = 34, sheet = bevelBox(0.3, 0.012, 0.42, 0.005), mat = new THREE.MeshStandardMaterial({ color: PAL.paper, roughness: 0.85, emissive: PAL.paper, emissiveIntensity: 0.12 }), mesh = new THREE.InstancedMesh(sheet, mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), k = new THREE.Vector3();
      mesh.castShadow = true; mesh.frustumCulled = false; s.group.add(mesh); s.own.push(sheet, mat, mesh); const r = rng(5), seed = Array.from({ length: n }, () => [r(), r(), r()] as const);
      s.play = (t, go, calm) => {
        const pace = calm ? 0.25 : 1;
        for (let i = 0; i < n; i++) {
          const [a, b, c] = seed[i]!, up = (b + t * 0.13 * pace) % 1, rad = 0.35 + up * 1.15 + c * 0.35 + go * 3, w = a * 6.283 + t * (2.6 - up) * pace;
          e.set(t * (1 + c) * 2 * pace + a * 6, w, t * (1 + a) * pace + b * 6); v.set(Math.cos(w) * rad, 0.2 + up * 2.5 + go * 2.5, Math.sin(w) * rad); k.setScalar(Math.min(1, up * 8, (1 - up) * 6) * (1 - go));
          mesh.setMatrixAt(i, m.compose(v, q.setFromEuler(e), k));
        }
        mesh.instanceMatrix.needsUpdate = true;
      };
      return s;
    },
    goldenApplicant() {
      const s = stage(), p = s.add(look(21, { hat: 'top', outfit: 'tie', bag: 'briefcase', height: 1.08 }), 0, 0);
      for (const m of [p.body, p.handL, p.handR]) m.material = gold;
      let spark = 0; s.play = (t, go) => { if (go > 0 || t - spark < 0.45) return; spark = t; fx.burst('star', s.group.position.x, s.group.position.y + 1.1, s.group.position.z, 3, 1.3); };
      return s;
    },
    lostChild() {
      const s = stage(), p = s.add(look(31, { hat: 'propeller', hatColor: PAL.stampRed, cloth: 0x4a9a96, trim: PAL.gold, bag: 'backpack', bagColor: PAL.stampRed, outfit: 'buttons', height: 0.9, girth: 1.1 }), 0, 0, 1, 0.66);
      const b = new GeoBuilder(); b.add(cylinder(0.008, 0.008, 1.5, 5), PAL.paper, xf(0, 0.75, 0)); b.add(new THREE.SphereGeometry(0.3, 18, 14), PAL.stampRed, xf(0, 1.8, 0, 0, 0, 0, 1, 1.15, 1)); b.add(new THREE.ConeGeometry(0.06, 0.09, 8), PAL.stampRed, xf(0, 1.45, 0));
      const balloon = s.prop(b, p.group); balloon.position.copy(p.handL.position); p.handL.position.y += 0.18; balloon.position.y += 0.18;
      s.play = (t, _go, calm) => { balloon.rotation.set(calm ? 0 : Math.sin(t * 1.3) * 0.1, 0, calm ? -0.1 : -0.12 + Math.sin(t * 0.9) * 0.1); };
      return s;
    },
    lunchBreak() { // two of the staff sitting on crates, the coffee is out of reach
      const s = stage(), staff = { hat: 'visor', hatColor: PAL.officeBlue, cloth: PAL.officeBlue, trim: PAL.brass, outfit: 'tie' } as const;
      const a = s.add(look(41, { ...staff, glasses: 'round' }), -0.75, 0.25, -1), c = s.add(look(45, { ...staff, hair: 'bun' }), 0.75, 0.25, 1);
      const b = new GeoBuilder(), wood = (x: number, z: number) => { b.add(bevelBox(0.62, 0.3, 0.62, 0.03), PAL.wood, xf(x, 0.15, z)); b.add(bevelBox(0.66, 0.06, 0.66, 0.02), PAL.woodDark, xf(x, 0.3, z)); };
      wood(-0.75, 0.25); wood(0.75, 0.25);
      b.add(bevelBox(0.8, 0.07, 0.55, 0.03), PAL.sage, xf(0, 0.62, -0.35)); for (const [x, z] of [[-0.33, -0.55], [0.33, -0.55], [-0.33, -0.15], [0.33, -0.15]] as const) b.add(cylinder(0.025, 0.025, 0.6, 6), PAL.metal, xf(x, 0.3, z));
      b.add(cylinder(0.13, 0.17, 0.34), PAL.metal, xf(-0.12, 0.82, -0.35)); b.add(cylinder(0.06, 0.13, 0.08), PAL.rubber, xf(-0.12, 1.03, -0.35)); b.add(new THREE.TorusGeometry(0.1, 0.022, 6, 14), PAL.rubber, xf(-0.29, 0.83, -0.35));
      for (const x of [0.14, 0.29]) { b.add(cylinder(0.055, 0.045, 0.11), PAL.paper, xf(x, 0.71, -0.42)); b.add(cylinder(0.047, 0.047, 0.01), PAL.woodDark, xf(x, 0.762, -0.42)); }
      s.prop(b);
      for (const p of [a, c]) { p.group.position.y = 0.3; const w = new GeoBuilder(); w.add(bevelBox(0.24, 0.05, 0.2, 0.02), 0xe0b878, xf(0, 0.05, 0)); w.add(bevelBox(0.26, 0.03, 0.22, 0.01), PAL.leaf, xf(0, 0.015, 0)); w.add(bevelBox(0.24, 0.05, 0.2, 0.02), 0xe0b878, xf(0, -0.02, 0)); const sandwich = s.prop(w, p.group); p.handL.position.set(0.15, 0.82, 0.42); p.handR.position.set(-0.15, 0.82, 0.42); sandwich.position.set(0, 0.86, 0.46); }
      return s;
    },
    tourBus() { // the guide with the pennant and three guests with cameras
      const s = stage(), g = s.add(look(51, { cloth: PAL.stampRed, trim: PAL.paper, hat: 'cap', hatColor: PAL.stampRed, outfit: 'buttons', height: 1.08 }), 0, -0.35, 1);
      const b = new GeoBuilder(); b.add(cylinder(0.018, 0.018, 1.5, 6), PAL.wood, xf(0, 0.55, 0)); const flag = new THREE.ConeGeometry(0.2, 0.62, 3); flag.scale(1, 1, 0.16); b.add(flag, PAL.gold, xf(0.34, 1.12, 0, 0, 0, -Math.PI / 2)); b.add(new THREE.SphereGeometry(0.04, 8, 6), PAL.brass, xf(0, 1.32, 0));
      const pole = s.prop(b, g.group); g.handR.position.y += 0.45; pole.position.copy(g.handR.position);
      const people = [[61, -1.05, 0.3, 0x4a9a96], [62, 1.05, 0.25, 0xd98a8a], [63, -0.1, 0.75, PAL.brass]] as const;
      for (const [seed, x, z, cloth] of people) {
        const p = s.add(look(seed, { cloth, trim: PAL.paper, hat: 'sunhat', hatColor: 0xefe3c4, outfit: 'scarf' }), x, z, x < 0 ? -1 : 1), c = new GeoBuilder();
        c.add(bevelBox(0.26, 0.17, 0.1, 0.03), PAL.rubber); c.add(cylinder(0.06, 0.07, 0.1), PAL.metal, xf(0, 0, 0.08, 0, Math.PI / 2)); c.add(bevelBox(0.07, 0.05, 0.05, 0.015), PAL.brass, xf(-0.07, 0.1, 0)); const cam = s.prop(c, p.group);
        p.handL.position.set(0.17, 0.86, 0.42); p.handR.position.set(-0.17, 0.86, 0.42); cam.position.set(0, 0.9, 0.47);
      }
      s.play = (t, _go, calm) => { pole.rotation.z = g.handR.rotation.z = calm ? 0 : Math.sin(t * 3.4) * 0.16; };
      return s;
    },
    inspector() {
      const s = stage(), p = s.add(look(71, { cloth: 0x3b3f57, trim: PAL.paper, hair: 'bun', hairColor: 0xb4b0aa, glasses: 'square', outfit: 'tie', height: 1.12, girth: 0.92 }), 0, 0, 1);
      const c = new GeoBuilder(); c.add(bevelBox(0.34, 0.46, 0.03, 0.012), PAL.wood); c.add(bevelBox(0.29, 0.38, 0.02, 0.006), PAL.paper, xf(0, -0.02, -0.02)); c.add(bevelBox(0.13, 0.05, 0.05, 0.015), PAL.brass, xf(0, 0.21, -0.015));
      const board = s.prop(c, p.group); p.handL.position.set(0.2, 0.82, 0.42); board.position.set(0.12, 0.92, 0.46); board.rotation.set(0.5, 0.15, 0); p.handR.position.set(-0.13, 0.95, 0.42);
      const b = new GeoBuilder(); b.add(bevelBox(0.56, 0.07, 0.54, 0.03), PAL.terracotta, xf(1, 0.5, 0.35)); b.add(bevelBox(0.56, 0.6, 0.07, 0.03), PAL.terracotta, xf(1, 0.86, 0.6)); for (const [x, z] of [[0.77, 0.13], [1.23, 0.13], [0.77, 0.58], [1.23, 0.58]] as const) b.add(cylinder(0.025, 0.02, 0.5, 6), PAL.woodDark, xf(x, 0.25, z)); s.prop(b);
      s.play = (t, go, calm) => { if (!calm && go === 0) p.handR.position.x = -0.05 + Math.sin(t * 9) * 0.05 * (Math.sin(t * 1.1) > 0 ? 1 : 0); };
      return s;
    },
  };

  let cur: (Scene & { id: Id; x: number; z: number; t: number; left: number; won: boolean }) | null = null;
  const drop = (): void => { cur?.dispose(); cur = null; };
  const start = (id: Id, x: number, z: number): void => {
    drop(); const s = SCENES[id](); s.group.position.set(x, world.groundHeight(x, z), z); ctx.scene.add(s.group);
    cur = { ...s, id, x, z, t: 0, left: -1, won: false }; fx.burst('puff', x, s.group.position.y + 0.5, z, 10, 1.6);
  };
  const leave = (won: boolean): void => { if (!cur || cur.left >= 0) return; cur.left = 0; cur.won = won; if (won) fx.burst('star', cur.x, cur.group.position.y + 1.3, cur.z, 14, 1.8); };
  const off = [sim.on('eventEnd', (e) => { if (cur?.id === e.id) leave(e.success); }), sim.on('loaded', drop)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    update(dt) {
      const e = sim.state.event;
      if (e && !e.done && e.id !== 'paperJam' && (!cur || cur.left >= 0 || cur.id !== e.id || cur.x !== e.x || cur.z !== e.z)) start(e.id, e.x, e.z);
      if (!cur) return;
      if (cur.left < 0 && (!e || e.id !== cur.id)) leave(false); // healed without an event, for example after a snapshot
      cur.t += dt; if (cur.left >= 0) cur.left += dt / LEAVE; if (cur.left >= 1) { drop(); return; }
      const go = Math.max(0, cur.left), pop = Math.min(1, cur.t / 0.3), cam = ctx.camera.position;
      cur.group.scale.setScalar(go > 0 ? 1 : pop * (1 + 0.25 * Math.sin(pop * Math.PI)));
      for (const g of cur.guests) {
        const o = g.p.group; if (go === 0) {
          if (cur.id === 'queueJumper') continue; // struts about in his own scene
          const near = Math.hypot(cam.x - cur.x - g.x, cam.z - cur.z - g.z) < 9, want = near ? Math.atan2(cam.x - cur.x - g.x, cam.z - cur.z - g.z) : Math.PI, d = want - o.rotation.y;
          o.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-5 * dt)); if (!still) g.p.body.scale.y = 1 + Math.sin(cur.t * 2.3 + g.phase) * 0.012;
          continue;
        }
        const run = Math.max(0, (go - (cur.won ? 0.3 : 0.05)) / (cur.won ? 0.7 : 0.95)), hop = cur.won && run === 0 ? Math.abs(Math.sin((go / 0.3) * Math.PI * 2)) * 0.45 : Math.abs(Math.sin(run * 16 + g.phase)) * 0.14;
        o.position.set(g.x + g.way * run * run * 7, hop, g.z); if (run > 0) o.rotation.set(0, (g.way * Math.PI) / 2, 0); o.scale.setScalar(g.size * Math.min(1, (1 - run) * 5));
      }
      cur.play?.(cur.t, go, still);
      if (go > 0.75) for (const c of cur.group.children) if (!cur.guests.some((g) => g.p.group === c) && cur.id !== 'windyDay') c.scale.setScalar(Math.max(0.001, (1 - go) * 4)); // table and chair fold away last
    },
    dispose() { for (const f of off) f(); drop(); gold.dispose(); },
  };
}
