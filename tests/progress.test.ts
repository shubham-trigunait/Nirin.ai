import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { NextRequest } from 'next/server';

if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-prog-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's' });
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const day = (back = 0) => new Date(Date.now() - back * 86400_000).toISOString().slice(0, 10);
const req = (letter: string, body?: unknown, path = `/api/progress?day=${day()}`) => new NextRequest(`https://n.test${path}`, { method: body ? 'POST' : 'GET', headers: letter ? { cookie: `nirin_session=${letter.repeat(43)}` } : {}, body: body ? JSON.stringify(body) : undefined });
const ready = (async () => {
  const { q } = await import('../lib/db'), { hash, save } = await import('../lib/visitor');
  const topic = async (n: string) => (await q<{ id: number }>('select id from topics where name=$1', [n]))[0].id, fin = await topic('Finance'), sci = await topic('Science');
  for (const [l, id, name] of [['a', A, 'asha'], ['b', B, 'ben']]) { await q('insert into users (id, name, username, joined_at) values ($1,$2,$2,now())', [id, name]); await q(`insert into sessions (token, user_id, expires_at) values ($1,$2, now() + interval '1 day')`, [hash(l.repeat(43)), id]); await save(id, { started: true, topics: [fin], answers: {}, goals: {} }); }
  const item = async (url: string, o: any = {}) => (await q<{ id: number }>(`insert into items (platform,url,title,creator,format,status,published_at,owner,topic_id,score) values ('web',$1,$1,'c','article',$2,now(),$3,$4,70) returning id`, [url, o.status ?? 'published', o.owner ?? null, o.topic ?? fin]))[0].id;
  return { q, fin, sci, item, ...(await import('../app/api/progress/route')) };
})();

test('progress counts each post once, for its own person only', async () => {
  const { q, item, GET, POST } = await ready, one = await item('https://a.test/1'), secret = await item('https://a.test/mail', { status: 'mail', owner: A }), kept = await item('https://a.test/kept', { status: 'private' });
  assert.equal((await GET(req(''))).status, 401); assert.equal((await POST(req('', { day: day(), item: one }))).status, 401);
  const post = async (l: string, b: object) => (await POST(req(l, { day: day(), ...b }))).json();
  assert.equal((await post('a', { item: one })).posts, 1); assert.equal((await post('a', { item: one })).posts, 1, 'the same post again adds nothing');
  assert.equal((await post('b', { item: secret })).posts, 0, "someone else's newsletter cannot be claimed, which would show its title"); assert.equal((await post('b', { item: kept })).posts, 0); assert.equal((await post('a', { item: secret })).posts, 2);
  assert.equal((await (await GET(req('b'))).json()).posts, 0);
  assert.equal((await post('a', { seconds: 15 })).seconds, 15); assert.equal((await post('a', { seconds: 99999 })).seconds, 75, 'a report covers a minute at most'); assert.equal((await post('a', { seconds: -50 })).seconds, 75);
  const p = await post('a', { rested: true, goal: 5 }); assert.deepEqual([p.rested, p.goal, p.week.length, p.week[6].posts], [true, 5, 7, 2]); assert.equal((await POST(req('a', { day: day(), goal: 7 }))).status, 400);
  const { learnedLately } = await import('../lib/progress'); assert.deepEqual((await learnedLately(A)).map((i) => i.id).sort(), [one, secret].sort());
  await q(`update items set status='hidden' where id=$1`, [one]); assert.deepEqual((await learnedLately(A)).map((i) => i.id), [secret], 'a post that was taken down is not listed');
});

test('only a date near ours is accepted', async () => {
  const { cleanDay } = await import('../lib/progress');
  assert.equal(cleanDay(day()), day()); for (const v of ['2020-01-01', '2026-02-31', day(5), 'today', "2027-01-01'; drop", null, 5]) assert.equal(cleanDay(v), null, String(v));
});

test('one topic, or only what people share', async () => {
  const { q, fin, sci, item } = await ready, { POST } = await import('../app/api/feed/route');
  const f = await item('https://a.test/fin'), s = await item('https://a.test/sci', { topic: sci }), shared = await item('https://a.test/shared', { status: 'private' });
  await q('update items set topic_id=null where id=$1', [shared]); await q('insert into shares (item_id, visitor) values ($1,$2)', [shared, B]); const own = (await q<{ id: number }>(`insert into topics (name, color, owner) values ('Chess','#123456',$1) returning id`, [B]))[0].id;
  const ids = async (l: string, filters: object) => ((await (await POST(req(l, { have: [], filters, since: new Date().toISOString() }, '/api/feed'))).json()) as { id: number }[]).map((i) => i.id);
  const fins = await ids('a', { topic: fin }); assert.ok(fins.includes(f) && !fins.includes(shared) && !fins.includes(s), 'posts shared with everyone do not leak into one topic');
  assert.deepEqual(await ids('a', { topic: sci }), [s]); assert.deepEqual(await ids('a', { shared: '1' }), [shared]); assert.deepEqual(await ids('b', { shared: '1' }), [], 'not your own');
  const all = await ids('a', {}); assert.deepEqual((await ids('a', { topic: own })).sort(), all.sort(), "someone else's own topic is ignored, and nothing about it is said");
});

test('progress goes when its person does', async () => {
  const { q } = await ready, { DELETE } = await import('../app/api/me/route');
  await DELETE(new NextRequest('https://n.test/api/me', { method: 'DELETE', headers: { cookie: `nirin_session=${'a'.repeat(43)}` } }));
  assert.equal((await q('select 1 from learned where visitor=$1', [A])).length + (await q('select 1 from days where visitor=$1', [A])).length, 0);
});
