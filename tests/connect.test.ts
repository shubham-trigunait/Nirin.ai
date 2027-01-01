import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-yt-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csec', CRON_SECRET: 'a-long-random-secret-1' });
delete process.env.YOUTUBE_API_KEY; delete process.env.ANTHROPIC_API_KEY;
const now = new Date().toISOString(), V = '11111111-1111-4111-8111-111111111111';
const ch = (c: string) => `UC${c.repeat(22)}`;

test('connections are sealed, and searches follow the answers', async () => {
  const { seal, unseal } = await import('../lib/vault'); const { searches } = await import('../lib/persona');
  const s = seal('refresh-1'); assert.ok(!s.includes('refresh')); assert.equal(unseal(s), 'refresh-1'); assert.notEqual(seal('x'), seal('x'));
  assert.throws(() => unseal(s.slice(0, -2) + (s.endsWith('AA') ? 'BB' : 'AA')));
  const t = [{ id: 1, name: 'AI' }, { id: 2, name: 'Ports' }];
  const a = searches({ industry: 'shipping', goal: 'promotion' }, t, 1);
  assert.equal(a.length, 5); assert.ok(a.some((x) => x.text === 'how to get promoted in shipping and logistics')); assert.ok(a.some((x) => x.length === 'short') && a.some((x) => x.length === 'medium'));
  assert.ok(searches({ style: 'short' }, t, 0).every((x) => x.length === 'short')); assert.equal(searches({}, t, 0)[0].topicId, 1); assert.equal(searches({}, [], 0).length, 0);
});

test('a whole YouTube connection, mocked', async () => {
  const { q } = await import('../lib/db'); const c = await import('../lib/connect'); const { getFeed } = await import('../lib/feed'); const { save } = await import('../lib/visitor');
  const seen: { u: string; auth: string }[] = []; let refuse = false, revoked = '';
  const vid = (id: string, title: string, channel: string, d: string, extra = {}) => ({ id, snippet: { title, description: '', channelTitle: `T${channel[2]}`, channelId: channel, publishedAt: now, liveBroadcastContent: 'none', thumbnails: {} }, contentDetails: { duration: d, ...extra }, status: { embeddable: true } });
  const all: Record<string, any> = { aaaaaaaaaaa: vid('aaaaaaaaaaa', 'Container port tour', ch('a'), 'PT40S'), bbbbbbbbbbb: vid('bbbbbbbbbbb', 'My cat plays piano', ch('a'), 'PT9M'), ccccccccccc: vid('ccccccccccc', 'Leadership and career advice', ch('c'), 'PT9M'),
    ddddddddddd: vid('ddddddddddd', 'Startup pricing strategy', ch('d'), 'PT50S'), eeeeeeeeeee: vid('eeeeeeeeeee', 'Nude port leadership', ch('a'), 'PT50S'), fffffffffff: vid('fffffffffff', 'Port leadership 18 plus', ch('a'), 'PT50S', { contentRating: { ytRating: 'ytAgeRestricted' } }) };
  globalThis.fetch = (async (input: any, init: any) => {
    const u = String(input), ok = (b: any, status = 200) => new Response(JSON.stringify(b), { status }); seen.push({ u, auth: init?.headers?.authorization ?? '' });
    if (u.endsWith('/token')) return refuse ? ok({ error: 'invalid_grant' }, 400) : ok({ access_token: 'at', refresh_token: init.body.get('code') ? 'refresh-secret' : undefined, scope: `openid ${c.SCOPE}` });
    if (u.endsWith('/revoke')) { revoked = init.body.get('token'); return ok({}); }
    if (u.includes('/channels?')) return ok({ items: [{ snippet: { title: 'Shubham' } }] });
    if (u.includes('/subscriptions?')) return ok({ items: [{ snippet: { title: 'Ta', resourceId: { channelId: ch('a') } } }, { snippet: { title: 'Gone', resourceId: { channelId: ch('z') } } }] });
    if (u.includes('myRating=like')) return ok({ items: [all.ccccccccccc, all.ccccccccccc] });
    if (u.includes('/playlistItems?')) { const id = new URL(u).searchParams.get('playlistId')!; if (id.startsWith('UUz')) return ok({ error: { message: 'x' } }, 404);
      return ok({ items: Object.values(all).filter((v) => `UU${v.snippet.channelId.slice(2)}` === id).map((v) => ({ contentDetails: { videoId: v.id } })) }); }
    if (u.includes('/search?')) return ok({ items: [{ id: { videoId: 'ddddddddddd' } }] });
    if (u.includes('/videos?')) return ok({ items: new URL(u).searchParams.get('id')!.split(',').map((i) => all[i]) });
    throw new Error(`unexpected ${u}`);
  }) as any;
  const p = { started: true, topics: [] as number[], answers: { industry: 'shipping', goal: 'promotion' }, goals: {} }; await save(V, p);
  await c.link(V, 'code', 'https://x.test/cb'); await c.sync(V);
  const row = (await c.connection(V))!;
  assert.equal(row.state, 'working'); assert.equal(row.name, 'Shubham'); assert.equal(row.found, 3);
  assert.ok(!JSON.stringify(await q('select * from connections')).includes('refresh-secret'), 'the token is never stored readable');
  assert.ok(seen.filter((s) => s.u.includes('/youtube/v3/')).every((s) => s.auth === 'Bearer at'), 'no API key is used');
  const titles = (await getFeed({ visitor: V, profile: p })).map((i) => i.title).sort();
  assert.deepEqual(titles, ['Container port tour', 'Leadership and career advice', 'Startup pricing strategy'], 'off-topic, adult and age-restricted videos stay out');
  const searched = seen.filter((s) => s.u.includes('/search?')).length; assert.ok(searched > 0 && searched <= 5);
  await c.sync(V); assert.equal(seen.filter((s) => s.u.includes('/search?')).length, searched, 'searches run once a day');
  await q(`update follows set via='hidden' where handle=$1`, [ch('a')]); await c.sync(V); assert.equal((await q(`select via from follows where handle=$1`, [ch('a')]))[0].via, 'hidden', 'a removed channel stays removed');
  refuse = true; await c.sync(V); assert.equal((await c.connection(V))!.state, 'lapsed'); assert.equal(await c.syncAll(), 0);
  await c.unlink(V); assert.equal(revoked, 'refresh-secret'); assert.equal(await c.connection(V), undefined);
  assert.equal((await q('select 1 from follows where visitor=$1', [V])).length + (await q('select 1 from picks where visitor=$1', [V])).length, 0);
});
