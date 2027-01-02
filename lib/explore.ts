import { admit, votes } from './admit';
import { q } from './db';
import { allow } from './limit';
import * as yt from './sources/youtube';
import { summarise } from './summary';
import type { Candidate, Topic } from './types';

/**
 * Nirin looking through YouTube by itself, past the newest uploads. For each topic, about once a day:
 * two searches through older videos, with another of the topic's keywords each time, and the best older uploads of channels that keep passing our check.
 * The AI judges them all, and is told how old they are. Nothing enters on keywords or view counts alone.
 */
const EACH = 24, VIEWS = 5_000, FROM_CHANNEL = 5;
/** Years to look back. Less where advice goes stale quickly. */
const BACK: Record<string, number> = { AI: 1, 'Markets and trading': 2, Technology: 2 };
const DAY = 86400_000, OLD = 45;

/** YouTube gives the whole app 100 searches a day. Counted here, whatever asks for them. */
export const maySearch = () => allow('youtube searches', 92, 1440);

/** Another keyword each time. The first pass covers all the years, and later ones a year at a time, so the same search is not repeated for months. */
export function plan(topic: Pick<Topic, 'name' | 'keywords'>, turn: number, now = Date.now()): { query: string; length: 'short' | 'medium'; after: string; before: string }[] {
  const words = topic.keywords.split(',').map((w) => w.trim()).filter(Boolean), list = words.length ? words : [topic.name], years = BACK[topic.name] ?? 6;
  return (['short', 'medium'] as const).map((length, k) => {
    const n = turn + k * Math.ceil(list.length / 2), year = Math.floor(turn / list.length) % (years + 1), word = list[n % list.length];
    const from = year ? year : years, to = year ? year - 1 : 0;
    return { query: `${word} ${topic.name.toLowerCase().includes(word.toLowerCase()) ? topic.name : `in ${topic.name}`} explained`, length, after: new Date(now - from * 365 * DAY).toISOString(), before: new Date(now - Math.max(OLD * DAY, to * 365 * DAY)).toISOString() };
  });
}

const older = (v: Candidate) => +new Date(v.publishedAt) < Date.now() - OLD * DAY;
const lasting = (list: Candidate[], topic: number) => list.filter((v) => older(v) && (v.views ?? 0) >= VIEWS).map((v): Candidate => ({ ...v, lasting: true, sourceTopicId: topic }));

/** Channels whose videos keep passing for this topic: at least three in, and at least six in ten. */
const trusted = (topic: number) => q<{ id: string }>(
  `select substring(creator_url from 'youtube\\.com/channel/(UC[A-Za-z0-9_-]{22})$') as id from items where platform='youtube' and owner is null and status in ('published', 'rejected') and creator_url ~ 'youtube\\.com/channel/UC[A-Za-z0-9_-]{22}$'
   group by 1 having count(*) filter (where status='published' and $1::int in (topic_id, topic2)) >= 3 and avg((status='published')::int) >= 0.6 order by count(*) filter (where status='published') desc, 1 limit 3`, [topic]);

async function one(topic: Topic & { explored: number }, topics: Topic[], taste: Awaited<ReturnType<typeof votes>>): Promise<number> {
  const lots: Candidate[][] = [];
  for (const s of plan(topic, topic.explored - 1)) if (await maySearch()) lots.push(lasting(await yt.search(s.query, s.length, undefined, s), topic.id));
  for (const c of await trusted(topic.id)) {
    const all = await yt.uploads(c.id), known = new Set((await q<{ embed_id: string }>(`select embed_id from items where platform='youtube' and embed_id in (select jsonb_array_elements_text($1::text::jsonb))`, [JSON.stringify(all.map((v) => v.embedId))])).map((r) => r.embed_id));
    const left = all.filter((v) => !known.has(v.embedId!)), recent = left.filter((v) => !older(v)).slice(0, FROM_CHANNEL).map((v): Candidate => ({ ...v, sourceTopicId: topic.id }));
    lots.push([...recent, ...lasting(left, topic.id).sort((a, b) => b.views! - a.views!).slice(0, FROM_CHANNEL)]);
  }
  const list: Candidate[] = [];
  for (let i = 0; i < EACH; i++) for (const l of lots) if (l[i]) list.push(l[i]);
  if (!list.length) return 0;
  const { added, bodies, urls } = await admit(list, topics, taste, EACH);
  await summarise(bodies, (await q<{ id: number }>(`select id from items where status='published' and format='video' and url in (select jsonb_array_elements_text($1::text::jsonb))`, [JSON.stringify(urls)])).map((i) => i.id));
  return added;
}

/** Each topic is claimed first, so that nothing is searched or paid for twice however many people are about. */
export async function explore(most: number, time = 210_000): Promise<string> {
  if (!process.env.YOUTUBE_API_KEY || !process.env.ANTHROPIC_API_KEY) return 'Waiting for a key';
  const stop = Date.now() + time, taste = await votes(), topics = await q<Topic>('select * from topics where owner is null order by id');
  let added = 0, looked = 0, failed = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (Date.now() < stop && looked < most) {
      looked++;
      const [t] = await q<Topic & { explored: number }>(`update topics set explored_at=now(), explored=explored+1 where id = (select id from topics where owner is null and (explored_at is null or explored_at < now() - interval '20 hours') order by explored_at nulls first, id limit 1 for update skip locked) returning *`);
      if (!t) { looked--; return; }
      try { added += await one(t, topics, taste); } catch (e) { failed++; console.error('explore', t.name, (e as Error).message); }
    }
  }));
  return `Explored ${looked} topics and added ${added} videos.${failed ? ` ${failed} failed.` : ''}`;
}
