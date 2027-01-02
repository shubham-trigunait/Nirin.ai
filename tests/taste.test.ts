import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server';
if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-taste-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's' });
import { mix } from '../lib/mix';
import { learnTaste, worth, type Visit } from '../lib/taste';

const visit = (o: Partial<Visit> = {}): Visit => ({ topic_id: 1, topic2: null, tags: ' ai ', creator: 'Ann', kind: 'web/article', stay: 12, useful: null, vote: 0, saved: false, finished: false, shared: false, days: 0, ...o });
const many = (n: number, o: Partial<Visit>) => Array.from({ length: n }, () => visit(o));
test('each visit is worth what it says', () => {
  const w = (o: Partial<Visit>) => worth(visit(o))!;
  assert.ok(w({ shared: true }) > w({ saved: true }) && w({ saved: true }) > w({ finished: true }) && w({ finished: true }) > w({}) && w({}) > w({ stay: 5 }) && w({ stay: 5 }) > w({ stay: 1.2 }) && w({ stay: 1.2 }) > w({ vote: -1 }));
  assert.equal(w({ stay: 600 }), w({ stay: 11 }), 'a long stay earns no more than a short one'); assert.equal(worth(visit({ stay: null })), null, 'older visits say nothing');
  assert.ok(w({ stay: 2, finished: true }) > 0, 'a short post that was finished is not a skip'); assert.ok(w({ useful: false, finished: true }) < 0);
});
test('taste is learned against the person’s own average, gently, and fades', () => {
  const t = learnTaste([...many(15, { finished: true }), ...many(15, { topic_id: 2, creator: 'Bo', tags: ' sales ', stay: 1 })]);
  assert.ok(t.topics[1] > 4 && t.topics[2] < -4); assert.ok(t.creators.ann > 0 && t.creators.bo < 0); assert.deepEqual(t.met.sort(), ['ann', 'bo']); assert.equal(t.seen[1], 15);
  assert.deepEqual(learnTaste(many(30, { finished: true })).topics, {}, 'someone who finishes everything has no favourite');
  const few = learnTaste([visit({ finished: true }), visit({ topic_id: 2, creator: 'Bo', stay: 1 })]); assert.ok(Math.abs(few.topics[1]) < 2); assert.deepEqual(few.met, []);
  const old = learnTaste([...many(15, { finished: true, days: 55 }), ...many(15, { topic_id: 2, creator: 'Bo', finished: true }), ...many(15, { stay: 1 })]); assert.ok(old.topics[2] > old.topics[1], 'what they enjoy now counts most');
  for (const v of [t, old]) for (const [k, most] of [['topics', 9], ['tags', 5], ['creators', 9], ['formats', 5]] as const) assert.ok(Object.values(v[k]).every((x) => Math.abs(x) <= most));
});
test('a page opens with the best post and keeps one place for someone new', () => {
  const row = (id: number, o = {}) => ({ id, place: 100 - id, platform: 'web', format: 'article', seen: false, vote: 0, novel_line: null, ...o }), rows = [...Array(20)].map((_, i) => row(i));
  const shorts = [...Array(9)].map((_, i) => row(30 + i, { platform: 'youtube', format: 'short' })), fresh = row(60, { novel_line: 1 });
  const page = mix([...rows, ...shorts, fresh], 0.4, 10, true); assert.equal(page[0].id, 0); assert.equal(page[6].id, 60); assert.equal(page.filter((r) => r.format === 'short').length, 4); assert.equal(new Set(page.map((r) => r.id)).size, 10);
  assert.ok(!mix([...rows, row(61, { novel_line: 1, seen: true })], 0.4, 10).some((r) => r.id === 61));
});

const ready = (async () => {
  const { q } = await import('../lib/db'), { hash } = await import('../lib/visitor'), A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
  for (const [l, id] of [['a', A], ['b', B]]) { await q('insert into users (id, name, username, joined_at) values ($1,$2,$2,now())', [id, `n${l}`]); await q(`insert into sessions (token, user_id, expires_at) values ($1,$2, now() + interval '1 day')`, [hash(l.repeat(43)), id]); }
  return { q, A, B, ...(await import('../app/api/seen/route')), ...(await import('../lib/feed')) };
})();
const send = async (who: string, body: unknown) => (await (await ready).POST(new NextRequest('https://n.test/api/seen', { method: 'POST', headers: who ? { cookie: `nirin_session=${who.repeat(43)}` } : {}, body: JSON.stringify(body) }))).json();
test('visits are added up, checked and kept to their own person', async () => {
  const { q, A, B } = await ready, [{ id }] = await q(`insert into items (platform,url,title,creator,format,status,published_at,score) values ('web','https://v.test/1','t','c','article','published',now(),70) returning id`);
  await send('a', { useful: { id, yes: true } }); assert.equal((await q('select 1 from views')).length, 0, 'only for a post they saw');
  await send('a', { visits: [{ id, stay: 4.5 }] }); await send('a', { visits: [{ id, stay: 9e5 }] }); await send('a', { useful: { id, yes: true } });
  assert.deepEqual(await q('select visitor, stay::float8 as stay, useful from views'), [{ visitor: A, stay: 124.5, useful: true }], 'one visit counts for two minutes at most');
  await send('a', { visits: [{ id, stay: -1 }, { id: 'x', stay: 2 }, { id: 99999999, stay: 2 }, { id, stay: '5' }, null] }); await send('b', { useful: { id, yes: false } }); await send('', { visits: [{ id, stay: 3 }] });
  assert.equal((await q('select 1 from views')).length, 1); assert.equal((await q('select useful from views'))[0].useful, true); assert.equal((await q('select 1 from views where visitor=$1', [B])).length, 0);
});
test('the feed brings more of what someone finishes, without letting weak posts win', async () => {
  const { q, A, B, getFeed } = await ready, ids = (await q(`select id from topics where name in ('AI', 'Sales') order by name`)).map((t) => t.id), profile: any = { started: true, topics: ids, answers: {}, goals: {}, added: {} };
  await q('delete from items');
  const add = async (n: number, topic: number, maker: string, score: number, tag: string) => (await q(`insert into items (platform,url,title,excerpt,creator,format,status,published_at,topic_id,score,tags,created_at) values ('web',$1,$1,'x',$2,'article','published',now(),$3,$4,$5,now() - interval '9 days') returning id`, [`https://t.test/${maker}/${n}`, `${maker}${n % 6}`, topic, score, ` ${tag} `]))[0].id;
  for (let i = 0; i < 24; i++) for (const [t, m, tag] of [[ids[0], 'ai', 'ai'], [ids[1], 'sales', 'sales']] as const) { const id = await add(i, t, m, 75, tag); if (i < 12) { await q(`insert into views (visitor, item_id, at, stay) values ($1,$2, now() - interval '1 day', $3)`, [A, id, m === 'ai' ? 20 : 1]); if (m === 'ai') await q('insert into learned (visitor, item_id, day) values ($1,$2,current_date)', [A, id]); } }
  const weak = await add(99, ids[0], 'ai', 56, 'ai'), fresh = await add(1, ids[1], 'newcomer', 74, 'sales');
  const mine = await getFeed({ visitor: A, profile }), theirs = await getFeed({ visitor: B, profile }), ai = (l: any[]) => l.filter((i) => i.topic === 'AI').length;
  assert.ok(ai(mine) >= 7, `${ai(mine)} of 10`); assert.ok(ai(theirs) >= 4 && ai(theirs) <= 6, 'nobody else’s feed changes'); assert.equal(mine[6].id, fresh, 'the seventh is from someone new'); assert.ok(!mine.some((i) => i.id === weak)); assert.ok(!('novel_line' in mine[0]));
  const more = await getFeed({ visitor: A, profile, exclude: mine.map((i) => i.id) }); assert.ok(more.length && !more.some((i) => mine.some((m) => m.id === i.id)));
});
