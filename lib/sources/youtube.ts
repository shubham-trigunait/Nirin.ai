import { getJson } from '../http';
import { clip, decode } from '../text';
import type { Candidate } from '../types';

const API = 'https://www.googleapis.com/youtube/v3';
/** With a person's own connection (token) no API key is needed. */
type Token = string | undefined;
const call = (path: string, params: Record<string, string>, token?: Token) =>
  getJson(`${API}/${path}?${new URLSearchParams(params)}`, token ? { authorization: `Bearer ${token}` } : { 'x-goog-api-key': process.env.YOUTUBE_API_KEY! });

export function seconds(iso: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? '');
  return m ? (+(m[1] ?? 0)) * 86400 + (+(m[2] ?? 0)) * 3600 + (+(m[3] ?? 0)) * 60 + (+(m[4] ?? 0)) : 0;
}

/** YouTube has no "this is a Short" flag, so anything up to three minutes counts as one. */
export async function videosById(ids: string[], token?: Token): Promise<Candidate[]> {
  const out: Candidate[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const data = await call('videos', { part: 'snippet,contentDetails,status,statistics', id: ids.slice(i, i + 50).join(','), maxResults: '50' }, token);
    for (const v of data.items ?? []) {
      const len = seconds(v.contentDetails?.duration);
      if (!len || v.status?.embeddable === false || v.snippet.liveBroadcastContent !== 'none') continue;
      if (v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') continue;
      const short = len <= 180;
      const t = v.snippet.thumbnails ?? {};
      out.push({
        platform: 'youtube', format: short ? 'short' : 'video', embedId: v.id,
        url: short ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`,
        title: decode(v.snippet.title), excerpt: clip((v.snippet.description ?? '').replace(/\s+/g, ' ').trim(), 280),
        creator: decode(v.snippet.channelTitle), creatorUrl: `https://www.youtube.com/channel/${v.snippet.channelId}`,
        thumb: (t.maxres ?? t.standard ?? t.high ?? t.medium)?.url ?? null, publishedAt: v.snippet.publishedAt,
        body: (v.snippet.description ?? '').slice(0, 6000), views: Number(v.statistics?.viewCount) || 0,
      });
    }
  }
  return out;
}

export async function search(query: string, duration: 'short' | 'medium', token?: Token, when?: { after: string; before: string }): Promise<Candidate[]> {
  const after = when?.after ?? new Date(Date.now() - 45 * 86400_000).toISOString();
  const data = await call('search', {
    part: 'id', type: 'video', q: query, videoDuration: duration, videoEmbeddable: 'true',
    order: 'relevance', publishedAfter: after, ...(when && { publishedBefore: when.before }), maxResults: '25', safeSearch: 'strict', relevanceLanguage: 'en',
  }, token);
  const found = await videosById((data.items ?? []).map((i: any) => i.id.videoId).filter(Boolean), token);
  return duration === 'short' ? found.filter((v) => v.format === 'short') : found;
}

const who = (value: string): Record<string, string> => (/^UC[\w-]{22}$/.test(value) ? { id: value } : { forHandle: value.replace(/^@?/, '@') });

export async function findChannel(value: string, token?: Token): Promise<{ id: string; title: string }> {
  const ch = await call('channels', { part: 'snippet', ...who(value) }, token);
  if (!ch.items?.[0]) throw new Error('No channel found with that name. Check the @handle on its YouTube page');
  return { id: ch.items[0].id, title: decode(ch.items[0].snippet.title) };
}

export async function channel(value: string): Promise<Candidate[]> {
  const ch = await call('channels', { part: 'contentDetails', ...who(value) });
  const uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw new Error('No channel found with that handle or ID');
  const list = await call('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '15' });
  return videosById((list.items ?? []).map((i: any) => i.contentDetails.videoId));
}

/** Up to a hundred uploads of one channel, newest first. */
export async function uploads(id: string): Promise<Candidate[]> {
  const ids: string[] = []; let page = '';
  for (let n = 0; n < 2; n++) {
    const list = await call('playlistItems', { part: 'contentDetails', playlistId: `UU${id.slice(2)}`, maxResults: '50', ...(page && { pageToken: page }) });
    ids.push(...(list.items ?? []).map((i: any) => i.contentDetails.videoId)); page = list.nextPageToken ?? ''; if (!page) break;
  }
  return videosById([...new Set(ids)]);
}

/** Newest uploads of many channels. A channel's uploads playlist is its ID with UU in place of UC. */
export async function latest(channels: string[], token: string, each = 5): Promise<Candidate[]> {
  const ids: string[] = [], queue = [...channels];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const list = await call('playlistItems', { part: 'contentDetails', playlistId: `UU${c.slice(2)}`, maxResults: String(each) }, token).catch((e) => { if (/^404/.test(e.message)) return { items: [] }; throw e; });
      ids.push(...(list.items ?? []).map((i: any) => i.contentDetails.videoId));
    }
  }));
  return videosById([...new Set(ids)], token);
}

export type Channel = { id: string; title: string };
/** Who the person is, whom they follow, and whose videos they like most. The liked videos themselves are not kept. */
export async function account(token: string): Promise<{ id: string; name: string; follows: Channel[]; likes: Channel[] }> {
  const [mine, subs, liked] = await Promise.all([
    call('channels', { part: 'snippet', mine: 'true' }, token),
    call('subscriptions', { part: 'snippet', mine: 'true', order: 'relevance', maxResults: '50' }, token).catch(() => ({ items: [] })),
    call('videos', { part: 'snippet', myRating: 'like', maxResults: '50' }, token).catch(() => ({ items: [] })),
  ]);
  const count = new Map<string, Channel & { n: number }>();
  for (const v of liked.items ?? []) { const id = v.snippet.channelId, was = count.get(id); count.set(id, { id, title: decode(v.snippet.channelTitle), n: (was?.n ?? 0) + 1 }); }
  return {
    id: String(mine.items?.[0]?.id ?? ''), name: decode(mine.items?.[0]?.snippet?.title ?? 'your account'),
    follows: (subs.items ?? []).map((s: any) => ({ id: s.snippet.resourceId.channelId, title: decode(s.snippet.title) })),
    likes: [...count.values()].sort((a, b) => b.n - a.n),
  };
}
