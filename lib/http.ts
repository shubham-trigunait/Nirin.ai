import { net } from './net';
export { isPrivateIp } from './net';

export async function getJson(url: string, headers: Record<string, string> = {}): Promise<any> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000), cache: 'no-store' });
  const body: any = await res.json().catch(() => null);
  if (!res.ok) {
    const why = body?.error?.message ?? body?.detail ?? body?.title ?? res.statusText;
    throw new Error(`${res.status}: ${String(why).replace(/<[^<>]*>/g, '').slice(0, 200)}`);
  }
  return body;
}

/** Fetch a page someone typed in, refusing addresses inside the host's own network at every redirect. */
export async function getPage(start: string): Promise<{ text: string; url: string }> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const res = await net.ask(new URL(url), 'GET');
    if (res.status >= 300 && res.status < 400 && res.location) { url = new URL(res.location, url).toString(); continue; }
    if (res.status < 200 || res.status >= 300) throw new Error(`${res.status}: the site refused or has no such page`);
    return { text: res.text, url };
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
    const next = (await net.ask(u, 'HEAD').catch(() => null))?.location;
    if (!next) break;
    url = new URL(next, url).toString();
  }
  if (SHORTENERS.test(new URL(url).hostname) && !/^\/(reel|p|tv)\//.test(new URL(url).pathname)) throw new Error('That short link could not be opened. Open the post and share it from there');
  return url;
}
