import { getJson } from '../http';
import { clip, decode } from '../text';
import type { Candidate } from '../types';

/** X bills for every post returned, so only posts newer than the last run are requested, ten at a time. */
export async function search(query: string, since: Date | null): Promise<Candidate[]> {
  const floor = Date.now() - 6.9 * 86400_000;
  const data = await getJson(`https://api.x.com/2/tweets/search/recent?${new URLSearchParams({
    query: `${query} -is:retweet -is:reply`, max_results: '10',
    start_time: new Date(Math.max(floor, since?.getTime() ?? 0)).toISOString(),
    'tweet.fields': 'created_at,author_id,possibly_sensitive', expansions: 'author_id', 'user.fields': 'name,username',
  })}`, { authorization: `Bearer ${process.env.X_BEARER_TOKEN}` });
  const users = new Map<string, any>((data.includes?.users ?? []).map((u: any) => [u.id, u]));
  return (data.data ?? []).flatMap((t: any): Candidate[] => {
    const u = users.get(t.author_id);
    if (!u) return [];
    const text = decode(t.text).replace(/https:\/\/t\.co\/\w+/g, '').replace(/\s+/g, ' ').trim();
    return [{
      platform: 'x', format: 'post', embedId: t.id, url: `https://x.com/${u.username}/status/${t.id}`,
      title: clip(text || `Post by ${u.name}`, 120), excerpt: clip(text, 280), creator: u.name,
      creatorUrl: `https://x.com/${u.username}`, thumb: null, publishedAt: t.created_at, adult: !!t.possibly_sensitive,
    }];
  });
}
export const account = (name: string, since: Date | null) => {
  const user = name.replace(/^@/, '').trim();
  if (!/^\w{1,15}$/.test(user)) throw new Error('That is not a valid X username');
  return search(`from:${user}`, since);
};
