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
  const v = readVerdicts('Here: [{"i":0,"topic":2,"score":130,"reason":"x"},{"i":9,"topic":1,"score":5},{"i":1,"topic":77,"score":90}]', [cand({}), cand({})], topics);
  assert.deepEqual(v.get(0), { topicId: 2, score: 100, reason: 'x' }); assert.equal(v.size, 2); assert.equal(v.get(1)!.score, 0);
});

test('a full collection with every source, mocked', async () => {
  Object.assign(process.env, { YOUTUBE_API_KEY: 'k', INSTAGRAM_TOKEN: 'k', INSTAGRAM_USER_ID: '1', X_BEARER_TOKEN: 'k', ANTHROPIC_API_KEY: 'k' });
  const { q } = await import('../lib/db'); const { collect } = await import('../lib/run'); const { getFeed } = await import('../lib/feed');
  await q('delete from sources');
  const ids = (await q<{ id: number }>('select id from topics order by id')).map((t) => t.id);
  for (const [k, v] of [['yt_shorts', 'pm'], ['yt_channel', '@a'], ['ig_creator', 'maker'], ['x_account', '@dev'], ['feed', 'https://1.1.1.1/feed'], ['hn_search', 'ai'], ['feed', 'http://127.0.0.1/']]) await q('insert into sources (kind,value,topic_id) values ($1,$2,$3)', [k, v, ids[0]]);
  const seen: string[] = []; let claudeCalls = 0;
  const vid = (id: string, d: string) => ({ id, snippet: { title: `V ${id}`, description: 'd', channelTitle: 'Chan', channelId: 'UC1', publishedAt: now, liveBroadcastContent: 'none', thumbnails: {} }, contentDetails: { duration: d }, status: { embeddable: true } });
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
      return ok({ content: [{ type: 'text', text: JSON.stringify(list.map((c: any) => ({ i: c.i, topic: ids[1], score: c.title === 'Low quality' ? 10 : 80, reason: 'r' }))) }] });
    }
    throw new Error(`unexpected ${u}`);
  }) as any;
  assert.equal(await collect(), 'Added 5 of 6 new items. 1 sources failed.');
  const feed = await getFeed({}, '');
  assert.deepEqual(feed.map((f) => f.platform).sort(), ['instagram', 'web', 'x', 'youtube', 'youtube']);
  assert.ok(feed.every((f) => f.creator && f.url.startsWith('https://')));
  assert.equal(feed.find((f) => f.platform === 'web')!.creator, 'art.test', 'credits the publisher, not the person who posted the link');
  assert.ok(!seen.some((u) => u.includes('127.0.0.1')), 'private addresses are never fetched');
  assert.equal((await getFeed({ format: 'short' }, '')).length, 2);
  assert.equal((await getFeed({ topic: String(ids[0]) }, '')).length, 0);
  assert.equal(await collect(), 'Added 0 of 0 new items. 1 sources failed.'); assert.equal(claudeCalls, 1, 'known items are not judged twice');

  await q('insert into reactions (item_id, visitor, saved) values ($1,$2,true)', [feed[0].id, 'me']);
  assert.equal((await getFeed({ saved: '1' }, 'me')).length, 1); assert.equal((await getFeed({ saved: '1' }, 'you')).length, 0);
  await q(`update items set refreshed_at = now() - interval '25 days', embed_id = 'ccccccccccc' where embed_id = 'bbbbbbbbbbb'`);
  await collect();
  assert.equal((await getFeed({ format: 'video' }, '')).length, 0, 'deleted YouTube videos are removed');
});
