import { admit, votes } from './admit';
import { classify, PUBLISH_AT } from './classify';
import { syncAll } from './connect';
import { q } from './db';
import { explore, maySearch } from './explore';
import * as ig from './sources/instagram';
import * as web from './sources/web';
import * as x from './sources/x';
import * as yt from './sources/youtube';
import { summarise } from './summary';
import { canonical } from './text';
import { SOURCE_KINDS, type Candidate, type Source, type Topic } from './types';

const THIN = 5; // a topic with fewer items than this is named in the daily report
const MAX_NEW = Number(process.env.MAX_NEW_PER_RUN || 240);

/** YouTube allows 100 searches a day, and most of them look through older videos (explore.ts), so each of these runs once a day. */
const due = (s: Source) => !['yt_shorts', 'yt_videos'].includes(s.kind) || !s.last_run || +new Date(s.last_run) < Date.now() - 20 * 3600_000;

async function gather(s: Source): Promise<Candidate[]> {
  if (['yt_shorts', 'yt_videos'].includes(s.kind) && !(await maySearch())) throw new Error('YouTube searches for today are used up');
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

type Follow = { platform: string; handle: string; last_run: Date | null };
/** People's own channels and accounts. Each is fetched once however many follow it. X is capped because X charges per post. */
async function followed(): Promise<Follow[]> {
  const caps: [string, number, string][] = [['youtube', 300, 'YOUTUBE_API_KEY'], ['instagram', 40, 'INSTAGRAM_TOKEN'], ['x', Number(process.env.MAX_X_FOLLOWS || 10), 'X_BEARER_TOKEN']];
  const out: Follow[] = [];
  for (const [platform, cap, key] of caps) {
    if (process.env[key]) out.push(...(await q<Follow>(
      `select platform, handle, max(last_run) as last_run from follows where platform=$1 and via='added' group by 1,2 order by count(*) desc, handle limit ${cap}`, [platform])));
  }
  return out;
}
const fromFollow = (f: Follow) => (f.platform === 'youtube' ? yt.channel(f.handle) : f.platform === 'instagram' ? ig.creator(f.handle) : x.account(f.handle, f.last_run));

/** Once the AI is connected, items that only keywords had judged are looked at again. */
async function rejudge(topics: Topic[], taste: { liked: string[]; disliked: string[] }) {
  const old = await q<any>(`select * from items where status='published' and judged_by='keywords' order by published_at desc limit 150`);
  if (!old.length) return 0;
  const { verdicts } = await classify(old.map((i) => ({ ...i, creatorUrl: i.creator_url, embedId: i.embed_id, publishedAt: i.published_at, sourceTopicId: i.topic_id })), topics, taste);
  let dropped = 0;
  for (const [n, i] of old.entries()) {
    const v = verdicts[n];
    if (v.by !== 'ai') continue;
    const keep = v.topicId != null && v.score >= PUBLISH_AT;
    if (!keep) dropped++;
    await q('update items set topic_id=coalesce($2::int, topic_id), score=$3, reason=$4, tags=$5, judged_by=$6, status=$7, topic2=$8, sorted=true where id=$1', [i.id, v.topicId, v.score, v.reason, v.tags || ' none ', 'ai', keep ? 'published' : 'rejected', v.also ?? null]);
  }
  return dropped;
}

/** Gives items from before second topics existed theirs, a batch at a time. Each is claimed first, so nothing is paid for twice. Their main topic and score stay. */
export async function resort(most = 90): Promise<void> {
  if (!process.env.ANTHROPIC_API_KEY) return;
  const old = await q<any>(`update items set sorted=true where id in (select id from items where status='published' and owner is null and not sorted order by published_at desc limit ${most} for update skip locked) returning *`);
  if (!old.length) return;
  const topics = await q<Topic>('select * from topics where owner is null order by id');
  const { verdicts } = await classify(old.map((i) => ({ ...i, creatorUrl: i.creator_url, embedId: i.embed_id, publishedAt: i.published_at, sourceTopicId: i.topic_id })), topics);
  for (const [n, i] of old.entries()) {
    const v = verdicts[n];
    if (v.by !== 'ai') { await q('update items set sorted=false where id=$1', [i.id]); continue; }
    const second = v.topicId && v.topicId !== i.topic_id ? v.topicId : v.also;
    if (second && second !== i.topic_id) await q('update items set topic2=$2 where id=$1', [i.id, second]);
  }
}

/** A topic to fill now: next to nothing in it, or a new source nobody has looked at yet. Sources that wait for a key do not count. */
const wanting = () => `((select count(*) from items i where t.id in (i.topic_id, i.topic2) and i.status='published') < ${THIN}
  or exists (select 1 from sources s where s.topic_id=t.id and s.enabled and s.kind in ('feed', 'hn_search'${process.env.YOUTUBE_API_KEY ? ", 'yt_shorts', 'yt_videos', 'yt_channel'" : ''}) and s.last_status is null))`;
/** Marks the chosen shared topics that want filling, so that it happens at once instead of tomorrow. */
export async function emptyOnes(ids: number[]): Promise<number[]> {
  return (await q<{ id: number }>(`update topics t set state='finding', checked_at=now() where owner is null and id in (select value::int from jsonb_array_elements_text($1::text::jsonb))
    and (checked_at is null or checked_at < now() - interval '12 hours') and ${wanting()} returning id`, [JSON.stringify(ids)])).map((t) => t.id);
}
/**
 * Topics nobody has filled yet start to fill as soon as anyone uses the app, a few at a time. Each is claimed first, and tried at most twice a day,
 * so however many people are about, the cost stays the same.
 */
export async function topUp(most = 7): Promise<void> {
  await q(`update topics set state='ready' where owner is null and state='finding' and checked_at < now() - interval '10 minutes'`); // its job was cut short
  const thin = await q<{ id: number }>(`select id from topics t where owner is null and (checked_at is null or checked_at < now() - interval '12 hours')
    and ${wanting()} order by checked_at nulls first, id limit ${most}`);
  const mine = thin.length ? await emptyOnes(thin.map((t) => t.id)) : [];
  if (mine.length) await fill(mine); else await explore(4, 60_000);
  await resort();
}
export async function fill(ids: number[]): Promise<void> {
  const queue = [...ids], stop = Date.now() + 150_000, topics = await q<Topic>('select * from topics where owner is null order by id');
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      try {
        if (Date.now() > stop) continue;
        const sources = (await q<Source>('select * from sources where enabled and topic_id=$1', [id])).filter((s) => { const k = SOURCE_KINDS[s.kind]?.needs; return (!k || !!process.env[k]) && due(s); });
        const read: [number, number][] = [], lots = await Promise.all(sources.map((s) => gather(s).then((l) => { read.push([s.id, l.length]); return l.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)); },
          async (e) => { await q('update sources set last_status=$2 where id=$1', [s.id, `Failed. ${(e as Error).message.slice(0, 220)}`]); return [] as Candidate[]; })));
        const list: Candidate[] = [];
        for (let i = 0; i < 8; i++) for (const l of lots) if (l[i]) list.push({ ...l[i], sourceTopicId: id });
        const { bodies, urls } = await admit(list, topics, { liked: [], disliked: [] }, 24);
        // Marked as read only now. If the time runs out before this, they are read again next time.
        for (const [s, n] of read) await q('update sources set last_run=now(), last_status=$2 where id=$1', [s, `Found ${n}`]);
        await summarise(bodies, (await q<{ id: number }>(`select id from items where status='published' and url in (select jsonb_array_elements_text($1::text::jsonb)) order by score desc limit 12`, [JSON.stringify(urls)])).map((i) => i.id));
      } catch (e) { console.error('fill', (e as Error).message); } finally { await q(`update topics set state='ready' where id=$1`, [id]); }
    }
  }));
}

export async function collect(): Promise<string> {
  const [run] = await q<{ id: number }>(
    `insert into runs (summary) select 'Running' where not exists
       (select 1 from runs where finished_at is null and started_at > now() - interval '10 minutes') returning id`);
  if (!run) return 'A collection is already running. Check back in a few minutes.';
  let summary = 'Stopped by an error';
  try {
    const topics = await q<Topic>('select * from topics where owner is null order by id');
    const sources = await q<Source>('select * from sources where enabled order by id');
    const found = new Map<string, Candidate>(), read: [number, string, number][] = [];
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
        if (!due(s)) continue;
        const started = new Date();
        try {
          const list = (await gather(s)).filter((c) => +new Date(c.publishedAt) > Date.now() - 60 * 86400_000);
          for (const c of list) {
            const url = canonical(c.url);
            if (!found.has(url)) found.set(url, { ...c, sourceTopicId: s.topic_id });
          }
          read.push([s.id, started.toISOString(), list.length]);
        } catch (e) {
          failed++;
          await q('update sources set last_status=$2 where id=$1', [s.id, `Failed. ${(e instanceof Error ? e.message : String(e)).slice(0, 220)}`]);
        }
      }
    }));

    const people = await followed();
    await Promise.all(Array.from({ length: 5 }, async () => {
      for (let f = people.shift(); f; f = people.shift()) {
        const started = new Date();
        try {
          for (const c of await fromFollow(f)) {
            const url = canonical(c.url);
            if (+new Date(c.publishedAt) > Date.now() - 60 * 86400_000 && !found.has(url)) found.set(url, c);
          }
          await q('update follows set last_run=$3::timestamptz where platform=$1 and handle=$2', [f.platform, f.handle, started.toISOString()]);
        } catch { failed++; }
      }
    }));

    const taste = await votes();
    const { added, looked, problem, bodies } = await admit([...found.values()], topics, taste, MAX_NEW);
    for (const [s, at, n] of read) await q('update sources set last_run=$2::timestamptz, last_status=$3 where id=$1', [s, at, `Found ${n}`]); // only now, so that a run cut short is made up for
    const dropped = process.env.ANTHROPIC_API_KEY ? await rejudge(topics, taste) : 0;
    const summaries = await summarise(bodies);
    const mine = await syncAll();
    await refreshYouTube().catch(() => {});
    await q(`delete from items i where created_at < now() - interval '120 days' and not exists (select 1 from reactions r where r.item_id=i.id and r.saved)`);
    await q(`delete from items i where status='found' and created_at < now() - interval '1 day' and not exists (select 1 from finds f where f.item_id=i.id) and not exists (select 1 from reactions r where r.item_id=i.id and r.saved)`);
    await q(`delete from items i where status='mail' and created_at < now() - interval '30 days' and not exists (select 1 from reactions r where r.item_id=i.id and r.saved)`);
    await q(`update views set stay=null, useful=null where at < now() - interval '60 days' and (stay is not null or useful is not null)`);
    await q(`delete from learned where at < now() - interval '60 days'`); await q(`delete from days where day < current_date - 60`);
    await q(`delete from follows where via='import' and created_at < now() - interval '30 days'`); // YouTube's limit on keeping account data
    const thin = await q<{ name: string }>(`select t.name from topics t where owner is null and (select count(*) from items i where t.id in (i.topic_id, i.topic2) and i.status='published') < ${THIN} order by id`);
    summary = `Added ${added} of ${looked} new items.` + (summaries ? ` Summarised ${summaries}.` : '') + (dropped ? ` Removed ${dropped} weaker items.` : '') + (mine ? ` Updated ${mine} connected ${mine === 1 ? 'account' : 'accounts'}.` : '') + (failed ? ` ${failed} sources failed.` : '') +
      (skipped ? ` ${skipped} sources are waiting for a key.` : '') + (problem ? ` AI tagging had a problem, so keywords were used: ${problem.slice(0, 160)}` : '') + (thin.length ? ` Running low: ${thin.slice(0, 4).map((t) => t.name).join(', ')}${thin.length > 4 ? ` and ${thin.length - 4} more` : ''}.` : '');
    return summary;
  } finally {
    await q('update runs set finished_at=now(), summary=$2 where id=$1', [run.id, summary]);
  }
}
