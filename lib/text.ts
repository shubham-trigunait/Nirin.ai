const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  ndash: '–', mdash: '—', hellip: '…',
};
export function decode(s: string): string {
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (code[0] !== '#') return NAMED[code.toLowerCase()] ?? whole;
    const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}
// Pages and letters come from strangers, so nothing here may take longer than one pass over the text, however it is written.
const lower = (s: string) => s.replace(/[A-Z]+/g, (m) => m.toLowerCase()); // keeps every position the same
/** Finds elements by their opening tag and nearest closing tag. The expression's first group must be the tag's name. */
function* elements(html: string, open: RegExp): Generator<{ from: number; inner: number; close: number; to: number }> {
  const low = lower(html), gone = new Set<string>();
  for (let m = open.exec(html); m; m = open.exec(html)) {
    const name = lower(m[1]);
    if (gone.has(name)) continue;
    const close = low.indexOf(`</${name}`, m.index + 1);
    if (close < 0) { gone.add(name); continue; }
    const inner = low.indexOf('>', m.index) + 1, end = low.indexOf('>', close), to = end < 0 ? html.length : end + 1;
    yield { from: m.index, inner: Math.min(inner || close, close), close, to };
    open.lastIndex = to;
  }
}
const named = (names: string) => new RegExp(`<(${names})(?=[\\s/>])`, 'gi');
/** Removes elements with everything in them, given their names or an expression. */
export function drop(html: string, what: string | RegExp): string {
  let out = '', at = 0;
  for (const e of elements(html, typeof what === 'string' ? named(what) : what)) { out += `${html.slice(at, e.from)} `; at = e.to; }
  return out + html.slice(at);
}
export const inside = (html: string, names: string): string[] => [...elements(html, named(names))].map((e) => html.slice(e.inner, e.close));
export function first(html: string, name: string): string | null { for (const e of elements(html, named(name))) return html.slice(e.inner, e.close); return null; }
export function dropComments(html: string): string {
  let out = '', at = 0;
  for (let i = html.indexOf('<!--'); i >= 0; i = html.indexOf('<!--', at)) { out += `${html.slice(at, i)} `; const end = html.indexOf('-->', i + 4); at = end < 0 ? html.length : end + 3; }
  return out + html.slice(at);
}
/** Feeds often escape HTML twice, so decode, drop tags, then decode what was inside. */
export function plain(html: unknown): string {
  return decode(drop(decode(String(html ?? '')), 'script|style').replace(/<[^<>]*>/g, ' '))
    .replace(/\s+/g, ' ').trim();
}
export function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).trimEnd() + '…';
}
/** One address per piece of content, so the same article found twice is stored once. */
export function canonical(raw: string): string {
  const u = new URL(raw);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only web links are supported');
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|igsh|si$|ref$|ref_src|mc_)/.test(k)) u.searchParams.delete(k);
  u.hostname = u.hostname.toLowerCase();
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
  return u.toString();
}
export const safeUrl = (u: unknown): string | null => {
  try { const p = new URL(String(u)); return /^https?:$/.test(p.protocol) ? p.toString() : null; } catch { return null; }
};
