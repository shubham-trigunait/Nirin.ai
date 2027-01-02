import { q } from './db';
import { weights } from './persona';
import { introBullets } from './summary';
import { FORMATS, PLATFORMS, type FeedItem } from './types';
import type { Profile } from './visitor';

export const PAGE = 10;
export type Filters = { format?: string; from?: string; saved?: string };

export function cleanFilters(f: Record<string, unknown>): Filters {
  const s = (k: string) => (typeof f[k] === 'string' ? (f[k] as string) : '');
  const out: Filters = {};
  if (Object.hasOwn(FORMATS, s('format'))) out.format = s('format');
  if (Object.hasOwn(PLATFORMS, s('from'))) out.from = s('from');
  if (s('saved') === '1') out.saved = '1';
  return out;
}

type Ask = { visitor: string; profile: Profile; filters?: Filters; exclude?: number[]; only?: number; tags?: string[]; limit?: number; since?: string };

/**
 * Order: usefulness, votes, what the person told us and who they follow, where they live, minus age and what they have already seen.
 * Only topics they chose are included. What was found for a topic someone added (finds) is matched to its owner here, and shown to nobody else. Repeats from one creator are pushed down.
 */
export async function getFeed({ visitor, profile, filters = {}, exclude = [], only, tags, limit = PAGE, since }: Ask): Promise<FeedItem[]> {
  const rows = await q<any>(
    `with live as (
       select i.*, coalesce(f.name, case when shown.second then t2.name end, t.name) as topic, coalesce(f.color, case when shown.second then t2.color end, t.color) as color, f.why, coalesce(me.vote, 0) as vote, coalesce(me.saved, false) as saved, me.updated_at as touched,
         coalesce(f.score, i.score) + greatest(-30, least(25, 4 * coalesce((select sum(vote) from reactions r where r.item_id = i.id), 0)))
           + greatest(-40, least(45, coalesce((select sum(w.value::int) from jsonb_each_text($5::text::jsonb) w
               where position(' ' || w.key || ' ' in i.tags || ' f:' || i.format || ' ') > 0), 0)))
           + case when exists (select 1 from follows f where f.visitor = $1 and f.via <> 'hidden' and lower(rtrim(f.url, '/')) = lower(rtrim(coalesce(i.creator_url, ''), '/'))) then 25 else 0 end
           + case when i.owner = $1 or exists (select 1 from picks k where k.visitor = $1 and k.item_id = i.id) or f.id is not null then 18 else 0 end
           + case when exists (select 1 from users u where u.id = $1 and u.city <> '' and (position(' ' || lower(u.city) || ' ' in words.said) > 0 or position(' ' || lower(u.country) || ' ' in words.said) > 0)) then 12 else 0 end
           - case when exists (select 1 from views v where v.visitor = $1 and v.item_id = i.id and v.at < $6::timestamptz) then 70 else 0 end
           - case when me.vote = -1 then 200 else 0 end
           - 1.5 * extract(epoch from now() - i.published_at) / 86400 as heat
       from items i left join topics t on t.id = i.topic_id and (t.owner is null or t.owner = $1)
       left join topics t2 on t2.id = i.topic2 and t2.owner is null
       cross join lateral (select $7::text <> '[]' and t2.id in (select value::int from jsonb_array_elements_text($7::text::jsonb)) and (t.id is null or t.id not in (select value::int from jsonb_array_elements_text($7::text::jsonb))) as second) shown
       left join lateral (select o.id, o.name, o.color, d.score, d.reason as why from finds d join topics o on o.id = d.topic_id
         where d.item_id = i.id and o.owner = $1 and ($7::text = '[]' or o.id in (select value::int from jsonb_array_elements_text($7::text::jsonb))) order by d.score desc, o.id limit 1) f on true
       cross join lateral (select ' ' || regexp_replace(lower(i.title || ' ' || i.excerpt), '[^[:alnum:]]+', ' ', 'g') || ' ' as said) words
       left join reactions me on me.item_id = i.id and me.visitor = $1
       where (case when $4::boolean then me.saved and (i.status in ('published', 'private', 'mail', 'found') or (i.status = 'rejected' and i.score > 0)) else (i.status in ('published', 'mail') and t.id is not null) or (f.id is not null and i.status <> 'hidden') end)
         and (i.owner is null or i.owner = $1)
         and ($2::text is null or i.format = $2::text) and ($3::text is null or i.platform = $3::text)
         and ($4::boolean or $8::int is not null or $7::text = '[]' or f.id is not null or i.topic_id in (select value::int from jsonb_array_elements_text($7::text::jsonb)) or i.topic2 in (select value::int from jsonb_array_elements_text($7::text::jsonb)))
         and ($8::int is null or i.id = $8::int)
         and i.id not in (select value::int from jsonb_array_elements_text($9::text::jsonb))
         and ($10::text = '[]' or exists (select 1 from jsonb_array_elements_text($10::text::jsonb) x where position(' ' || x.value || ' ' in i.tags) > 0))
     ), spread as (select *, heat - 9 * (row_number() over (partition by creator order by heat desc, id) - 1) as place from live)
     select id, platform, url, title, excerpt, creator, creator_url, thumb, embed_id, format, coalesce(nullif(why, ''), reason) as reason, bullets, published_at, topic, color, vote, saved
     from spread order by case when $4::boolean then extract(epoch from touched) end desc nulls last, place desc, id desc limit ${Math.min(60, limit)}`,
    [visitor, filters.format ?? null, filters.from ?? null, filters.saved === '1', JSON.stringify(weights(profile.answers, Object.keys(profile.goals))),
      since ?? new Date().toISOString(), JSON.stringify(profile.topics), only ?? null, JSON.stringify(exclude), JSON.stringify(tags ?? [])]);
  return rows.map((r) => {
    const bullets = r.bullets ? JSON.parse(r.bullets) : null, intro = introBullets(r.excerpt);
    return { ...r, bullets: bullets ?? (intro.length || !r.reason ? intro : [`${r.reason.replace(/[.\s]+$/, '')}.`]), summarised: !!bullets, published_at: new Date(r.published_at).toISOString() };
  });
}
