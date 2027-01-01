import { getJson, getPage } from '../http';
import { clip, decode, first, plain, safeUrl } from '../text';
import type { Candidate } from '../types';
import { videosById } from './youtube';

export function identify(raw: string): Pick<Candidate, 'platform' | 'embedId' | 'format' | 'url'> {
  const u = new URL(raw);
  const host = u.hostname.replace(/^(www|m|mobile)\./, '');
  const path = u.pathname;
  if (host === 'youtu.be' || host === 'youtube.com') {
    const id = host === 'youtu.be' ? path.slice(1) : u.searchParams.get('v') ?? /^\/(?:shorts|live|embed)\/([\w-]+)/.exec(path)?.[1];
    if (!id || !/^[\w-]{11}$/.test(id)) throw new Error('That YouTube link does not point to a video');
    const short = path.startsWith('/shorts/');
    return { platform: 'youtube', embedId: id, format: short ? 'short' : 'video', url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}` };
  }
  if (host === 'instagram.com') {
    const m = /\/(reels?|p|tv)\/([\w-]+)/.exec(path);
    if (!m) throw new Error('Use the link to a single Instagram reel or post');
    const reel = m[1] !== 'p';
    return { platform: 'instagram', embedId: m[2], format: reel ? 'short' : 'post', url: `https://www.instagram.com/${reel ? 'reel' : 'p'}/${m[2]}/` };
  }
  if (host === 'x.com' || host === 'twitter.com') {
    const m = /^\/(\w+)\/status\/(\d+)/.exec(path);
    if (!m) throw new Error('Use the link to a single X post');
    return { platform: 'x', embedId: m[2], format: 'post', url: `https://x.com/${m[1]}/status/${m[2]}` };
  }
  if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
    const m = /(activity|share|ugcPost)[:-](\d{15,})/.exec(decodeURIComponent(path));
    if (m) return { platform: 'linkedin', embedId: `urn:li:${m[1]}:${m[2]}`, format: 'post', url: `https://www.linkedin.com/feed/update/urn:li:${m[1]}:${m[2]}/` };
    if (path.startsWith('/pulse/')) return { platform: 'linkedin', embedId: null, format: 'article', url: `https://www.linkedin.com${path}` };
    throw new Error('Use the link to a single LinkedIn post (Copy link to post)');
  }
  return { platform: 'web', embedId: null, format: 'article', url: raw };
}

/** Add one link by hand. Instagram and LinkedIn do not share titles or names, so those come from the form. */
export async function fromLink(raw: string, title: string, creator: string): Promise<Candidate> {
  const id = identify(raw);
  const now = new Date().toISOString();
  const c: Candidate = { ...id, title, creator, creatorUrl: null, excerpt: '', thumb: null, publishedAt: now };
  if (id.platform === 'youtube') {
    if (process.env.YOUTUBE_API_KEY) {
      const [v] = await videosById([id.embedId!]);
      if (!v) throw new Error('That video is private, live, or does not allow embedding');
      return { ...v, title: title || v.title, creator: creator || v.creator };
    }
    const o = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(id.url)}`);
    Object.assign(c, { title: title || o.title, creator: creator || o.author_name, creatorUrl: safeUrl(o.author_url), thumb: safeUrl(o.thumbnail_url) });
  } else if (id.platform === 'x') {
    const o = await getJson(`https://publish.x.com/oembed?omit_script=1&url=${encodeURIComponent(id.url)}`);
    const text = plain(/<p[^>]*>([\s\S]*?)<\/p>/.exec(o.html ?? '')?.[1]);
    Object.assign(c, { title: title || clip(text || `Post by ${o.author_name}`, 120), excerpt: clip(text, 280), creator: creator || o.author_name, creatorUrl: safeUrl(o.author_url) });
  } else if (id.platform === 'web') {
    const page = await getPage(raw);
    const metas = (page.text.slice(0, 400_000).match(/<meta\b[^<>]{0,4000}>/gi) ?? []).slice(0, 300);
    const meta = (...names: string[]) => {
      for (const n of names) {
        const tag = metas.find((t) => new RegExp(`(?:property|name)=["']${n}["']`, 'i').test(t));
        const v = tag && /content=(?:"([^"]*)"|'([^']*)')/i.exec(tag);
        if (v) return decode(v[1] ?? v[2]).trim();
      }
      return '';
    };
    const u = new URL(page.url);
    const when = new Date(meta('article:published_time'));
    Object.assign(c, {
      title: title || clip(meta('og:title') || plain((first(page.text, 'title') ?? '').slice(0, 1000)), 200),
      excerpt: clip(meta('og:description', 'description'), 280),
      creator: creator || [meta('author'), meta('og:site_name') || u.hostname.replace(/^www\./, '')].filter(Boolean).join(', '),
      creatorUrl: u.origin, thumb: safeUrl(meta('og:image')), publishedAt: isNaN(+when) ? now : when.toISOString(),
    });
  }
  if (!c.title || !c.creator) throw new Error(`${id.platform === 'linkedin' ? 'LinkedIn' : id.platform === 'instagram' ? 'Instagram' : 'This site'} does not share the title or owner. Fill in both fields and add it again`);
  return c;
}
