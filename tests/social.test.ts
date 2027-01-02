import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { NextRequest } from 'next/server';

if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-soc-'));
Object.assign(process.env, { ANTHROPIC_API_KEY: 'k', GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 's', CRON_SECRET: 'a-long-random-secret-1' });
let fine = true, asked = 0;
globalThis.fetch = (async (_: any, init: any) => { const b = JSON.parse(init.body); if (/suits a general audience/.test(b.system)) asked++; return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ suitable: fine }) }] })); }) as any;
const id = (d: string) => `${d.repeat(8)}-${d.repeat(4)}-4${d.repeat(3)}-8${d.repeat(3)}-${d.repeat(12)}`;
const P = { asha: id('1'), ben: id('2'), chi: id('3'), dev: id('4'), eve: id('5') } as const;
const req = (path: string, letter: string, method = 'GET', body?: unknown) => new NextRequest(`https://n.test${path}`, { method, headers: letter ? { cookie: `nirin_session=${letter.repeat(43)}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) });
const ready = (async () => {
  const { q } = await import('../lib/db'), { hash, save } = await import('../lib/visitor');
  for (const [name, who] of Object.entries(P)) { await q(`insert into users (id, name, username, joined_at) values ($1,$2,$3,now())`, [who, `${name} Realname`, name]); await q(`insert into sessions (token, user_id, expires_at) values ($1,$2, now() + interval '1 day')`, [hash(name[0].repeat(43)), who]); }
  const topic = async (n: string) => (await q<{ id: number }>('select id from topics where name=$1', [n]))[0].id, con = await topic('Consulting'), sci = await topic('Science');
  const follow = (who: string, ...topics: number[]) => save(who, { started: true, topics, answers: {}, goals: {} });
  await follow(P.asha, sci); await follow(P.ben, con); await follow(P.chi, con, sci); await follow(P.dev, sci); await follow(P.eve, con);
  const item = async (url: string, by: string, more: any = {}) => { const [i] = await q<{ id: number }>(`insert into items (platform,url,title,creator,format,status,published_at,embed_id,owner,topic_id,score) values ($1,$2,$3,'Someone','post',$4,now(),$5,$6,$7,$8) returning id`, [more.platform ?? 'linkedin', url, more.title ?? 'LinkedIn post', more.status ?? 'private', 'urn:li:activity:1', more.owner ?? null, more.topic ?? null, more.topic ? 70 : 0]); await q('insert into reactions (item_id, visitor, saved) values ($1,$2,true)', [i.id, by]); return i.id; };
  const { getFeed } = await import('../lib/feed'), { profile } = await import('../lib/visitor');
  const feed = async (who: string, o: any = {}) => getFeed({ visitor: who, profile: await profile(who), limit: 60, ...o });
  return { q, con, sci, item, feed };
})();

test('a saved LinkedIn post stays private until it is shared, then reaches people on that topic', async () => {
  const { q, con, sci, item, feed } = await ready, { POST, DELETE, GET } = await import('../app/api/post/route');
  const one = await item('https://www.linkedin.com/feed/update/1', P.asha), has = async (who: string) => (await feed(who)).find((i) => i.id === one);
  for (const who of Object.values(P)) assert.ok(!(await has(who)), 'private at first');
  assert.equal((await POST(req('/api/post', '', 'POST', { id: one, topic: con }))).status, 401); assert.equal((await POST(req('/api/post', 'b', 'POST', { id: one, topic: con }))).status, 400, "someone else's private save cannot be shared");
  assert.equal((await POST(req('/api/post', 'a', 'POST', { id: one }))).status, 400, 'a topic is needed'); assert.equal((await POST(req('/api/post', 'a', 'POST', { id: one, topic: 99999 }))).status, 400);
  assert.equal((await POST(req('/api/post', 'a', 'POST', { id: one, topic: con }))).status, 200);
  const b = (await has(P.ben))!; assert.deepEqual([b.topic, b.platform, b.embed_id, b.posted], ['Consulting', 'linkedin', 'urn:li:activity:1', false]); assert.deepEqual(b.shared_by, { username: 'asha', photo: '', mine: false, more: 0 });
  assert.ok(!JSON.stringify(await feed(P.ben)).includes('Realname') && !JSON.stringify(await feed(P.ben)).includes(P.asha), 'no name and no account ID');
  assert.ok(await has(P.chi)); assert.ok(!(await has(P.dev)), 'not for people who do not follow the topic');
  const mine = (await feed(P.asha, { filters: { saved: '1' } })).find((i) => i.id === one)!; assert.equal(mine.posted, true); assert.equal(mine.shared_by!.mine, true);
  // A second person shares it under another topic.
  assert.equal((await POST(req('/api/post', 'c', 'POST', { id: one, topic: sci }))).status, 200); assert.equal((await has(P.dev))!.shared_by!.username, 'chi'); assert.equal((await has(P.dev))!.topic, 'Science'); assert.equal((await has(P.ben))!.shared_by!.username, 'asha');
  assert.deepEqual((await (await GET(req(`/api/post?id=${one}`, 'a'))).json()).shared, true);
  await DELETE(req('/api/post', 'a', 'DELETE', { id: one })); assert.ok(!(await has(P.ben)), 'private again'); assert.ok(await has(P.dev), 'the other share is untouched');
  const react = (await import('../app/api/react/route')).POST; assert.equal((await react(req('/api/react', 'd', 'POST', { id: one, vote: 1, saved: true }))).status, 200, 'others can save it');
  await react(req('/api/react', 'c', 'POST', { id: one, vote: 0, saved: false })); assert.ok(!(await has(P.chi)), 'removing it from the Library ends the share');
  assert.ok((await feed(P.dev, { filters: { saved: '1' } })).some((i) => i.id === one), 'whoever saved it keeps it');
  assert.equal((await q('select 1 from shares')).length, 0);
});

test('what cannot be shared', async () => {
  const { q, con, item, feed } = await ready, { post } = await import('../lib/post');
  const mail = await item('https://mail.google.com/1', P.asha, { platform: 'email', status: 'mail', owner: P.asha }); await assert.rejects(post(P.asha, mail, con), /cannot be shared/);
  const hidden = await item('https://h.test/1', P.asha, { platform: 'web', status: 'hidden' }); await assert.rejects(post(P.asha, hidden, con), /cannot be shared/);
  await assert.rejects(post(P.asha, await item('https://x.test/1', P.asha, { platform: 'web', title: 'Hot nudes' }), con), /does not suit/); assert.equal(asked, 0);
  const web = await item('https://w.test/1', P.asha, { platform: 'web', title: 'Double your money' }); fine = false; await assert.rejects(post(P.asha, web, con), /does not suit/); fine = true; await post(P.asha, web, con); assert.equal(asked, 2, 'links are checked first');
  const own = (await q<{ id: number }>(`insert into topics (name, color, owner) values ('Secret','#fff',$1) returning id`, [P.asha]))[0].id; await assert.rejects(post(P.asha, web, own), /Choose a topic/, 'a personal topic stays personal');
  const many = []; for (let n = 0; n < 21; n++) many.push(await item(`https://www.linkedin.com/feed/update/m${n}`, P.eve)); for (const m of many.slice(0, 20)) await post(P.eve, m, con); await assert.rejects(post(P.eve, many[20], con), /Share more tomorrow/);
  await q('delete from shares where visitor=$1', [P.eve]); assert.ok((await feed(P.ben)).every((i) => i.platform !== 'email'));
});

test('reports, hiding a person, and the owner has the last word', async () => {
  const { q, con, sci, item, feed } = await ready, { mute, post, report, unpost } = await import('../lib/post');
  const bad = await item('https://www.linkedin.com/feed/update/bad', P.asha); await post(P.asha, bad, con);
  const sees = async (who: string) => (await feed(who)).some((i) => i.id === bad);
  await assert.rejects(report(P.asha, bad), /no longer/, 'not your own');
  await report(P.ben, bad); await report(P.ben, bad); assert.ok(!(await sees(P.ben)), 'gone for the one who reported'); assert.ok(await sees(P.chi));
  await report(P.chi, bad); assert.ok(await sees(P.eve)); await report(P.dev, bad); assert.ok(!(await sees(P.eve)), 'three reports hide it');
  await unpost(P.asha, bad); await post(P.asha, bad, con); assert.ok(!(await sees(P.eve)), 'sharing again does not undo that');
  await q(`update shares set state='cleared' where item_id=$1`, [bad]); assert.ok(await sees(P.eve)); await q(`update shares set state='removed' where item_id=$1`, [bad]); assert.ok(!(await sees(P.eve))); await assert.rejects(post(P.eve, bad, con), /cannot be shared|taken down/);
  const ok = await item('https://www.linkedin.com/feed/update/ok', P.asha, {}); await post(P.asha, ok, con); assert.ok((await feed(P.eve)).some((i) => i.id === ok)); await mute(P.eve, 'ASHA'); assert.ok(!(await feed(P.eve)).some((i) => i.id === ok)); assert.ok((await feed(P.chi)).some((i) => i.id === ok));
  // Something already in the shared feed, shared under a topic it was not filed in.
  const pub = await item('https://p.test/1', P.chi, { platform: 'web', status: 'published', topic: sci, title: 'Known' }); await post(P.chi, pub, con);
  assert.deepEqual((await feed(P.ben)).filter((i) => i.id === pub).map((i) => [i.topic, i.shared_by!.username]), [['Consulting', 'chi']]); assert.equal((await feed(P.dev)).find((i) => i.id === pub)!.shared_by, null, 'no name where it was not shared');
  // Leaving takes everything along.
  await (await import('../app/api/me/route')).DELETE(req('/api/me', 'c', 'DELETE')); assert.equal((await q('select 1 from shares where visitor=$1', [P.chi])).length, 0); assert.ok(!(await feed(P.ben)).some((i) => i.id === pub));
});

test('new shares are near the top, and one person cannot fill the feed', async () => {
  const { q, con, item, feed } = await ready, { post } = await import('../lib/post'); await q('delete from shares'); await q('delete from mutes');
  for (let n = 0; n < 12; n++) await q(`insert into items (platform,url,title,creator,format,topic_id,score,status,published_at) values ('web',$1,'Good read',$2,'article',$3,85,'published',now())`, [`https://g.test/${n}`, `site ${n}`, con]);
  for (let n = 0; n < 8; n++) await post(P.asha, await item(`https://www.linkedin.com/feed/update/s${n}`, P.asha), con);
  const top = (await feed(P.eve, { limit: 10 })).map((i) => !!i.shared_by); assert.equal(top[0], true); const n = top.filter(Boolean).length; assert.ok(n >= 1 && n <= 5, String(n));
});

test('sharing with all of Nirin, and what a profile shows', async () => {
  const { q, con, sci, item, feed } = await ready, { mute, post, unmute, unpost } = await import('../lib/post'), { POST, GET } = await import('../app/api/post/route'); await q('delete from shares'); await q('delete from mutes'); await q('delete from reports');
  const all = await item('https://www.linkedin.com/feed/update/all', P.asha), one = await item('https://www.linkedin.com/feed/update/one', P.asha), kept = await item('https://www.linkedin.com/feed/update/kept', P.asha);
  assert.equal((await POST(req('/api/post', 'a', 'POST', { id: all, to: 'all' }))).status, 200); await post(P.asha, one, con);
  for (const who of [P.ben, P.dev, P.eve]) assert.ok((await feed(who)).some((i) => i.id === all && i.shared_by!.username === 'asha'), 'whatever they follow'); assert.ok(!(await feed(P.dev)).some((i) => i.id === one));
  assert.equal((await (await GET(req(`/api/post?id=${all}`, 'a'))).json()).to, 'all');
  const page = async (who: string, person = 'asha', o: any = {}) => (await feed(who, { person, ...o })).map((i) => i.id);
  await q(`update shares set created_at=now() - interval '1 hour' where item_id=$1`, [all]);
  assert.deepEqual(await page(P.dev), [one, all], 'everything they share, newest first, even on topics the reader does not follow'); assert.ok(!(await page(P.asha)).includes(kept), 'never what they only saved, even to themselves');
  assert.deepEqual(await page(P.dev, 'ASHA', { limit: 1, offset: 1 }), [all]); assert.deepEqual(await page(P.dev, 'nobody'), []); assert.deepEqual(await page(P.dev, 'dev'), []);
  await mute(P.dev, 'asha'); assert.deepEqual(await page(P.dev), []); await unmute(P.dev, 'asha'); assert.equal((await page(P.dev)).length, 2);
  await q(`update shares set state='held' where item_id=$1`, [one]); assert.deepEqual(await page(P.dev), [all]); await unpost(P.asha, all); assert.deepEqual(await page(P.dev), []);
  await q('delete from shares'); const own: number[] = []; for (let n = 0; n < 8; n++) { const i = await item(`https://www.linkedin.com/feed/update/t${n}`, P.asha); own.push(i); await post(P.asha, i, null); }
  assert.equal((await q('select 1 from shares where visitor=$1 and topic_id is null', [P.asha])).length, 8, 'no smaller limit for everyone'); assert.ok(!(await feed(P.asha)).some((i) => own.includes(i.id)), 'their own shares do not fill their own feed'); assert.ok((await feed(P.asha, { filters: { saved: '1' } })).some((i) => own.includes(i.id) && i.posted));
});

/** A tiny picture with a location hidden in it, as phones make them. */
const jpeg = (w = 320) => Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe0, 0, 16]), Buffer.alloc(14, 1), Buffer.from([0xff, 0xe1, 0, 22]), Buffer.from('Exif GPS 19.07,72.87'), Buffer.from([0xff, 0xdb, 0, 67]), Buffer.alloc(65, 2), Buffer.from([0xff, 0xc0, 0, 17, 8, 1, 64, w >> 8, w & 255, 3]), Buffer.alloc(9, 3), Buffer.from([0xff, 0xda, 0, 12]), Buffer.alloc(200, 4), Buffer.from([0xff, 0xd9])]);
test('pictures: checked, cleaned and replaced', async () => {
  const { q } = await ready, { cleanJpeg } = await import('../lib/people'), { POST, DELETE } = await import('../app/api/me/photo/route'), { GET } = await import('../app/api/photo/[id]/route');
  const out = cleanJpeg(jpeg())!; assert.ok(out && !out.includes('GPS') && out.subarray(-2).equals(Buffer.from([0xff, 0xd9])), 'where it was taken is removed');
  for (const b of [Buffer.alloc(0), Buffer.from('<svg onload=alert(1)>'.repeat(20)), jpeg(5000), jpeg().subarray(0, 60), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 0]), Buffer.alloc(300)]), Buffer.concat([jpeg(), Buffer.alloc(200_000)])]) assert.equal(cleanJpeg(b), null);
  const add = async (data: string, who = 'd') => POST(req('/api/me/photo', who, 'POST', { data })), get = (p: string) => GET(req('/', ''), { params: Promise.resolve({ id: p }) });
  assert.equal((await add(jpeg().toString('base64'), '')).status, 401); assert.equal((await add('bm90IGEgcGljdHVyZQ==')).status, 400);
  const a = (await (await add(jpeg().toString('base64'))).json()).photo, pic = await get(a); assert.equal(pic.status, 200); assert.equal(pic.headers.get('content-type'), 'image/jpeg'); assert.ok(!Buffer.from(await pic.arrayBuffer()).includes('GPS'));
  const b = (await (await add(jpeg().toString('base64'))).json()).photo; assert.notEqual(a, b); assert.equal((await get(a)).status, 404, 'the old address stops working'); assert.equal((await get("x' or 1=1")).status, 404);
  await DELETE(req('/api/me/photo', 'd', 'DELETE')); assert.equal((await get(b)).status, 404); assert.equal((await q('select photo from users where id=$1', [P.dev]))[0].photo, '');
});
