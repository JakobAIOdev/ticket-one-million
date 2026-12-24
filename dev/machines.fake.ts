/** Minimal stand-in for the simulation: enough to see every machine work, goods travel and events fire. */
import { MACHINES } from '../src/content/machines';
import { STEP, footprint, portAt } from '../src/shared/grid';
import { SIM_DT, type Dir, type Item, type ItemKind, type Machine, type MachineId, type Sim, type SimEvents } from '../src/shared/types';

export function fakeSim() {
  const machines = new Map<number, Machine>(), subs = new Map<string, Set<(e: never) => void>>(), cells = new Map<string, Machine>(); let next = 1;
  const state = { time: 0, machines, interns: [] as never[], players: new Map(), mood: 60 };
  const emit = <K extends keyof SimEvents>(k: K, e: SimEvents[K]) => subs.get(k)?.forEach((f) => f(e as never));
  const item = (kind: ItemKind): Item => { const r = Math.random(); return { id: next++, kind, value: 1, golden: r < 0.05, refinements: kind === 'stamped' && r > 0.6 ? (r > 0.9 ? ['laminated', 'bound', 'sealed'] : r > 0.8 ? ['sealed'] : r > 0.7 ? ['bound'] : ['laminated']) : [] }; };
  const at = (x: number, y: number) => cells.get(x + ',' + y);
  function add(def: MachineId, x: number, y: number, dir: Dir = 0, level = 1, quiet = true): Machine {
    const m: Machine = { uid: next++, def, x, y, dir, level, progress: Math.random(), input: [], output: [], belt: [], status: 'ok', link: null };
    machines.set(m.uid, m); const f = footprint(MACHINES[def], dir); for (let i = 0; i < f.w; i++) for (let j = 0; j < f.h; j++) cells.set(x + i + ',' + (y + j), m);
    if (!quiet) emit('built', { uid: m.uid, player: 'local' }); return m;
  }
  function remove(uid: number) { const m = machines.get(uid)!; machines.delete(uid); for (const [k, v] of cells) if (v === m) cells.delete(k); emit('demolished', { uid, def: m.def, x: m.x, y: m.y }); }
  const BELT = new Set(['belt', 'fastBelt', 'splitter', 'merger', 'tunnel']);
  function push(from: Machine, it: Item, side: Dir, x: number, y: number): boolean {
    const n = at(x, y); if (!n) return false; const s = ((side + 2) % 4) as Dir;
    if (BELT.has(n.def)) { if (n.belt.some((b) => b.t < 0.25)) return false; n.belt.push({ item: it, t: 0, from: s }); return true; }
    const d = MACHINES[n.def]; if (!d.inputs.some((p) => { const q = portAt(d, n.x, n.y, n.dir, p); return q.cell.x === x && q.cell.y === y && q.side === s; })) return false;
    const cap = d.bufferIn || (n.def === 'storage' ? 60 : 0), l = n.def === 'storage' ? n.output : n.input; if (l.length >= cap) return false; l.push(it); void from; return true;
  }
  let gallery = false;
  function tick() {
    state.time += SIM_DT;
    for (const m of machines.values()) {
      const d = MACHINES[m.def];
      if (BELT.has(m.def)) {
        const v = (m.def === 'belt' ? 1.5 : 4) * SIM_DT; m.belt.sort((a, b) => b.t - a.t);
        for (let i = 0; i < m.belt.length; i++) {
          const b = m.belt[i]!, lim = i ? m.belt[i - 1]!.t - 0.25 : 1; b.t = Math.min(b.t + v, Math.max(b.t, lim));
          if (i === 0 && b.t >= 1) {
            if (m.def === 'tunnel' && m.link) { const o = machines.get(m.link)!, s = STEP[m.dir]!; if ((o.x - m.x) * s.x + (o.y - m.y) * s.y > 0) { if (!o.belt.some((q) => q.t < 0.25)) { m.belt.shift(); i--; o.belt.push({ item: b.item, t: 0, from: ((m.dir + 2) % 4) as Dir }); } continue; } }
            const o = d.outputs[m.def === 'splitter' ? b.item.id % d.outputs.length : 0]!, q = portAt(d, m.x, m.y, m.dir, o); if (push(m, b.item, q.side, q.next.x, q.next.y)) { m.belt.shift(); i--; }
          }
        }
        continue;
      }
      if (!d.cycle) { if (m.def === 'storage' && m.output.length && Math.random() < 0.1) { const q = portAt(d, m.x, m.y, m.dir, d.outputs[0]!); if (push(m, m.output[0]!, q.side, q.next.x, q.next.y)) m.output.shift(); } continue; }
      if (gallery && d.bufferIn && m.input.length < Math.min(5, d.bufferIn) && Math.random() < 0.2) m.input.push(item(d.consumes ?? 'stamped'));
      const starving = d.bufferIn > 0 && m.input.length === 0, full = d.bufferOut > 0 && m.output.length >= d.bufferOut;
      if (m.status === 'ok' || m.status === 'noInput' || m.status === 'outputBlocked') m.status = starving ? 'noInput' : full ? 'outputBlocked' : 'ok';
      if (m.status === 'ok') {
        m.progress += (SIM_DT / d.cycle) * [1, 1.5, 2.25, 3.4, 5][m.level - 1]!;
        while (m.progress >= 1) {
          m.progress -= 1; const it = d.bufferIn ? m.input.shift() : undefined; if (d.bufferIn && !it) { m.progress = 0; break; }
          if (d.produces) { const o = item(d.produces); if (it) { o.id = it.id; o.golden = it.golden; o.refinements = it.refinements; } m.output.push(o); emit('produced', { uid: m.uid, kind: d.produces }); }
          else if (d.category === 'counter') emit('served', { uid: m.uid, people: 1, money: 1, golden: !!it?.golden });
          else if (m.link !== null && it) { const o = machines.get(m.link)!; emit('launched', { from: m.uid, to: o.uid, item: it }); setTimeout(() => { if (machines.has(o.uid)) (BELT.has(o.def) ? null : o.input.length < 16 && (o.def === 'tubeMail' ? o.output : o.input).push(it)); }, 1400); }
        }
      }
      if (m.output.length) { if (gallery) { if (Math.random() < 0.05 * m.output.length) m.output.shift(); } else for (const p of d.outputs) { const q = portAt(d, m.x, m.y, m.dir, p); if (m.output.length && push(m, m.output[0]!, q.side, q.next.x, q.next.y)) m.output.shift(); } }
    }
  }
  const sim = {
    state, tick, me: 'local', machineAt: at,
    on(k: string, f: (e: never) => void) { let s = subs.get(k); if (!s) subs.set(k, (s = new Set())); s.add(f); return () => s!.delete(f); },
  } as unknown as Sim;
  return { sim, add, remove, emit, item, machines, state, setGallery(v: boolean) { gallery = v; }, clear() { machines.clear(); cells.clear(); state.interns.length = 0; emit('loaded', {}); } };
}
