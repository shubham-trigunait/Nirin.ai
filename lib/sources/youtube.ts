import { getJson } from '../http';
import { clip, decode } from '../text';
import type { Candidate } from '../types';

const API = 'https://www.googleapis.com/youtube/v3';
const call = (path: string, params: Record<string, string>) =>
  getJson(`${API}/${path}?${new URLSearchParams(params)}`, { 'x-goog-api-key': process.env.YOUTUBE_API_KEY! });

export function seconds(iso: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? '');
  return m ? (+(m[1] ?? 0)) * 86400 + (+(m[2] ?? 0)) * 3600 + (+(m[3] ?? 0)) * 60 + (+(m[4] ?? 0)) : 0;
}

/** YouTube has no "this is a Short" flag, so anything up to three minutes counts as one. */
export async function videosById(ids: string[]): Promise<Candidate[]> {
  const out: Candidate[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const data = await call('videos', { part: 'snippet,contentDetails,status', id: ids.slice(i, i + 50).join(','), maxResults: '50' });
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
        body: (v.snippet.description ?? '').slice(0, 6000),
      });
    }
  }
  return out;
}

export async function search(query: string, duration: 'short' | 'medium'): Promise<Candidate[]> {
  const after = new Date(Date.now() - 45 * 86400_000).toISOString();
  const data = await call('search', {
    part: 'id', type: 'video', q: query, videoDuration: duration, videoEmbeddable: 'true',
    order: 'relevance', publishedAfter: after, maxResults: '25', safeSearch: 'strict',
  });
  const found = await videosById((data.items ?? []).map((i: any) => i.id.videoId).filter(Boolean));
  return duration === 'short' ? found.filter((v) => v.format === 'short') : found;
}

const who = (value: string): Record<string, string> => (/^UC[\w-]{22}$/.test(value) ? { id: value } : { forHandle: value.replace(/^@?/, '@') });

export async function findChannel(value: string): Promise<{ id: string; title: string }> {
  const ch = await call('channels', { part: 'snippet', ...who(value) });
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
