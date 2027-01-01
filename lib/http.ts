import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export async function getJson(url: string, headers: Record<string, string> = {}): Promise<any> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000), cache: 'no-store' });
  const body: any = await res.json().catch(() => null);
  if (!res.ok) {
    const why = body?.error?.message ?? body?.detail ?? body?.title ?? res.statusText;
    throw new Error(`${res.status}: ${String(why).replace(/<[^>]+>/g, '').slice(0, 200)}`);
  }
  return body;
}

export function isPrivateIp(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/i, '');
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168);
  }
  return !/^[23]/.test(ip); // public IPv6 space is 2000::/3
}

/** Fetch a page someone typed in, refusing addresses inside the host's own network at every redirect. */
export async function getPage(start: string): Promise<{ text: string; url: string }> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) throw new Error('Only web links are supported');
    const host = u.hostname.replace(/^\[|\]$/g, '');
    const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((r) => r.address);
    if (ips.some(isPrivateIp)) throw new Error('That address is not public');
    const res = await fetch(url, {
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: { 'user-agent': 'NirinBot/1.0 (+https://nirin.in/about)', accept: 'application/rss+xml, application/atom+xml, text/html, */*;q=0.8' },
    });
    const next = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && next) { url = new URL(next, url).toString(); continue; }
    if (!res.ok) throw new Error(`${res.status}: the site refused or has no such page`);
    const reader = res.body!.getReader();
    const chunks: Uint8Array[] = [];
    for (let size = 0; size < 8_000_000;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); size += value.length;
    }
    reader.cancel().catch(() => {});
    return { text: Buffer.concat(chunks).toString('utf8'), url };
  }
  throw new Error('Too many redirects');
}

const SHORTENERS = /^(lnkd\.in|t\.co|bit\.ly|(www\.)?instagram\.com)$/;
/** Apps often share shortened links. Follows their redirects without reading any page. Instagram is included only for its /share/ links. */
export async function resolveShort(link: string): Promise<string> {
  let url = link;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(url);
    if (!SHORTENERS.test(u.hostname) || (u.hostname.endsWith('instagram.com') && !u.pathname.startsWith('/share/'))) return url;
    const res = await fetch(url, { method: 'HEAD', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(8_000) }).catch(() => null);
    const next = res?.headers.get('location');
    if (!next) break;
    url = new URL(next, url).toString();
  }
  if (SHORTENERS.test(new URL(url).hostname) && !/^\/(reel|p|tv)\//.test(new URL(url).pathname)) throw new Error('That short link could not be opened. Open the post and share it from there');
  return url;
}
