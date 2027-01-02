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
