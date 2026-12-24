import type { Dict } from '@/shared/i18n';
/** { id: ['a', 'b'] } with fields ['name', 'desc'] becomes { 'prefix.id.name': 'a', 'prefix.id.desc': 'b' }. */
export function table(prefix: string, fields: readonly string[], rows: Record<string, readonly string[]>): Dict {
  const d: Dict = {};
  for (const [id, row] of Object.entries(rows)) fields.forEach((f, i) => { d[`${prefix}.${id}.${f}`] = row[i] ?? ''; });
  return d;
}
/** Numbered lines: ['a', 'b'] becomes { 'prefix.0': 'a', 'prefix.1': 'b' }. */
export function lines(prefix: string, rows: readonly string[]): Dict {
  return Object.fromEntries(rows.map((s, i) => [`${prefix}.${i}`, s]));
}
