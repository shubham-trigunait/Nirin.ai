import { q } from './db';
import { mix, shareFor } from './mix';
import { LIVE } from './post';
import { weights } from './persona';
import { introBullets } from './summary';
import { NONE, tasteOf } from './taste';
import { FORMATS, PLATFORMS, type FeedItem } from './types';
import type { Profile } from './visitor';

export const PAGE = 10;
const NEW_DAYS = 3;
export type Filters = { format?: string; from?: string; saved?: string; /** Only what other people share. */ shared?: string; /** Only this topic. The caller checks that it is theirs to see. */ topic?: number };

export function cleanFilters(f: Record<string, unknown>): Filters {
  const s = (k: string) => (typeof f[k] === 'string' ? (f[k] as string) : '');
  const out: Filters = {};
  if (Object.hasOwn(FORMATS, s('format'))) out.format = s('format');
  if (Object.hasOwn(PLATFORMS, s('from'))) out.from = s('from');
  if (s('saved') === '1') out.saved = '1';
  if (s('shared') === '1') out.shared = '1';
  return out;
}

type Ask = { visitor: string; profile: Profile; filters?: Filters; exclude?: number[]; only?: number; tags?: string[]; limit?: number; since?: string; /** Only what this person shares, newest first, whatever the topic. */ person?: string; offset?: number };

/**
 * Order: usefulness, votes, what the person told us and who they follow, where they live, minus age and what they have already seen.
 * Older videos that are still worth watching (lib/explore.ts) age from the day Nirin found them, and slowly.
 * A topic added in the last few days comes first, with its best unseen items, and stays a little ahead after that. No topic can crowd out the others.
 * Only topics they chose are included. What was found for a topic someone added (finds) is matched to its owner here, and shown to nobody else. Repeats from one creator are pushed down.
 * What someone finishes, saves, shares and skips moves a post by at most 25 points (lib/taste.ts), so a usefulness score still decides what is good.
 * In the feed itself, YouTube Shorts are then spread through each page, more or fewer of them by what the person finishes (lib/mix.ts).
 * What someone shared themselves is on their profile and in their Library, not in their own feed.
 * Things people share (see lib/post.ts) appear to those who follow the topic they were shared under, near the top while they are new, though no one person can fill the feed.
 */
export async function getFeed({ visitor, profile, filters = {}, exclude = [], only, tags, limit = PAGE, since, person, offset = 0 }: Ask): Promise<FeedItem[]> {
  // Newest first. They take turns at the top, with up to four items each and about eight in all.
  const fresh = Object.entries(profile.added ?? {}).filter(([, at]) => +new Date(at) > Date.now() - NEW_DAYS * 86400_000).sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => Number(id));
  const each = Math.max(1, Math.min(4, Math.floor(8 / (fresh.length || 1))));
  const size = Math.min(60, limit), blend = !only && !tags?.length && !person && !filters.format && !filters.from && !filters.saved && !filters.shared;
  const from = since ?? new Date().toISOString(), taste = filters.saved || person || only ? NONE : await tasteOf(visitor, from);
  const part = blend ? shareFor(visitor, profile.answers) : 0;
  const rows = await q<any>(
    `with live as (
       select i.*, coalesce(f.name, case when shown.second or fresh.second then t2.name end, case when by.own then sh.name end, t.name) as topic, coalesce(f.color, case when shown.second or fresh.second then t2.color end, case when by.own then sh.color end, t.color) as color, f.why, coalesce(me.vote, 0) as vote, coalesce(me.saved, false) as saved, me.updated_at as touched,
         greatest(coalesce(f.score, i.score), case when sh.username is not null then case when sh.topic_id is null then 70 else 78 end else 0 end) + case when sh.at > now() - interval '3 days' and not sh.mine then 18 else 0 end + greatest(-30, least(25, 4 * coalesce((select sum(vote) from reactions r where r.item_id = i.id), 0)))
           + greatest(-40, least(45, coalesce((select sum(w.value::int) from jsonb_each_text($5::text::jsonb) w
               where position(' ' || w.key || ' ' in i.tags || ' f:' || i.format || ' ') > 0), 0)))
           + case when exists (select 1 from follows f where f.visitor = $1 and f.via <> 'hidden' and lower(rtrim(f.url, '/')) = lower(rtrim(coalesce(i.creator_url, ''), '/'))) then 25 else 0 end
           + case when i.owner = $1 or exists (select 1 from picks k where k.visitor = $1 and k.item_id = i.id) or f.id is not null then 18 else 0 end
           + case when exists (select 1 from users u where u.id = $1 and u.city <> '' and (position(' ' || lower(u.city) || ' ' in words.said) > 0 or position(' ' || lower(u.country) || ' ' in words.said) > 0)) then 12 else 0 end
           - case when exists (select 1 from views v where v.visitor = $1 and v.item_id = i.id and v.at < $6::timestamptz) then 70 else 0 end
           - case when me.vote = -1 then 200 else 0 end
           + greatest(-25, least(25, coalesce(greatest((liked.by->'topics'->>(i.topic_id::text))::real, (liked.by->'topics'->>(i.topic2::text))::real), 0) + coalesce((liked.by->'creators'->>lower(i.creator))::real, 0) + coalesce((liked.by->'formats'->>(i.platform || '/' || i.format))::real, 0)
               + greatest(-8, least(8, coalesce((select sum(g.value::real) from jsonb_each_text(liked.by->'tags') g where position(' ' || g.key || ' ' in i.tags) > 0), 0)))))
           + case when i.created_at > (liked.by->>'last')::timestamptz then 6 else 0 end
           - case when i.lasting then 6 + least(20, 0.4 * extract(epoch from now() - greatest(i.created_at, sh.at)) / 86400) else 1.5 * extract(epoch from now() - greatest(i.published_at, sh.at)) / 86400 end as heat,
         coalesce(f.id, case when shown.second then t2.id end, case when by.own then sh.topic_id end, t.id) as under,
         case when f.id in (select value::int from jsonb_array_elements_text($11::text::jsonb)) then f.id when t.id in (select value::int from jsonb_array_elements_text($11::text::jsonb)) then t.id when t2.id in (select value::int from jsonb_array_elements_text($11::text::jsonb)) then t2.id when sh.topic_id in (select value::int from jsonb_array_elements_text($11::text::jsonb)) then sh.topic_id end as novel,
         case when sh.username is not null then json_build_object('username', sh.username, 'photo', sh.photo, 'mine', sh.mine, 'more', sh.n - 1) end as shared_by, sh.username as sharer, sh.at as shared_at,
         exists (select 1 from shares s where s.item_id = i.id and s.visitor = $1 and s.state in ${LIVE}) as posted,
         exists (select 1 from views v where v.visitor = $1 and v.item_id = i.id and v.at < $6::timestamptz) as seen,
         liked.by->'met' <> '[]'::jsonb and i.score >= 60 and i.owner is null and not (liked.by->'met' ? lower(i.creator)) as fresh_maker, coalesce((liked.by->'seen'->>(i.topic_id::text))::int, 0) as met_topic
       from items i cross join (select $15::text::jsonb as by) liked left join topics t on t.id = i.topic_id and (t.owner is null or t.owner = $1)
       left join topics t2 on t2.id = i.topic2 and t2.owner is null
       cross join lateral (select $7::text <> '[]' and t2.id in (select value::int from jsonb_array_elements_text($7::text::jsonb)) and (t.id is null or t.id not in (select value::int from jsonb_array_elements_text($7::text::jsonb))) as second) shown
       cross join lateral (select t2.id in (select value::int from jsonb_array_elements_text($11::text::jsonb)) and (t.id is null or t.id not in (select value::int from jsonb_array_elements_text($11::text::jsonb))) as second) fresh
       left join lateral (select o.id, o.name, o.color, d.score, d.reason as why from finds d join topics o on o.id = d.topic_id
         where d.item_id = i.id and o.owner = $1 and ($7::text = '[]' or o.id in (select value::int from jsonb_array_elements_text($7::text::jsonb))) order by d.score desc, o.id limit 1) f on true
       left join lateral (select s.topic_id, st.name, st.color, s.created_at as at, u.username, u.photo, u.id = $1 as mine, (count(*) over ())::int as n
         from shares s join users u on u.id = s.visitor and u.username is not null left join topics st on st.id = s.topic_id
         where s.item_id = i.id and s.state in ${LIVE} and not exists (select 1 from mutes m where m.visitor = $1 and m.other = s.visitor)
           and ($12::text is null or lower(u.username) = lower($12::text))
           and ($12::text is not null or $4::boolean or $8::int is not null or $7::text = '[]' or s.topic_id is null or s.topic_id in (select value::int from jsonb_array_elements_text($7::text::jsonb))) order by u.id = $1, s.topic_id is null, s.created_at limit 1) sh on true
       cross join lateral (select sh.username is not null and (t.id is null or ($7::text <> '[]' and t.id not in (select value::int from jsonb_array_elements_text($7::text::jsonb)))) as own) by
       cross join lateral (select ' ' || regexp_replace(lower(i.title || ' ' || i.excerpt), '[^[:alnum:]]+', ' ', 'g') || ' ' as said) words
       left join reactions me on me.item_id = i.id and me.visitor = $1
       where (case when $4::boolean then me.saved and (i.status in ('published', 'private', 'mail', 'found') or (i.status = 'rejected' and i.score > 0)) else (i.status in ('published', 'mail') and t.id is not null) or ((f.id is not null or sh.username is not null) and i.status <> 'hidden') end)
         and ($4::boolean or sh.username is null or not exists (select 1 from reports x where x.item_id = i.id and x.visitor = $1))
         and (i.owner is null or i.owner = $1) and ($12::text is null or sh.username is not null)
         and ($2::text is null or i.format = $2::text) and ($3::text is null or i.platform = $3::text)
         and ($4::boolean or $8::int is not null or $7::text = '[]' or f.id is not null or sh.username is not null or i.topic_id in (select value::int from jsonb_array_elements_text($7::text::jsonb)) or i.topic2 in (select value::int from jsonb_array_elements_text($7::text::jsonb)))
         and ($8::int is null or i.id = $8::int) and not ($16::boolean and coalesce(sh.mine, false))
         and (not $13::boolean or (sh.username is not null and not sh.mine)) and ($14::int is null or $14::int in (i.topic_id, i.topic2, f.id, sh.topic_id))
         and i.id not in (select value::int from jsonb_array_elements_text($9::text::jsonb))
         and ($10::text = '[]' or exists (select 1 from jsonb_array_elements_text($10::text::jsonb) x where position(' ' || x.value || ' ' in i.tags) > 0))
     ), spread as (select *, heat - 9 * (row_number() over (partition by creator order by heat desc, id) - 1) - 2.5 * (row_number() over (partition by under order by heat desc, id desc) - 1)
       - case when sharer is null then 0 else 12 * (row_number() over (partition by sharer order by heat desc, id desc) - 1) end
       + case when novel is null or seen then 0 when row_number() over (partition by novel, seen order by heat desc, id desc) > ${each} then 8 ${exclude.length ? 'else 15' : `else 10000 - 1000 * row_number() over (partition by novel, seen order by heat desc, id desc)
           - 200 * (select x.ord from jsonb_array_elements_text($11::text::jsonb) with ordinality x(value, ord) where x.value::int = novel limit 1)`} end as place from live),
     lined as (select *, row_number() over (order by case when $4::boolean then extract(epoch from touched) end desc nulls last, case when $12::text is not null then shared_at end desc nulls last, place desc, id desc) as line,
       row_number() over (partition by platform = 'youtube' and format = 'short' and not seen and vote <> -1 order by place desc, id desc) as own_line,
       case when fresh_maker and not seen and vote <> -1 then row_number() over (partition by fresh_maker and not seen and vote <> -1 order by met_topic, score desc, id desc) end as novel_line from spread)
     select id, platform, url, title, excerpt, creator, creator_url, thumb, embed_id, format, coalesce(nullif(why, ''), reason) as reason, bullets, published_at, topic, color, vote, saved, shared_by, posted, seen, place, novel_line
     from lined where ${blend ? `(own_line <= ${size} or novel_line <= 3)` : `line > ${Math.max(0, Math.floor(offset))} and line <= ${Math.max(0, Math.floor(offset)) + size}`} order by line`,
    [visitor, filters.format ?? null, filters.from ?? null, filters.saved === '1', JSON.stringify(weights(profile.answers, Object.keys(profile.goals))),
      from, JSON.stringify(profile.topics), only ?? null, JSON.stringify(exclude), JSON.stringify(tags ?? []),
      JSON.stringify(fresh), person ?? null, filters.shared === '1', filters.topic ?? null, JSON.stringify(taste), !only && !person && !filters.saved]);
  return (blend ? mix(rows, await part, size, !exclude.length) : rows).map(({ seen: _, place: __, novel_line: ___, ...r }: any) => {
    const bullets = r.bullets ? JSON.parse(r.bullets) : null, intro = introBullets(r.excerpt);
    return { ...r, bullets: bullets ?? (intro.length || !r.reason ? intro : [`${r.reason.replace(/[.\s]+$/, '')}.`]), summarised: !!bullets, published_at: new Date(r.published_at).toISOString() };
  });
}
