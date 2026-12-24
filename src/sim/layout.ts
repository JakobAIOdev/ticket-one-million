import { MACHINES } from '@/content/machines';
import { footprint, portAt, STEP } from '@/shared/grid';
import type { Dir, ItemKind, Machine, MachineDef, MachineId } from '@/shared/types';
import type { Extra, SimState } from './state';
import { TUNNEL_RANGE } from './tuning';

export type Role = 'belt' | 'maker' | 'counter' | 'loft' | 'tube' | 'cannon' | 'storage' | 'gadget' | 'passive';
const ROLE: Partial<Record<MachineId, Role>> = {
  belt: 'belt', fastBelt: 'belt', splitter: 'belt', merger: 'belt', tunnel: 'belt',
  tubeMail: 'tube', formCannon: 'cannon', storage: 'storage', pigeonLoft: 'loft', confettiCannon: 'gadget', gong: 'gadget',
};
export function roleOf(def: MachineDef): Role {
  return ROLE[def.id] ?? (def.category === 'counter' ? 'counter' : def.produces ? 'maker' : 'passive');
}
/** A machine with everything derived from the layout. Never saved; rebuilt whenever the layout changes. */
export interface Node {
  m: Machine; x: Extra; def: MachineDef; role: Role;
  outs: ({ node: Node; side: Dir } | null)[];
  /** A belt or machine brings goods / takes goods away. */
  fed: boolean; linked: boolean; feeders: number;
  /** Items promised by flights and interns. */
  inc: number;
  /** Items in the output already claimed by interns. */
  claimed: number;
  neighbours: number;
  /** Shelves, tubes and cannons: what the machine at the far end works with, null when they lead nowhere. */
  wants: ItemKind | null;
  cx: number; cz: number; radius: number;
}
export const key = (x: number, y: number): number => (x + 512) * 1024 + (y + 512);
export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;

/** Tunnel partner ahead of / behind a tunnel. The entry is the one whose partner lies ahead. */
export function tunnelAhead(a: Machine, b: Machine): boolean {
  if (a.dir !== b.dir) return false;
  const s = STEP[a.dir]!, dx = b.x - a.x, dy = b.y - a.y, d = dx * s.x + dy * s.y;
  return d > 0 && d <= TUNNEL_RANGE && dx === s.x * d && dy === s.y * d;
}

/** May `a` send its goods to `b`? */
export function linkable(a: Machine, b: Machine): boolean {
  const role = roleOf(MACHINES[b.def]);
  if (a.def === 'tunnel') return b.def === 'tunnel' && (tunnelAhead(a, b) || tunnelAhead(b, a));
  if (a.def === 'tubeMail') return b.def === 'tubeMail';
  return a.def === 'formCannon' && (!!MACHINES[b.def].consumes || role === 'storage' || role === 'tube' || role === 'cannon');
}

export class Layout {
  cells = new Map<number, Machine>();
  nodes = new Map<number, Node>();
  /** Consumers before producers, so a full belt moves without gaps. */
  order: Node[] = [];
  counters: Node[] = [];
  /** Everything interns may carry to or from. */
  stations: Node[] = [];

  rebuild(s: SimState): void {
    this.cells.clear(); this.nodes.clear(); this.order = [];
    for (const m of s.machines.values()) {
      const def = MACHINES[m.def], f = footprint(def, m.dir);
      for (let i = 0; i < f.w; i++) for (let j = 0; j < f.h; j++) this.cells.set(key(m.x + i, m.y + j), m);
      this.nodes.set(m.uid, {
        m, x: s.extra.get(m.uid)!, def, role: roleOf(def), outs: [], fed: false, linked: false, feeders: 0, inc: 0, claimed: 0, neighbours: 0, wants: null,
        cx: (m.x + f.w / 2) * 2, cz: (m.y + f.h / 2) * 2, radius: Math.max(f.w, f.h) + 0.4,
      });
    }
    for (const n of this.nodes.values()) {
      const { m, def } = n;
      const partner = m.def === 'tunnel' && m.link !== null ? this.nodes.get(m.link) : undefined;
      if (partner && tunnelAhead(m, partner.m)) { this.connect(n, partner, opposite(m.dir)); continue; }
      for (const p of def.outputs) {
        const q = portAt(def, m.x, m.y, m.dir, p), t = this.cells.get(key(q.next.x, q.next.y));
        const target = t && this.nodes.get(t.uid), side = opposite(q.side);
        if (target && target !== n && this.takesFrom(target, q.next.x, q.next.y, side)) this.connect(n, target, side); else n.outs.push(null);
      }
      if (n.role === 'counter') n.neighbours = this.countNeighbours(n);
    }
    for (const n of this.nodes.values()) if (n.role === 'storage' || n.role === 'tube' || n.role === 'cannon') n.wants = this.farEnd(n);
    for (const f of s.flights) { const n = this.nodes.get(f.to); if (n) n.inc++; }
    for (const j of s.jobs) {
      if (j.phase > 0) { const n = this.nodes.get(j.dst); if (n) n.inc += j.n; }
      if (j.phase === 1) { const n = this.nodes.get(j.src); if (n) n.claimed += j.n; }
    }
    this.sort();
    this.counters = this.order.filter((n) => n.role === 'counter');
    this.stations = this.order.filter((n) => n.role !== 'belt' && n.role !== 'passive' && n.role !== 'gadget');
  }
  private connect(from: Node, to: Node, side: Dir): void { from.outs.push({ node: to, side }); from.linked = true; to.fed = true; to.feeders++; }

  /** Follows belts, shelves and links to the first machine that uses goods up or changes them. */
  private farEnd(from: Node): ItemKind | null {
    let n: Node | undefined = from;
    for (let i = 0; i < 500 && n; i++) {
      if (n.def.consumes) return n.def.consumes;
      if (n.role === 'cannon' && n.m.link === null) return 'stamped';
      n = (n.role === 'tube' || n.role === 'cannon') && n.m.link !== null ? this.nodes.get(n.m.link) : n.outs.find((o) => o)?.node;
    }
    return null;
  }

  private takesFrom(n: Node, x: number, y: number, side: Dir): boolean {
    const { m, def } = n;
    if (m.def === 'tunnel' && m.link !== null) { const p = this.nodes.get(m.link); if (p && tunnelAhead(p.m, m)) return false; }
    for (const p of def.inputs) { const q = portAt(def, m.x, m.y, m.dir, p); if (q.cell.x === x && q.cell.y === y && q.side === side) return true; }
    return false;
  }
  private countNeighbours(n: Node): number {
    const f = footprint(n.def, n.m.dir), { x, y, uid } = n.m, seen = new Set<number>();
    const look = (cx: number, cy: number) => { const o = this.cells.get(key(cx, cy)); if (o && o.uid !== uid && MACHINES[o.def].category === 'counter') seen.add(o.uid); };
    for (let i = 0; i < f.w; i++) { look(x + i, y - 1); look(x + i, y + f.h); }
    for (let j = 0; j < f.h; j++) { look(x - 1, y + j); look(x + f.w, y + j); }
    return Math.min(4, seen.size);
  }
  private sort(): void {
    const mark = new Map<Node, number>(); // next output to visit
    for (const root of this.nodes.values()) {
      if (mark.has(root)) continue;
      const stack = [root]; mark.set(root, 0);
      while (stack.length) {
        const n = stack[stack.length - 1]!, i = mark.get(n)!;
        if (i < n.outs.length) { mark.set(n, i + 1); const o = n.outs[i]; if (o && !mark.has(o.node)) { mark.set(o.node, 0); stack.push(o.node); } }
        else { stack.pop(); this.order.push(n); }
      }
    }
  }
}
