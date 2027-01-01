import { q } from './db';
import { FORMATS, PLATFORMS, type FeedItem } from './types';

export const PAGE = 10;
export type Filters = { topic?: string; format?: string; from?: string; saved?: string };

export function cleanFilters(f: Record<string, string | string[] | undefined>): Filters {
  const s = (k: string) => (typeof f[k] === 'string' ? (f[k] as string) : undefined);
  const out: Filters = {};
  if (/^\d{1,8}$/.test(s('topic') ?? '')) out.topic = s('topic');
  if (Object.hasOwn(FORMATS, s('format') ?? '')) out.format = s('format');
  if (Object.hasOwn(PLATFORMS, s('from') ?? '')) out.from = s('from');
  if (s('saved') === '1') out.saved = '1';
  return out;
}

/** Order: usefulness plus votes, minus age, with repeats from one creator pushed down. */
export async function getFeed(f: Filters, visitor: string, offset = 0): Promise<FeedItem[]> {
  const rows = await q<any>(
    `with live as (
       select i.*, t.name as topic, t.color,
         coalesce(me.vote, 0) as vote, coalesce(me.saved, false) as saved, me.updated_at as touched,
         i.score + greatest(-30, least(25, 4 * coalesce((select sum(vote) from reactions r where r.item_id = i.id), 0)))
           - 1.5 * extract(epoch from now() - i.published_at) / 86400 as heat
       from items i join topics t on t.id = i.topic_id
       left join reactions me on me.item_id = i.id and me.visitor = $1
       where i.status = 'published' and ($2::int is null or i.topic_id = $2::int)
         and ($3::text is null or i.format = $3::text) and ($4::text is null or i.platform = $4::text)
         and ($5::boolean is false or me.saved)
     ), spread as (select *, heat - 9 * (row_number() over (partition by creator order by heat desc, id) - 1) as place from live)
     select id, platform, url, title, excerpt, creator, creator_url, thumb, embed_id, format, reason, published_at, topic, color, vote, saved
     from spread order by case when $5::boolean then extract(epoch from touched) end desc nulls last, place desc, id desc limit ${PAGE} offset $6::int`,
    [visitor, f.topic ? Number(f.topic) : null, f.format ?? null, f.from ?? null, f.saved === '1', offset]);
  return rows.map((r) => ({ ...r, published_at: new Date(r.published_at).toISOString() }));
}
