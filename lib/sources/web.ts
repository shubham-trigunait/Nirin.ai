import { XMLParser } from 'fast-xml-parser';
import { getJson, getPage } from '../http';
import { clip, decode, dropComments, plain, safeUrl } from '../text';
import type { Candidate } from '../types';

const xml = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '@', processEntities: false, parseTagValue: false,
  isArray: (name) => ['item', 'entry', 'link', 'enclosure', 'media:content', 'media:thumbnail', 'author'].includes(name),
});
const val = (n: any): string => (n == null ? '' : typeof n === 'object' ? String(n['#text'] ?? '') : String(n));
const pickLink = (links: any[] = []): string => {
  const l = links.find((x) => typeof x === 'string') ?? links.find((x) => (x['@rel'] ?? 'alternate') === 'alternate') ?? links[0];
  return decode(typeof l === 'string' ? l : l?.['@href'] ?? val(l));
};

export function parseFeed(text: string, base: string): Candidate[] {
  const doc = xml.parse(text);
  const chan = doc.rss?.channel ?? doc['rdf:RDF']?.channel ?? doc.feed;
  if (!chan) throw new Error('No RSS or Atom feed found there');
  const entries: any[] = chan.item ?? doc['rdf:RDF']?.item ?? chan.entry ?? [];
  const site = plain(val(chan.title)) || new URL(base).hostname;
  const home = safeUrl(pickLink(chan.link)) ?? new URL(base).origin;
  return entries.slice(0, 25).flatMap((e): Candidate[] => {
    const audio = (e.enclosure ?? []).find((x: any) => /^audio\//.test(x['@type'] ?? ''));
    const guid = val(e.guid);
    const url = safeUrl(pickLink(e.link)) ?? safeUrl(guid) ?? (audio ? safeUrl(decode(audio['@url'] ?? '')) : null);
    const title = plain(val(e.title));
    const when = new Date(val(e.pubDate) || val(e.published) || val(e.updated) || val(e['dc:date']));
    if (!url || !title || isNaN(+when)) return [];
    const author = plain(val(e['dc:creator']) || val(e.author?.[0]?.name) || val(e['itunes:author']));
    const image = [...(e['media:thumbnail'] ?? []), ...(e['media:content'] ?? []).filter((m: any) => /^image/.test(m['@medium'] ?? m['@type'] ?? '')),
      ...(e.enclosure ?? []).filter((x: any) => /^image\//.test(x['@type'] ?? ''))][0]?.['@url'] ?? e['itunes:image']?.['@href'];
    return [{
      platform: 'web', format: audio ? 'podcast' : 'article', url, title: clip(title, 200),
      excerpt: clip(plain(val(e.description) || val(e.summary) || val(e['content:encoded']) || val(e.content)), 280),
      creator: author && author.toLowerCase() !== site.toLowerCase() && !author.includes('@') ? `${author}, ${site}` : site,
      creatorUrl: home, thumb: image ? safeUrl(decode(image)) : null,
      embedId: audio ? safeUrl(decode(audio['@url'] ?? '')) : null, publishedAt: when.toISOString(),
      body: plain([val(e['content:encoded']), val(e.content), val(e.description), val(e.summary)].sort((a, b) => b.length - a.length)[0]).slice(0, 20_000),
    }];
  });
}

/** Accepts a feed address or an ordinary page, which usually advertises its feed in the HTML. */
export async function feed(value: string): Promise<Candidate[]> {
  const first = await getPage(/^https?:/.test(value) ? value : `https://${value}`);
  if (!/^(<\?xml[^<>]*>\s*)?(<!doctype html|<html)/i.test(dropComments(first.text.slice(0, 20_000)).trim())) return parseFeed(first.text, first.url);
  const tag = (first.text.match(/<link\b[^<>]{0,4000}>/gi) ?? []).find((t) => /application\/(rss|atom)\+xml/i.test(t));
  const href = tag && /href=["']?([^"'\s>]+)/i.exec(tag)?.[1];
  if (!href) throw new Error('That page has no RSS feed. Try its blog address, or add single links instead');
  const second = await getPage(new URL(decode(href), first.url).toString());
  return parseFeed(second.text, second.url);
}

/** Hacker News is used to find articles. Credit goes to the site that published them, not the person who posted the link. */
export async function hackerNews(query: string): Promise<Candidate[]> {
  const since = Math.floor(Date.now() / 1000 - 14 * 86400);
  const data = await getJson(`https://hn.algolia.com/api/v1/search?${new URLSearchParams({
    query, tags: 'story', numericFilters: `points>40,created_at_i>${since}`, hitsPerPage: '20',
  })}`);
  return (data.hits ?? []).flatMap((h: any): Candidate[] => {
    const url = safeUrl(h.url);
    if (!url || /(^|\.)(youtube\.com|youtu\.be|x\.com|twitter\.com)$/.test(new URL(url).hostname)) return [];
    const u = new URL(url);
    return [{
      platform: 'web', format: 'article', url, title: clip(decode(h.title), 200), excerpt: '',
      creator: u.hostname.replace(/^www\./, ''), creatorUrl: u.origin, thumb: null, embedId: null, publishedAt: h.created_at,
    }];
  });
}
