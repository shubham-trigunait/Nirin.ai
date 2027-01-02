import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
delete process.env.DATABASE_URL;
process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-shorts-'));
import { getFeed } from '../lib/feed';
import { q } from '../lib/db';

test('a feed starts with about four Shorts in ten, and more for someone who finishes them', async () => {
  const [{ id: topic }] = await q(`select id from topics where name='AI'`), profile: any = { started: true, topics: [topic], answers: {}, goals: {}, added: {} };
  for (let i = 0; i < 70; i++) await q(`insert into items (platform,url,title,excerpt,creator,format,status,published_at,topic_id,score,tags) values ($1,$2,$3,'x',$4,$5,'published',now(),$6,$7,' none ')`,
    [i % 2 ? 'youtube' : 'web', `https://s.test/${i}`, `Post ${i}`, `Maker ${i}`, i % 2 ? 'short' : 'article', topic, i % 2 ? 60 : 90]);
  const shorts = (l: any[]) => l.filter((i) => i.format === 'short').length, V = 'v-shorts';
  const first = await getFeed({ visitor: V, profile }); assert.equal(first.length, 10); assert.equal(shorts(first), 4); assert.ok(!('place' in first[0]) && !('seen' in first[0]));
  const second = await getFeed({ visitor: V, profile, exclude: first.map((i) => i.id) }); assert.equal(shorts(second), 4); assert.ok(!second.some((i) => first.some((f) => f.id === i.id)));
  assert.equal(shorts(await getFeed({ visitor: V, profile, filters: { format: 'article' } })), 0, 'a filter is obeyed'); assert.equal((await getFeed({ visitor: V, profile, filters: { format: 'short' } })).length, 10);
  const all = await q(`select id, format from items where url like 'https://s.test/%' order by id limit 44`);
  for (const i of all) { await q(`insert into views (visitor, item_id, at) values ($1,$2,greatest(now(), '2027-01-02T10:00:00Z'))`, [V, i.id]); if (i.format === 'short') await q('insert into learned (visitor, item_id, day) values ($1,$2,current_date)', [V, i.id]); }
  const later = await getFeed({ visitor: V, profile, since: new Date(Date.now() + 86400_000).toISOString() });
  assert.equal(shorts(later), 7); assert.ok(!later.filter((i) => i.format === 'short').some((i) => all.some((a) => a.id === i.id)), 'none they have seen');
  const rows = await q(`select t.name, s.value, s.last_status from sources s join topics t on t.id=s.topic_id where s.kind='yt_shorts'`);
  assert.ok(rows.length >= 30 && rows.every((r) => r.last_status === null)); assert.equal(new Set(rows.map((r) => r.name)).size, 28);
});
test('a search counts as done only once its videos were checked, and a job cut short does not leave a mark', async () => {
  const { fill, topUp } = await import('../lib/run'), [{ id }] = await q(`select id from topics where name='Sales'`), real = globalThis.fetch;
  process.env.YOUTUBE_API_KEY = 'k'; await q('delete from sources'); await q(`insert into sources (kind, value, topic_id) values ('yt_shorts', 'selling', $1)`, [id]);
  let atCheck: unknown = 'not asked'; process.env.ANTHROPIC_API_KEY = 'k';
  globalThis.fetch = (async (input: any) => { const u = String(input), json = (b: unknown) => new Response(JSON.stringify(b));
    if (u.includes('anthropic')) { atCheck = (await q('select last_run from sources'))[0].last_run; return json({ content: [{ type: 'text', text: '[]' }] }); }
    if (u.includes('/search')) return json({ items: [{ id: { videoId: 'sold' } }] });
    return json({ items: [{ id: 'sold', snippet: { title: 'Sell', description: 'd', channelTitle: 'c', channelId: 'UC1', publishedAt: new Date().toISOString(), liveBroadcastContent: 'none', thumbnails: {} }, contentDetails: { duration: 'PT1M' }, status: { embeddable: true } }] }); }) as any;
  try {
    await fill([id]); assert.equal(atCheck, null, 'not marked while the videos are being checked'); const [s] = await q('select last_run, last_status from sources'); assert.ok(s.last_run); assert.equal(s.last_status, 'Found 1');
    delete process.env.YOUTUBE_API_KEY; delete process.env.ANTHROPIC_API_KEY; await q('delete from sources'); await q(`update topics set checked_at=now()`);
    await q(`update topics set state='finding', checked_at=now() - interval '20 minutes' where id=$1`, [id]); await q(`update topics set state='finding' where name='AI'`); await topUp();
    assert.deepEqual((await q(`select name, state from topics where name in ('AI', 'Sales') order by name`)).map((t) => t.state), ['finding', 'ready'], 'one still at work is left alone');
  } finally { globalThis.fetch = real; }
});
