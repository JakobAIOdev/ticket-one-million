/** Places the cards of one research branch on a small grid so that the requirement lines stay short and do not cross. */
export interface TreeNode { id: string; tier: number; requires: readonly string[] }
export interface Placed { id: string; row: number; col: number }
export interface Edge { from: string; to: string; /** Lane inside the gap above the target row, so parallel lines do not merge. */ lane: number; /** Set when cards stand in the way: the line runs through the gap right of this column (-1 = left edge). */ via: number | null }
export interface TreeLayout { nodes: Map<string, Placed>; edges: Edge[]; rows: number; cols: number }

export function layoutTree(defs: readonly TreeNode[], minCols = 5): TreeLayout {
  const tiers = [...new Set(defs.map((d) => d.tier))].sort((a, b) => a - b);
  const rowsOf = tiers.map((tier) => defs.filter((d) => d.tier === tier));
  const cols = Math.max(minCols, ...rowsOf.map((r) => r.length));
  // Grid of ids; every row starts centred and is then improved by swapping slots.
  const grid: (string | null)[][] = rowsOf.map((r) => {
    const row: (string | null)[] = Array.from({ length: cols }, () => null);
    const off = Math.floor((cols - r.length) / 2); r.forEach((d, i) => { row[off + i] = d.id; });
    return row;
  });
  const links = defs.flatMap((d) => d.requires.filter((r) => defs.some((x) => x.id === r)).map((r) => ({ from: r, to: d.id })));
  const at = new Map<string, { row: number; col: number }>();
  const index = () => { grid.forEach((r, row) => r.forEach((id, col) => { if (id) at.set(id, { row, col }); })); };
  const cost = (): number => {
    index(); let c = 0;
    for (const l of links) {
      const a = at.get(l.from)!, b = at.get(l.to)!; c += Math.abs(a.col - b.col);
      for (let r = a.row + 1; r < b.row; r++) if (grid[r]![a.col]) c += 3; // needs a detour through a gap
    }
    for (let i = 0; i < links.length; i++) for (let j = i + 1; j < links.length; j++) {
      const a = at.get(links[i]!.from)!, b = at.get(links[i]!.to)!, p = at.get(links[j]!.from)!, q = at.get(links[j]!.to)!;
      if (b.row === q.row && (a.col - p.col) * (b.col - q.col) < 0) c += 3;
    }
    for (const p of at.values()) c += 0.04 * Math.abs(p.col - (cols - 1) / 2);
    return c;
  };
  const improve = (): number => {
    let best = cost();
    for (let pass = 0, better = true; better && pass < 20; pass++) {
      better = false;
      // Single swaps, then the same swap in neighbouring rows, which moves a parent together with its children.
      for (let r = 0; r < grid.length; r++) for (let i = 0; i < cols; i++) for (let j = i + 1; j < cols; j++) for (const depth of [1, 2, 3]) {
        if (r + depth > grid.length) continue;
        const swap = () => { for (let k = r; k < r + depth; k++) { const row = grid[k]!; [row[i], row[j]] = [row[j]!, row[i]!]; } };
        swap(); const c = cost();
        if (c < best - 1e-9) { best = c; better = true; } else swap();
      }
    }
    return best;
  };
  // A few fixed shuffles as further starting points; the shortest drawing wins, the same one every time.
  let least = improve(), keep = grid.map((r) => [...r]), seed = 7;
  const roll = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  for (let k = 0; k < 14; k++) {
    for (const row of grid) for (let i = cols - 1; i > 0; i--) { const j = roll(i + 1); [row[i], row[j]] = [row[j]!, row[i]!]; }
    const c = improve(); if (c < least - 1e-9) { least = c; keep = grid.map((r) => [...r]); }
  }
  keep.forEach((r, i) => { grid[i] = r; });
  // Unused columns at the sides are dropped, so the page can centre what is really there.
  const left = Math.min(...grid.map((r) => r.findIndex(Boolean))), right = Math.max(...grid.map((r) => cols - 1 - [...r].reverse().findIndex(Boolean)));
  grid.forEach((r, i) => { grid[i] = r.slice(left, right + 1); });
  index();
  const lanes = new Map<number, string[]>();
  const edges = links.map((l) => {
    const row = at.get(l.to)!.row; const used = lanes.get(row) ?? []; lanes.set(row, used);
    let lane = used.indexOf(l.from); if (lane < 0) lane = used.push(l.from) - 1;
    const a = at.get(l.from)!, z = at.get(l.to)!; let via: number | null = null;
    for (let r = a.row + 1; r < z.row; r++) if (grid[r]![a.col]) via = z.col < a.col ? a.col - 1 : a.col;
    return { ...l, lane, via };
  });
  return { nodes: new Map([...at].map(([id, p]) => [id, { id, ...p }])), edges, rows: grid.length, cols: right - left + 1 };
}
