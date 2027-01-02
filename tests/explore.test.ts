import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-exp-'));
Object.assign(process.env, { YOUTUBE_API_KEY: 'k', ANTHROPIC_API_KEY: 'k' });
import { explore, plan } from '../lib/explore';
import { getFeed } from '../lib/feed';
import { ago } from '../lib/ago';
import { q } from '../lib/db';

const DAY = 86400_000, now = Date.parse('2027-01-02T00:00:00Z');
test('each turn looks somewhere new, in years where the topic still holds', () => {
  const t = { name: 'Sales', keywords: 'sales, pipeline, negotiation, quota' }, seen = new Set<string>();
  for (let n = 0; n < 24; n++) for (const s of plan(t, n, now)) { assert.ok(s.after < s.before && Date.parse(s.before) <= now - 45 * DAY && Date.parse(s.after) >= now - 6 * 365 * DAY); seen.add(JSON.stringify(s)); }
  assert.ok(seen.size >= 44, `${seen.size} of 48 searches differ`); assert.match(plan(t, 1, now)[0].query, /pipeline in Sales explained/);
  for (let n = 0; n < 9; n++) assert.ok(Date.parse(plan({ name: 'AI', keywords: 'ai, agents' }, n, now)[0].after) >= now - 366 * DAY, 'AI goes stale quickly');
  assert.equal(ago(new Date(Date.now() - 900 * DAY).toISOString()).match(/20\d\d/)?.length, 1, 'an old post shows its year');
});
test('older videos are judged by the AI, kept when they hold up, and shown among the new', async () => {
  await q(`delete from topics where owner is null and name <> 'Sales'`); await q('delete from sources'); const [{ id: topic }] = await q('select id from topics');
  const CH = `UC${'t'.repeat(22)}`, at = (d: number) => new Date(Date.now() - d * DAY).toISOString();
  for (let i = 0; i < 3; i++) await q(`insert into items (platform,url,title,creator,creator_url,format,status,published_at,topic_id,score,embed_id) values ('youtube',$1,'Known','Trusted',$2,'short','published',now(),$3,80,$4)`, [`https://www.youtube.com/shorts/known${i}`, `https://www.youtube.com/channel/${CH}`, topic, `known${i}`]);
  const V: Record<string, [number, number, string, string]> = { classic: [700, 90000, 'PT2M', 'x'], quiet: [700, 40, 'PT2M', 'x'], fresh: [5, 90000, 'PT2M', 'x'], stale: [900, 90000, 'PT9M', 'x'], known0: [800, 1e6, 'PT1M', CH], best: [400, 500000, 'PT1M', CH], newest: [2, 10, 'PT1M', CH] };
  const calls: URL[] = [], asked: string[] = []; let broken = false; const json = (b: unknown) => new Response(JSON.stringify(b));
  globalThis.fetch = (async (input: any, init: any) => {
    const u = new URL(String(input));
    if (u.hostname === 'api.anthropic.com') {
      if (broken) return new Response('{}', { status: 500 });
      const list = JSON.parse(JSON.parse(init.body).messages[0].content); if (!Array.isArray(list)) return json({ content: [{ type: 'text', text: '[]' }] });
      asked.push(...list.map((c: any) => `${c.title} ${c.published ?? 'new'}`));
      return json({ content: [{ type: 'text', text: JSON.stringify(list.map((c: any) => ({ i: c.i, topic, score: c.title === 'stale' ? 30 : 80, safe: true, tags: [] }))) }] });
    }
    calls.push(u);
    if (u.pathname.endsWith('/search')) return json({ items: (u.searchParams.get('videoDuration') === 'short' ? ['classic', 'quiet', 'fresh'] : ['stale']).map((videoId) => ({ id: { videoId } })) });
    if (u.pathname.endsWith('/playlistItems')) return json({ items: ['newest', 'best', 'known0'].map((videoId) => ({ contentDetails: { videoId } })) });
    return json({ items: u.searchParams.get('id')!.split(',').map((id) => ({ id, snippet: { title: id, description: 'd', channelTitle: 'c', channelId: V[id][3], publishedAt: at(V[id][0]), liveBroadcastContent: 'none', thumbnails: {} }, contentDetails: { duration: V[id][2] }, status: { embeddable: true }, statistics: { viewCount: String(V[id][1]) } })) });
  }) as any;
  assert.equal(await explore(5), 'Explored 1 topics and added 3 videos.');
  assert.deepEqual(asked.map((a) => a.split(' ')[0]).sort(), ['best', 'classic', 'newest', 'stale'], 'hardly watched, recent and known ones are left out'); assert.match(asked.find((a) => a.startsWith('classic'))!, /^classic 20\d\d-\d\d$/); assert.equal(asked.find((a) => a.startsWith('newest')), 'newest new');
  assert.ok(calls.filter((c) => c.pathname.endsWith('/search')).every((c) => c.searchParams.get('publishedBefore') && c.searchParams.get('safeSearch') === 'strict'));
  const rows = Object.fromEntries((await q('select embed_id, status, lasting from items')).map((r) => [r.embed_id, [r.status, r.lasting]])); assert.deepEqual([rows.classic, rows.best, rows.stale, rows.newest], [['published', true], ['published', true], ['rejected', true], ['published', false]]);
  assert.equal(await explore(5), 'Explored 0 topics and added 0 videos.', 'once a day');
  for (let i = 0; i < 5; i++) await q(`insert into items (platform,url,title,creator,format,status,published_at,topic_id,score,lasting) values ('youtube',$1,$1,$1,'video','published',$2,$3,80,$4)`, [`https://r.test/${i}`, at(i < 4 ? 30 : 700), topic, i === 4]);
  const feed = await getFeed({ visitor: 'v', profile: { started: true, topics: [topic], answers: {}, goals: {} } as any, filters: { format: 'video' } }); assert.equal(feed[0].title, 'https://r.test/4', 'two years old, found today, ahead of month-old news');
  broken = true; await q(`update topics set explored_at=null`); await q(`delete from items where embed_id='classic'`); await explore(5); assert.equal((await q(`select 1 from items where embed_id='classic'`)).length, 0, 'without the AI nothing old is kept or refused');
});
test('the app never asks YouTube for more searches than it may', async () => {
  const { maySearch } = await import('../lib/explore'); let n = 0; for (let i = 0; i < 120; i++) if (await maySearch()) n++;
  assert.ok(n <= 92 && n >= 85, String(n));
});
