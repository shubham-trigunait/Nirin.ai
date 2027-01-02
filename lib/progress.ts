import { q } from './db';
import { LIVE } from './post';

export type Day = { day: string; posts: number; seconds: number };
export type Progress = { day: string; goal: number; posts: number; seconds: number; /** The place to stop was shown today. */ rested: boolean; week: Day[] };

/** The person's own date. Only they know their time zone, so their phone sends it. It must be within a day of ours. */
export function cleanDay(v: unknown, now = Date.now()): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return null;
  const t = Date.parse(`${v}T12:00:00Z`);
  return isNaN(t) || new Date(t).toISOString().slice(0, 10) !== v || Math.abs(t - now) > 1.6 * 86400_000 ? null : v;
}

export async function progress(visitor: string, day: string): Promise<Progress> {
  const [[me], rows] = await Promise.all([
    q<{ daily: number }>('select daily from profiles where visitor=$1', [visitor]),
    q<Day & { rested: boolean }>(`select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(x.seconds, 0)::int as seconds, coalesce(x.rested, false) as rested,
        (select count(*)::int from learned l where l.visitor=$1 and l.day=d.day) as posts
      from generate_series($2::date - 6, $2::date, interval '1 day') d(day) left join days x on x.visitor=$1 and x.day=d.day order by d.day`, [visitor, day]),
  ]);
  const today = rows[rows.length - 1];
  return { day, goal: me?.daily ?? 10, posts: today.posts, seconds: today.seconds, rested: today.rested, week: rows.map(({ day, posts, seconds }) => ({ day, posts, seconds })) };
}

/** Counts a post once, ever, and only one this person is able to see. */
export async function learn(visitor: string, day: string, id: number) {
  await q(`insert into learned (visitor, item_id, day) select $1, i.id, $2::date from items i where i.id=$3::int and i.status <> 'hidden' and (i.status='published' or i.owner=$1
      or (i.owner is null and (exists (select 1 from shares s where s.item_id=i.id and s.state in ${LIVE}) or exists (select 1 from finds f join topics t on t.id=f.topic_id where f.item_id=i.id and t.owner=$1)
        or exists (select 1 from reactions r where r.item_id=i.id and r.visitor=$1)))) on conflict do nothing`, [visitor, day, id]);
}
/** Each report covers at most a minute, so a broken clock cannot add hours. */
export const spend = (visitor: string, day: string, seconds: number) => q(
  `insert into days (visitor, day, seconds) values ($1, $2::date, $3::int) on conflict (visitor, day) do update set seconds=least(86400, days.seconds + excluded.seconds)`, [visitor, day, Math.max(0, Math.min(60, Math.round(seconds)))]);
export const rest = (visitor: string, day: string) => q(`insert into days (visitor, day, rested) values ($1, $2::date, true) on conflict (visitor, day) do update set rested=true`, [visitor, day]);
export const aim = (visitor: string, goal: number) => q('update profiles set daily=$2 where visitor=$1', [visitor, goal]);

export type Learned = { id: number; title: string; creator: string; thumb: string | null; format: string; color: string | null; day: string };
/** What was learned in the last week, newest first. Checked again here, because a post can be hidden or made private later. */
export const learnedLately = (visitor: string) => q<Learned>(
  `select i.id, i.title, i.creator, i.thumb, i.format, t.color, to_char(l.day, 'YYYY-MM-DD') as day from learned l join items i on i.id=l.item_id left join topics t on t.id=i.topic_id and t.owner is null
   where l.visitor=$1 and l.at > now() - interval '8 days' and i.status <> 'hidden' and (i.status='published' or i.owner=$1
      or (i.owner is null and (exists (select 1 from shares s where s.item_id=i.id and s.state in ${LIVE}) or exists (select 1 from finds f join topics x on x.id=f.topic_id where f.item_id=i.id and x.owner=$1)
        or exists (select 1 from reactions r where r.item_id=i.id and r.visitor=$1)))) order by l.at desc limit 150`, [visitor]);
