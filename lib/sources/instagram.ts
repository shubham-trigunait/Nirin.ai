import { getJson } from '../http';
import { clip } from '../text';
import type { Candidate } from '../types';

/** Business Discovery: public posts from a named business or creator account. Personal accounts are not available. */
export async function creator(value: string): Promise<Candidate[]> {
  const name = value.replace(/^@/, '').trim();
  if (!/^[\w.]{1,30}$/.test(name)) throw new Error('That is not a valid Instagram username');
  const fields = `business_discovery.username(${name}){username,name,media.limit(15){caption,media_type,media_product_type,permalink,timestamp}}`;
  const data = await getJson(
    `https://graph.facebook.com/v25.0/${process.env.INSTAGRAM_USER_ID}?${new URLSearchParams({ fields })}`,
    { authorization: `Bearer ${process.env.INSTAGRAM_TOKEN}` });
  const who = data.business_discovery;
  return (who?.media?.data ?? []).flatMap((m: any): Candidate[] => {
    const code = /\/(?:reel|p|tv)\/([\w-]+)/.exec(m.permalink ?? '')?.[1];
    if (!code) return [];
    const caption = (m.caption ?? '').replace(/\s+/g, ' ').trim();
    return [{
      platform: 'instagram', format: m.media_type === 'VIDEO' ? 'short' : 'post', embedId: code, url: m.permalink,
      title: clip((m.caption ?? '').split('\n')[0].trim() || `Post by ${who.name || who.username}`, 120), excerpt: clip(caption, 280),
      creator: who.name || who.username, creatorUrl: `https://www.instagram.com/${who.username}/`,
      thumb: null, // Instagram image links expire within days; the official embed is used instead.
      publishedAt: new Date(m.timestamp).toISOString(),
    }];
  });
}
