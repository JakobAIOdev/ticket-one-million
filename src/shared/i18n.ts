/** Tiny i18n: modules register dictionaries, everyone calls t(). */
export type Lang = 'de' | 'en';
export type Dict = Record<string, string>;
const dicts: Record<Lang, Dict> = { de: {}, en: {} };
let lang: Lang = 'en';
const listeners = new Set<() => void>();
export function register(l: Lang, d: Dict): void { Object.assign(dicts[l], d); }
export function setLang(l: Lang): void { if (l === lang) return; lang = l; listeners.forEach((f) => f()); }
export function getLang(): Lang { return lang; }
export function onLang(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
/** Placeholders: "{name}". Missing keys return the key, so gaps are visible. */
export function t(key: string, params?: Record<string, string | number>): string {
  const s = dicts[lang][key] ?? dicts.en[key] ?? key;
  return params ? s.replace(/\{(\w+)\}/g, (m, k: string) => String(params[k] ?? m)) : s;
}
/** 999 → "999", 18700 → "18,7 Tsd." (de) / "18.7K" (en). */
export function fmt(n: number): string {
  const de = lang === 'de'; const loc = de ? 'de-AT' : 'en-US';
  const a = Math.abs(n);
  if (a < 10_000) return Math.floor(n).toLocaleString(loc);
  const units: [number, string][] = de
    ? [[1e12, ' Bio.'], [1e9, ' Mrd.'], [1e6, ' Mio.'], [1e3, ' Tsd.']]
    : [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  const [d, u] = units.find(([d]) => a >= d * 0.99995)!;
  return (n / d).toLocaleString(loc, { maximumFractionDigits: 1 }) + u;
}
/** Always all digits, for the big counter. */
export function fmtFull(n: number): string { return Math.ceil(n).toLocaleString(lang === 'de' ? 'de-DE' : 'en-US'); }
