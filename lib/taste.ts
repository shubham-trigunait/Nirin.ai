import { q } from './db';

/** What one visit to a post says, strongest first: shared, saved, called useful, finished, liked, stayed. Skips and dislikes count against it. Starting weights, chosen by judgement. */
export const WORTH = { shared: 5, saved: 3.5, useful: 3, finished: 2, liked: 2, stayed: 0.6, skipped: -1.5, useless: -3, disliked: -4 } as const;
/** Left before this many seconds is a skip. Long enough to say something: 'stayed' starts here. */
export const SKIP = 3, STAY = 10;
/** Recent visits count most: one from this many days ago counts half. */
const HALF = 21;
/** Imagined visits that say nothing, so that a few swipes change little. */
const CALM = 5;
/** The most points each kind of thing can move a post, out of a usefulness score of 100. */
const PULL = { topics: 9, tags: 5, creators: 9, formats: 5 } as const;
/** Enough visits to tell what is new to someone. */
const ENOUGH = 12;

export type Visit = { topic_id: number | null; topic2: number | null; tags: string; creator: string; kind: string; stay: number | null; useful: boolean | null; vote: number; saved: boolean; finished: boolean; shared: boolean; days: number };
export type Taste = { topics: Record<string, number>; tags: Record<string, number>; creators: Record<string, number>; formats: Record<string, number>; /** Topic to number of visits. */ seen: Record<string, number>; /** Creators already met. Empty until there is enough to go by. */ met: string[]; /** When they were last here, before this visit. */ last: string | null };
export const NONE: Taste = { topics: {}, tags: {}, creators: {}, formats: {}, seen: {}, met: [], last: null };

/** One number for a visit, or null when nothing is known about it. Time alone never earns much, so long posts do not win for being long. */
export function worth(v: Visit): number | null {
  let n = 0, known = false;
  const add = (on: boolean, x: number) => { if (on) { n += x; known = true; } };
  add(v.shared, WORTH.shared); add(v.saved, WORTH.saved); add(v.finished, WORTH.finished); add(v.vote === 1, WORTH.liked); add(v.vote === -1, WORTH.disliked);
  add(v.useful === true, WORTH.useful); add(v.useful === false, WORTH.useless);
  if (v.stay != null && !known) { if (v.stay < SKIP) add(true, WORTH.skipped); else add(true, v.stay >= STAY ? WORTH.stayed : 0); }
  return known ? Math.max(-5, Math.min(7, n)) : null;
}

/** What someone enjoys more, or less, than their own average. Comparing people with themselves means a patient reader and a fast swiper are both understood. */
export function learnTaste(visits: Visit[], last: string | null = null): Taste {
  const told = visits.map((v) => ({ v, w: worth(v)!, age: 0.5 ** (Math.max(0, v.days) / HALF) })).filter((x) => x.w !== null);
  const sum = told.reduce((a, x) => a + x.age, 0), mean = sum ? told.reduce((a, x) => a + x.w * x.age, 0) / sum : 0;
  const group = (keys: (v: Visit) => string[], pull: number) => {
    const all = new Map<string, { n: number; w: number }>();
    for (const x of told) for (const k of new Set(keys(x.v))) { const g = all.get(k) ?? { n: 0, w: 0 }; g.n += x.w * x.age - mean * x.age; g.w += x.age; all.set(k, g); }
    return Object.fromEntries([...all].map(([k, g]) => [k, Math.round(Math.max(-pull, Math.min(pull, (g.n / (g.w + CALM)) * (pull / 2))) * 10) / 10]).filter(([, p]) => p)) as Record<string, number>;
  };
  const topics = (v: Visit) => [v.topic_id, v.topic2].filter((t) => t != null).map(String), seen: Record<string, number> = {};
  for (const v of visits) for (const t of topics(v)) seen[t] = (seen[t] ?? 0) + 1;
  return { topics: group(topics, PULL.topics), tags: group((v) => v.tags.split(' ').filter((t) => t && t !== 'none'), PULL.tags), creators: group((v) => [v.creator.toLowerCase()], PULL.creators), formats: group((v) => [v.kind], PULL.formats),
    seen, met: visits.length >= ENOUGH ? [...new Set(visits.map((v) => v.creator.toLowerCase()))] : [], last };
}

/** Only this person's own visits are ever read. 'since' is when this visit to the app began. */
export async function tasteOf(visitor: string, since: string): Promise<Taste> {
  if (!visitor) return NONE;
  const rows = await q<Visit & { at: string | Date }>(
    `select i.topic_id, i.topic2, i.tags, i.creator, i.platform || '/' || i.format as kind, v.stay::float8 as stay, v.useful, coalesce(r.vote, 0) as vote, coalesce(r.saved, false) as saved, l.item_id is not null as finished,
       exists (select 1 from shares s where s.visitor=$1 and s.item_id=i.id and s.state in ('on', 'cleared')) as shared, (extract(epoch from now() - v.at) / 86400)::float8 as days, v.at
     from views v join items i on i.id=v.item_id left join learned l on l.visitor=$1 and l.item_id=i.id left join reactions r on r.visitor=$1 and r.item_id=i.id
     where v.visitor=$1 and v.at > now() - interval '60 days' order by v.at desc limit 1500`, [visitor]);
  const before = rows.find((r) => +new Date(r.at) < +new Date(since));
  return learnTaste(rows, before ? new Date(before.at).toISOString() : null);
}

/** The longest one visit can count, in seconds. Someone who walks away is not reading. */
const MOST = 120;
export type Told = { id: number; stay: number };
export async function stayed(visitor: string, visits: Told[]) {
  await q(`insert into views (visitor, item_id, stay) select $1, i.id, least(${MOST}, x.stay) from jsonb_to_recordset($2::text::jsonb) x(id int, stay real) join items i on i.id=x.id
    on conflict (visitor, item_id) do update set stay=least(600, coalesce(views.stay, 0) + excluded.stay)`, [visitor, JSON.stringify(visits)]);
}
/** The answer to "Was this useful?". Only for a post they have seen. */
export const useful = (visitor: string, id: number, yes: boolean) => q('update views set useful=$3::boolean where visitor=$1 and item_id=$2::int', [visitor, id, yes]);
