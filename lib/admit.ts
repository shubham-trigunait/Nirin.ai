import { classify, PUBLISH_AT, type Verdict } from './classify';
import { q } from './db';
import { canonical } from './text';
import type { Candidate, Topic } from './types';

/** An item found for someone's own topic (status 'found') joins the shared feed when the daily job finds it too. */
export async function store(c: Candidate, v: Partial<Verdict> & { topicId: number | null; score: number; reason: string }, status: string) {
  const rows = await q<{ id: number }>(
    `insert into items (platform,url,title,excerpt,creator,creator_url,thumb,embed_id,format,topic_id,score,reason,status,published_at,tags,judged_by,topic2,sorted,lasting)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::timestamptz,$15,$16,$17,true,$18) on conflict (url) do update set topic_id=excluded.topic_id, topic2=excluded.topic2, sorted=true, score=excluded.score, reason=excluded.reason, tags=excluded.tags, judged_by=excluded.judged_by, status=excluded.status where items.status='found' and excluded.status='published' returning id`,
    [c.platform, canonical(c.url), c.title, c.excerpt, c.creator, c.creatorUrl, c.thumb, c.embedId, c.format, v.topicId, v.score, v.reason, status, c.publishedAt, v.tags || ' none ', v.by ?? 'keywords', v.also !== v.topicId ? v.also ?? null : null, !!c.lasting]);
  return rows[0]?.id ?? null;
}

export async function votes() {
  const top = async (dir: string, test: string) => (await q<{ title: string }>(
    `select i.title from items i join reactions r on r.item_id = i.id where i.status = 'published' group by i.id having sum(r.vote) ${test} order by sum(r.vote) ${dir}, max(r.updated_at) desc limit 10`)).map((r) => r.title);
  return { liked: await top('desc', '> 0'), disliked: await top('asc', '< 0') };
}

/** Everything enters the app here: drop what is known, check topic, quality and safety, then store. */
export async function admit(list: Candidate[], topics: Topic[], taste: { liked: string[]; disliked: string[] }, max: number) {
  const found = new Map<string, Candidate>();
  for (const c of list) { const url = canonical(c.url); if ((c.lasting || +new Date(c.publishedAt) > Date.now() - 60 * 86400_000) && !found.has(url)) found.set(url, c); }
  const urls = [...found.keys()];
  const known = new Set(urls.length
    ? (await q<{ url: string }>(`select url from items where status <> 'found' and url in (select jsonb_array_elements_text($1::text::jsonb))`, [JSON.stringify(urls)])).map((r) => r.url) : []);
  const fresh_ = urls.filter((u) => !known.has(u)).map((u) => found.get(u)!)
    .sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt));
  // Newest first from each topic's sources in turn, videos and the rest apart, so that busy news sites do not use up the whole allowance.
  const turns = new Map<string, number>(), order = new Map(fresh_.map((c) => { const k = `${c.sourceTopicId ?? 0}/${c.platform === 'youtube'}`, n = turns.get(k) ?? 0; turns.set(k, n + 1); return [c, n]; }));
  const fresh = fresh_.sort((a, b) => order.get(a)! - order.get(b)!).slice(0, max);
  const { verdicts, problem } = await classify(fresh, topics, taste);
  let added = 0;
  const bodies = new Map<number, string>();
  for (const [i, c] of fresh.entries()) {
    if (c.lasting && verdicts[i].by !== 'ai') continue; // keywords cannot tell whether an old video is out of date
    const keep = verdicts[i].topicId != null && verdicts[i].score >= PUBLISH_AT;
    // Rejected items are kept out of the feed but remembered, so they are not judged again tomorrow.
    const id = await store(c, verdicts[i], keep ? 'published' : 'rejected');
    if (id && keep) { added++; if (c.body) bodies.set(id, c.body); }
  }
  return { added, looked: fresh.length, problem, bodies, urls };
}
