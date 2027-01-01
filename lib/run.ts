import { classify, PUBLISH_AT } from './classify';
import { q } from './db';
import * as ig from './sources/instagram';
import * as web from './sources/web';
import * as x from './sources/x';
import * as yt from './sources/youtube';
import { canonical } from './text';
import { SOURCE_KINDS, type Candidate, type Source, type Topic } from './types';

const MAX_NEW = Number(process.env.MAX_NEW_PER_RUN || 150);

function gather(s: Source): Promise<Candidate[]> {
  switch (s.kind) {
    case 'yt_shorts': return yt.search(s.value, 'short');
    case 'yt_videos': return yt.search(s.value, 'medium');
    case 'yt_channel': return yt.channel(s.value);
    case 'ig_creator': return ig.creator(s.value);
    case 'x_account': return x.account(s.value, s.last_run);
    case 'x_search': return x.search(s.value, s.last_run);
    case 'feed': return web.feed(s.value);
    case 'hn_search': return web.hackerNews(s.value);
  }
}

export async function store(c: Candidate, v: { topicId: number | null; score: number; reason: string }, status: string) {
  const rows = await q(
    `insert into items (platform,url,title,excerpt,creator,creator_url,thumb,embed_id,format,topic_id,score,reason,status,published_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::timestamptz) on conflict (url) do nothing returning id`,
    [c.platform, canonical(c.url), c.title, c.excerpt, c.creator, c.creatorUrl, c.thumb, c.embedId, c.format, v.topicId, v.score, v.reason, status, c.publishedAt]);
  return rows.length > 0;
}

/** YouTube's rules require stored details to be refreshed within 30 days. Videos that are gone are removed. */
async function refreshYouTube() {
  if (!process.env.YOUTUBE_API_KEY) {
    await q(`delete from items where platform='youtube' and refreshed_at < now() - interval '29 days'`);
    return;
  }
  const old = await q<{ id: number; embed_id: string }>(
    `select id, embed_id from items where platform='youtube' and refreshed_at < now() - interval '20 days' order by refreshed_at limit 500`);
  if (!old.length) return;
  const fresh = new Map((await yt.videosById(old.map((o) => o.embed_id))).map((v) => [v.embedId, v]));
  for (const o of old) {
    const v = fresh.get(o.embed_id);
    if (v) await q('update items set title=$2, excerpt=$3, creator=$4, thumb=$5, refreshed_at=now() where id=$1', [o.id, v.title, v.excerpt, v.creator, v.thumb]);
    else await q('delete from items where id=$1', [o.id]);
  }
}

export async function collect(): Promise<string> {
  const [run] = await q<{ id: number }>(
    `insert into runs (summary) select 'Running' where not exists
       (select 1 from runs where finished_at is null and started_at > now() - interval '10 minutes') returning id`);
  if (!run) return 'A collection is already running. Check back in a few minutes.';
  let summary = 'Stopped by an error';
  try {
    const topics = await q<Topic>('select * from topics order by id');
    const sources = await q<Source>('select * from sources where enabled order by id');
    const found = new Map<string, Candidate>();
    let failed = 0, skipped = 0;
    const queue = [...sources];
    await Promise.all(Array.from({ length: 5 }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        const needs = SOURCE_KINDS[s.kind]?.needs;
        if (needs && !process.env[needs]) {
          skipped++;
          await q('update sources set last_status=$2 where id=$1', [s.id, `Waiting for ${needs}`]);
          continue;
        }
        const started = new Date();
        try {
          const list = (await gather(s)).filter((c) => +new Date(c.publishedAt) > Date.now() - 60 * 86400_000);
          for (const c of list) {
            const url = canonical(c.url);
            if (!found.has(url)) found.set(url, { ...c, sourceTopicId: s.topic_id });
          }
          await q('update sources set last_run=$2::timestamptz, last_status=$3 where id=$1', [s.id, started.toISOString(), `Found ${list.length}`]);
        } catch (e) {
          failed++;
          await q('update sources set last_status=$2 where id=$1', [s.id, `Failed. ${(e instanceof Error ? e.message : String(e)).slice(0, 220)}`]);
        }
      }
    }));

    const urls = [...found.keys()];
    const known = new Set(urls.length
      ? (await q<{ url: string }>('select url from items where url in (select jsonb_array_elements_text($1::text::jsonb))', [JSON.stringify(urls)])).map((r) => r.url)
      : []);
    const fresh = urls.filter((u) => !known.has(u)).map((u) => found.get(u)!)
      .sort((a, b) => +new Date(b.publishedAt) - +new Date(a.publishedAt)).slice(0, MAX_NEW);

    const taste = async (dir: string, test: string) => (await q<{ title: string }>(
      `select i.title from items i join reactions r on r.item_id = i.id group by i.id having sum(r.vote) ${test} order by sum(r.vote) ${dir}, max(r.updated_at) desc limit 10`)).map((r) => r.title);
    const { verdicts, problem } = await classify(fresh, topics, { liked: await taste('desc', '> 0'), disliked: await taste('asc', '< 0') });

    let added = 0;
    for (const [i, c] of fresh.entries()) {
      const keep = verdicts[i].topicId != null && verdicts[i].score >= PUBLISH_AT;
      // Rejected items are kept out of the feed but remembered, so they are not judged again tomorrow.
      if (await store(c, verdicts[i], keep ? 'published' : 'rejected') && keep) added++;
    }
    await refreshYouTube().catch(() => {});
    await q(`delete from items i where created_at < now() - interval '120 days' and not exists (select 1 from reactions r where r.item_id=i.id and r.saved)`);
    summary = `Added ${added} of ${fresh.length} new items.` + (failed ? ` ${failed} sources failed.` : '') +
      (skipped ? ` ${skipped} sources are waiting for a key.` : '') + (problem ? ` AI tagging had a problem, so keywords were used: ${problem.slice(0, 160)}` : '');
    return summary;
  } finally {
    await q('update runs set finished_at=now(), summary=$2 where id=$1', [run.id, summary]);
  }
}
