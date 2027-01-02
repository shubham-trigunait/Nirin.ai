import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { byKeywords, readVerdicts } from '../lib/classify';
import { isPrivateIp } from '../lib/http';
import { identify } from '../lib/sources/link';
import { parseFeed } from '../lib/sources/web';
import { seconds } from '../lib/sources/youtube';
import { canonical, plain } from '../lib/text';
import type { Candidate } from '../lib/types';

process.env.PGLITE_DIR = process.env.DATABASE_URL ? '' : mkdtempSync(join(tmpdir(), 'sift-'));
const now = new Date().toISOString();

test('reads RSS, Atom and podcast feeds', () => {
  const [a, p] = parseFeed(`<?xml version="1.0"?><rss xmlns:dc="d" xmlns:atom="a"><channel><title>Port &amp; Co</title><atom:link href="https://p.test/feed" rel="self"/><link>https://p.test</link>
    <item><title><![CDATA[Yard&#8217;s <b>limits</b>]]></title><link>https://p.test/1?a=1&amp;b=2</link><dc:creator>Asha</dc:creator><description>&lt;p&gt;Hi &amp;amp; bye&lt;/p&gt;</description><pubDate>${now}</pubDate></item>
    <item><title>Ep 1</title><guid isPermaLink="false">zz</guid><enclosure url="https://p.test/e.mp3" type="audio/mpeg"/><pubDate>${now}</pubDate></item></channel></rss>`, 'https://p.test/feed');
  assert.equal(a.title, 'Yard’s limits'); assert.equal(a.url, 'https://p.test/1?a=1&b=2');
  assert.equal(a.creator, 'Asha, Port & Co'); assert.equal(a.excerpt, 'Hi & bye'); assert.equal(a.creatorUrl, 'https://p.test/');
  assert.equal(p.format, 'podcast'); assert.equal(p.embedId, 'https://p.test/e.mp3');
  const [e] = parseFeed(`<feed><title>Blog</title><link rel="self" href="https://b.test/atom"/><link href="https://b.test/"/><entry><title type="html">One</title><link rel="alternate" href="https://b.test/1"/><author><name>Ravi</name></author><updated>${now}</updated></entry></feed>`, 'https://b.test/atom');
  assert.equal(e.url, 'https://b.test/1'); assert.equal(e.creator, 'Ravi, Blog');
});

test('recognises links from each platform', () => {
  assert.deepEqual([identify('https://youtube.com/shorts/abcdefghijk?si=1').format, identify('https://youtu.be/abcdefghijk').embedId], ['short', 'abcdefghijk']);
  assert.equal(identify('https://www.instagram.com/reel/C_a-1/?igsh=x').url, 'https://www.instagram.com/reel/C_a-1/');
  assert.equal(identify('https://twitter.com/a/status/123').url, 'https://x.com/a/status/123');
  assert.equal(identify('https://www.linkedin.com/posts/someone_hello-activity-7123456789012345678-AbCd?utm_source=x').embedId, 'urn:li:activity:7123456789012345678');
  assert.throws(() => identify('https://www.linkedin.com/in/someone'));
});

test('small helpers', () => {
  assert.equal(seconds('PT1M5S'), 65); assert.equal(seconds('P1DT1H'), 90000);
  assert.equal(canonical('https://A.test/x/?utm_source=q&id=2#top'), 'https://a.test/x?id=2');
  assert.throws(() => canonical('javascript:alert(1)'));
  assert.equal(plain('&lt;script&gt;x&lt;/script&gt;ok'), 'ok');
  for (const ip of ['127.0.0.1', '10.1.1.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fd00::1', '::ffff:7f00:1']) assert.ok(isPrivateIp(ip), ip);
  assert.ok(!isPrivateIp('8.8.8.8')); assert.ok(!isPrivateIp('2606:4700::1111'));
});

const cand = (o: Partial<Candidate>): Candidate => ({ platform: 'web', url: 'https://t.test/1', title: 't', excerpt: '', creator: 'c', creatorUrl: null, thumb: null, embedId: null, format: 'article', publishedAt: now, ...o });
const topics = [{ id: 1, name: 'AI', description: '', keywords: 'ai, llm', color: '' }, { id: 2, name: 'Ports', description: '', keywords: 'port, container', color: '' }];

test('sorting into topics', () => {
  assert.equal(byKeywords(cand({ title: 'Container port report' }), topics).topicId, 2);
  assert.equal(byKeywords(cand({ title: 'He said maintain' }), topics).topicId, null, 'no match inside other words');
  const v = readVerdicts('Here: [{"i":0,"topic":2,"score":130,"reason":"x","safe":true,"tags":["shipping","bogus"]},{"i":9,"topic":1,"score":5},{"i":1,"topic":77,"score":90,"safe":true}]', [cand({}), cand({})], topics);
  assert.deepEqual(v.get(0), { topicId: 2, also: null, score: 100, reason: 'x', tags: ' shipping ', by: 'ai' }); assert.equal(v.size, 2); assert.equal(v.get(1)!.score, 0);
  const two = (also: string) => readVerdicts(`[{"i":0,"topic":2,"also":${also},"score":90,"safe":true}]`, [cand({})], topics).get(0)!.also; assert.deepEqual(['1', '2', '77', '"1"', 'null'].map(two), [1, null, null, null, null], 'a second topic must be a different, known one');
  assert.equal(readVerdicts('[{"i":0,"topic":2,"score":90}]', [cand({})], topics).get(0)!.score, 0, 'not marked safe means not shown');
  assert.equal(readVerdicts('[{"i":0,"topic":2,"score":90,"safe":true}]', [cand({ title: 'NSFW port clip' })], topics).get(0)!.score, 0);
  assert.equal(byKeywords(cand({ title: 'Sexy container port' }), topics).score, 0); assert.equal(byKeywords(cand({ title: 'Container port in Essex' }), topics).topicId, 2);
});

test('a full collection with every source, mocked', async () => {
  Object.assign(process.env, { YOUTUBE_API_KEY: 'k', INSTAGRAM_TOKEN: 'k', INSTAGRAM_USER_ID: '1', X_BEARER_TOKEN: 'k', ANTHROPIC_API_KEY: 'k' });
  const { q } = await import('../lib/db'); const { collect } = await import('../lib/run'); const { getFeed } = await import('../lib/feed');
  await q('delete from sources');
  const ids = (await q<{ id: number }>('select id from topics order by id')).map((t) => t.id);
  for (const [k, v] of [['yt_shorts', 'pm'], ['yt_channel', '@a'], ['ig_creator', 'maker'], ['x_account', '@dev'], ['feed', 'https://1.1.1.1/feed'], ['hn_search', 'ai'], ['feed', 'http://127.0.0.1/']]) await q('insert into sources (kind,value,topic_id) values ($1,$2,$3)', [k, v, ids[0]]);
  const seen: string[] = []; let claudeCalls = 0, summaryCalls = 0;
  const vid = (id: string, d: string) => ({ id, snippet: { title: `V ${id}`, description: 'd', channelTitle: 'Chan', channelId: 'UC1', publishedAt: now, liveBroadcastContent: 'none', thumbnails: {} }, contentDetails: { duration: d }, status: { embeddable: true } });
  const { net } = await import('../lib/net'); const real = net.ask; // pages go through the mock, except addresses the real one refuses
  net.ask = async (u, m) => { if (u.hostname === '127.0.0.1') return real(u, m); const r = await fetch(u); return { status: r.status, location: null, text: await r.text() }; };
  globalThis.fetch = (async (input: any, init: any) => {
    const u = String(input); seen.push(u);
    const ok = (b: any) => new Response(typeof b === 'string' ? b : JSON.stringify(b));
    if (u.includes('/youtube/v3/search')) return ok({ items: [{ id: { videoId: 'aaaaaaaaaaa' } }] });
    if (u.includes('/youtube/v3/channels')) return ok({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
    if (u.includes('/youtube/v3/playlistItems')) return ok({ items: [{ contentDetails: { videoId: 'aaaaaaaaaaa' } }, { contentDetails: { videoId: 'bbbbbbbbbbb' } }] });
    if (u.includes('/youtube/v3/videos')) return ok({ items: [vid('aaaaaaaaaaa', 'PT45S'), vid('bbbbbbbbbbb', 'PT10M')].filter((v) => decodeURIComponent(u).includes(v.id)) });
    if (u.includes('graph.facebook.com')) return ok({ business_discovery: { username: 'maker', name: 'Maker', media: { data: [{ caption: 'Reel one\nmore', media_type: 'VIDEO', permalink: 'https://www.instagram.com/reel/CODE1/', timestamp: now }] } } });
    if (u.includes('api.x.com')) return ok({ data: [{ id: '55', text: 'A post &amp; more', author_id: '9', created_at: now }], includes: { users: [{ id: '9', name: 'Dev', username: 'dev' }] } });
    if (u.includes('hn.algolia')) return ok({ hits: [{ url: 'https://art.test/x', title: 'An article', created_at: now, author: 'poster' }] });
    if (u.startsWith('https://1.1.1.1')) return ok(`<rss><channel><title>S</title><link>https://s.test</link><item><title>Low quality</title><link>https://s.test/1</link><pubDate>${now}</pubDate></item></channel></rss>`);
    if (u.includes('api.anthropic.com')) {
      claudeCalls++;
      const list = JSON.parse(JSON.parse(init.body).messages[0].content);
      if (!Array.isArray(list)) { claudeCalls--; summaryCalls++; return ok({ content: [{ type: 'text', text: '["Point one is here.","Point two is here."]' }] }); }
      return ok({ content: [{ type: 'text', text: JSON.stringify(list.map((c: any) => ({ i: c.i, topic: ids[1], score: c.title === 'Low quality' ? 10 : 80, reason: 'r', safe: true, tags: ['ai'] }))) }] });
    }
    if (u === 'https://art.test/robots.txt') return ok('User-agent: *\nDisallow: /private');
    throw new Error(`unexpected ${u}`);
  }) as any;
  assert.equal(await collect(), 'Added 5 of 6 new items. 1 sources failed. Running low: Product management, Ports and shipping, Business and startups, Career growth and 23 more.');
  const none = { started: true, topics: [] as number[], answers: {} as Record<string, string>, goals: {} };
  const get = (filters = {}, visitor = '', p = {}) => getFeed({ visitor, filters, profile: { ...none, ...p } });
  const feed = await get();
  assert.deepEqual(feed.map((f) => f.platform).sort(), ['instagram', 'web', 'x', 'youtube', 'youtube']);
  assert.ok(feed.every((f) => f.creator && f.url.startsWith('https://')));
  assert.equal(feed.find((f) => f.platform === 'web')!.creator, 'art.test', 'credits the publisher, not the person who posted the link');
  assert.ok(!seen.some((u) => u.includes('127.0.0.1')), 'private addresses are never fetched');
  assert.equal((await get({ format: 'short' })).length, 2);
  assert.equal((await get({}, '', { topics: [ids[0]] })).length, 0);
  assert.equal(await collect(), 'Added 0 of 0 new items. 1 sources failed. Running low: Product management, Ports and shipping, Business and startups, Career growth and 23 more.'); assert.equal(claudeCalls, 1, 'known items are not judged twice');

  await q('insert into reactions (item_id, visitor, saved) values ($1,$2,true)', [feed[0].id, 'me']);
  assert.equal((await get({ saved: '1' }, 'me')).length, 1); assert.equal((await get({ saved: '1' }, 'you')).length, 0);
  await q(`update items set refreshed_at = now() - interval '25 days', embed_id = 'ccccccccccc' where embed_id = 'bbbbbbbbbbb'`);
  await collect();
  assert.equal((await get({ format: 'video' })).length, 0, 'deleted YouTube videos are removed');
});

test('summaries, robots and questions', async () => {
  const { articleText, introBullets, readBullets, robotsAllow } = await import('../lib/summary');
  assert.equal(articleText('<nav><p>Menu menu menu menu menu menu menu</p></nav><article><p>This is the first real paragraph of text.</p><script>x</script></article>'), 'This is the first real paragraph of text.');
  assert.deepEqual(readBullets('Sure: ["- One useful point", 4, "x"]'), ['One useful point']);
  assert.equal(introBullets('Rates rose 3.5 per cent this week. Carriers expect more. Ok.').length, 2);
  const r = 'User-agent: *\nDisallow: /a\nAllow: /a/ok\n\nUser-agent: GPTBot\nDisallow: /';
  assert.ok(!robotsAllow(r, '/a/x')); assert.ok(robotsAllow(r, '/a/ok/1')); assert.ok(robotsAllow(r, '/b')); assert.ok(!robotsAllow('User-agent: NirinBot\nDisallow: /', '/b')); assert.ok(robotsAllow('', '/'));
  const { QUESTIONS, TAGS, GOALS, weights, tuned } = await import('../lib/persona');
  for (const q of QUESTIONS) { assert.ok(q.options.length >= 3 && q.options.length <= 10); for (const o of q.options) for (const k of Object.keys(o.w)) assert.ok(k in TAGS || /^f:(short|video|article|podcast)$/.test(k), k); }
  for (const g of GOALS) for (const t of g.tags) assert.ok(t in TAGS);
  assert.equal(weights({ industry: 'shipping', aiuse: 'no' }, ['ai']).ai, -18); assert.match(tuned({ industry: 'shipping' }, []), /leans towards shipping/);
});

test('answers, topics, follows and history change the feed', async () => {
  const { q } = await import('../lib/db'); const { getFeed } = await import('../lib/feed'); const { change, save, profile } = await import('../lib/visitor');
  await q('delete from items'); const [t1, t2] = (await q<{ id: number }>('select id from topics order by id')).map((t) => t.id);
  const add = (n: string, topic: number, tags: string, creator = n) => q(`insert into items (platform,url,title,creator,creator_url,format,topic_id,score,tags,published_at) values ('web',$1,$2,$3,$4,'article',$5,70,$6,now())`, [`https://z.test/${n}`, n, creator, `https://z.test/@${creator}`, topic, tags]);
  await add('ship', t1, ' shipping '); await add('code', t2, ' engineering '); await add('plain', t1, '');
  const p = { started: true, topics: [] as number[], answers: {} as Record<string, string>, goals: {} as Record<string, number[]> };
  const order = async (x = p, v = 'v1') => (await getFeed({ visitor: v, profile: x })).map((i) => i.title);
  assert.equal(change(p, { question: 'role', answer: 'engineering' }, [t1, t2]), null); assert.equal((await order())[0], 'code');
  assert.equal(change(p, { question: 'role', answer: null }, [t1, t2]), null); change(p, { question: 'industry', answer: 'shipping' }, [t1, t2]); assert.equal((await order())[0], 'ship');
  assert.ok(change(p, { question: 'role', answer: 'typed by hand' }, [t1, t2])); assert.ok(change(p, { topics: [] }, [t1, t2])); assert.ok(change(p, { goal: 'nope' }, [t1]));
  change(p, { topics: [t2] }, [t1, t2, 99]); assert.deepEqual(await order(), ['code'], 'only chosen topics');
  await save('v1', p); assert.deepEqual((await profile('v1')).topics, [t2]);
  p.topics = []; await q(`insert into follows (visitor,platform,handle,label,url) values ('v1','x','plain','p','https://z.test/@plain')`); assert.equal((await order())[0], 'plain', 'people you follow come first');
  await q(`insert into views (visitor,item_id,at) select 'v1', id, now() - interval '1 hour' from items where title='plain'`); assert.equal((await order()).at(-1), 'plain', 'already seen goes last');
  assert.equal((await getFeed({ visitor: 'v1', profile: p, exclude: (await q<{ id: number }>('select id from items')).map((i) => i.id) })).length, 0);
  await q(`update items set status='private' where title='code'`); assert.ok(!(await order()).includes('code'));
});
