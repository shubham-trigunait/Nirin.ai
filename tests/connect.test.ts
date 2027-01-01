import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
const idToken = (sub: string) => `h.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.s`;

if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-yt-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csec', CRON_SECRET: 'a-long-random-secret-1' });
delete process.env.YOUTUBE_API_KEY; delete process.env.ANTHROPIC_API_KEY;
const now = new Date().toISOString(), V = '11111111-1111-4111-8111-111111111111';
const ch = (c: string) => `UC${c.repeat(22)}`;

test('connections are sealed, and searches follow the answers', async () => {
  const { seal, unseal } = await import('../lib/vault'); const { searches } = await import('../lib/persona');
  const s = seal('refresh-1', 'a'); assert.ok(!s.includes('refresh')); assert.equal(unseal(s, 'a'), 'refresh-1'); assert.notEqual(seal('x', 'a'), seal('x', 'a')); assert.throws(() => unseal(s, 'b'), 'a token moved to another row does not open');
  assert.throws(() => unseal(s.slice(0, -2) + (s.endsWith('AA') ? 'BB' : 'AA'), 'a'));
  const t = [{ id: 1, name: 'AI' }, { id: 2, name: 'Ports' }];
  const a = searches({ industry: 'shipping', goal: 'promotion' }, t, 1);
  assert.equal(a.length, 5); assert.ok(a.some((x) => x.text === 'how to get promoted in shipping and logistics')); assert.ok(a.some((x) => x.length === 'short') && a.some((x) => x.length === 'medium'));
  assert.ok(searches({ style: 'short' }, t, 0).every((x) => x.length === 'short')); assert.equal(searches({}, t, 0)[0].topicId, 1); assert.equal(searches({}, [], 0).length, 0);
});

test('a whole YouTube connection, mocked', async () => {
  const { q } = await import('../lib/db'); const c = await import('../lib/connect'); const { getFeed } = await import('../lib/feed'); const { save } = await import('../lib/visitor');
  const seen: { u: string; auth: string }[] = []; let refuse = false, revoked = '', who = 'one'; const names: Record<string, string> = { one: 'Shubham', two: 'Work' };
  const vid = (id: string, title: string, channel: string, d: string, extra = {}) => ({ id, snippet: { title, description: '', channelTitle: `T${channel[2]}`, channelId: channel, publishedAt: now, liveBroadcastContent: 'none', thumbnails: {} }, contentDetails: { duration: d, ...extra }, status: { embeddable: true } });
  const all: Record<string, any> = { aaaaaaaaaaa: vid('aaaaaaaaaaa', 'Container port tour', ch('a'), 'PT40S'), bbbbbbbbbbb: vid('bbbbbbbbbbb', 'My cat plays piano', ch('a'), 'PT9M'), ccccccccccc: vid('ccccccccccc', 'Leadership and career advice', ch('c'), 'PT9M'),
    ddddddddddd: vid('ddddddddddd', 'Startup pricing strategy', ch('d'), 'PT50S'), eeeeeeeeeee: vid('eeeeeeeeeee', 'Nude port leadership', ch('a'), 'PT50S'), fffffffffff: vid('fffffffffff', 'Port leadership 18 plus', ch('a'), 'PT50S', { contentRating: { ytRating: 'ytAgeRestricted' } }) };
  globalThis.fetch = (async (input: any, init: any) => {
    const u = String(input), ok = (b: any, status = 200) => new Response(JSON.stringify(b), { status }); seen.push({ u, auth: init?.headers?.authorization ?? '' });
    if (u.endsWith('/token')) return refuse ? ok({ error: 'invalid_grant' }, 400) : ok({ access_token: 'at', refresh_token: init.body.get('code') ? 'refresh-secret' : undefined, scope: `openid ${c.SCOPES.youtube}`, id_token: idToken('g1') });
    if (u.endsWith('/revoke')) { revoked = init.body.get('token'); return ok({}); }
    if (u.includes('/channels?')) return ok({ items: [{ id: who, snippet: { title: names[who] } }] });
    if (u.includes('/subscriptions?')) return ok({ items: [{ snippet: { title: 'Ta', resourceId: { channelId: ch('a') } } }, { snippet: { title: 'Gone', resourceId: { channelId: ch('z') } } }] });
    if (u.includes('myRating=like')) return ok({ items: [all.ccccccccccc, all.ccccccccccc] });
    if (u.includes('/playlistItems?')) { const id = new URL(u).searchParams.get('playlistId')!; if (id.startsWith('UUz')) return ok({ error: { message: 'x' } }, 404);
      return ok({ items: Object.values(all).filter((v) => `UU${v.snippet.channelId.slice(2)}` === id).map((v) => ({ contentDetails: { videoId: v.id } })) }); }
    if (u.includes('/search?')) return ok({ items: [{ id: { videoId: 'ddddddddddd' } }] });
    if (u.includes('/videos?')) return ok({ items: new URL(u).searchParams.get('id')!.split(',').map((i) => all[i]) });
    throw new Error(`unexpected ${u}`);
  }) as any;
  const p = { started: true, topics: [] as number[], answers: { industry: 'shipping', goal: 'promotion' }, goals: {} }; await save(V, p);
  const A = await c.link(V, 'youtube', 'code', 'https://x.test/cb', 'v'); await c.sync(A);
  const row = (await c.connections(V))[0];
  assert.equal(row.state, 'working'); assert.equal(row.name, 'Shubham'); assert.equal(row.found, 3);
  assert.ok(!JSON.stringify(await q('select * from connections')).includes('refresh-secret'), 'the token is never stored readable');
  assert.ok(seen.filter((s) => s.u.includes('/youtube/v3/')).every((s) => s.auth === 'Bearer at'), 'no API key is used');
  const titles = (await getFeed({ visitor: V, profile: p })).map((i) => i.title).sort();
  assert.deepEqual(titles, ['Container port tour', 'Leadership and career advice', 'Startup pricing strategy'], 'off-topic, adult and age-restricted videos stay out');
  const searched = seen.filter((s) => s.u.includes('/search?')).length; assert.ok(searched > 0 && searched <= 5);
  await c.sync(A); assert.equal(seen.filter((s) => s.u.includes('/search?')).length, searched, 'searches run once a day');
  await q(`update follows set via='hidden' where handle=$1`, [ch('a')]); await c.sync(A); assert.equal((await q(`select via from follows where handle=$1`, [ch('a')]))[0].via, 'hidden', 'a removed channel stays removed');
  assert.equal(await c.link(V, 'youtube', 'code', 'https://x.test/cb', 'v'), A, 'the same account again renews it');
  await q(`update connections set account='' where id=$1`, [A]); assert.equal(await c.link(V, 'youtube', 'code', 'https://x.test/cb', 'v'), A, 'also when it was connected before the upgrade');
  await q(`update connections set account='' where id=$1`, [A]); await c.sync(A); assert.equal((await c.connections(V))[0].account, 'one', 'an update fills it in');
  who = 'two'; const B = await c.link(V, 'youtube', 'code', 'https://x.test/cb', 'v'); assert.notEqual(B, A); await c.sync(B);
  assert.deepEqual((await c.connections(V)).map((x) => x.name), ['Shubham', 'Work']); assert.equal(seen.filter((s) => s.u.includes('/search?')).length, searched, 'a second account does not search again');
  for (const n of ['3', '4', '5']) { who = n; names[n] = n; await c.link(V, 'youtube', 'code', 'https://x.test/cb', 'v'); } who = '6'; await assert.rejects(c.link(V, 'youtube', 'code', 'https://x.test/cb', 'v'), /most/);
  await c.unlink('someone-else', A); assert.equal((await c.connections(V)).length, 5, 'only the owner can disconnect');
  await c.unlink(V, A); assert.equal(revoked, '', 'the permission stays while the same Google account is in use'); await c.sync(B); assert.ok((await q('select 1 from follows where visitor=$1 and source=$2', [V, B])).length);
  refuse = true; await c.sync(B); assert.equal((await c.connections(V)).find((x) => x.id === B)!.state, 'lapsed');
  await c.unlinkAll(V); assert.equal(revoked, 'refresh-secret'); assert.equal((await c.connections(V)).length, 0);
  assert.equal((await q('select 1 from follows where visitor=$1', [V])).length + (await q('select 1 from picks where visitor=$1', [V])).length, 0);
});

test('newsletters from Gmail: private, learning only, and personal mail is never opened', async () => {
  const { q } = await import('../lib/db'); const c = await import('../lib/connect'); const g = await import('../lib/sources/gmail'); const { getFeed } = await import('../lib/feed'); const { votes } = await import('../lib/admit');
  assert.deepEqual(g.sender('"Asha, PM" <Asha@Sub.com>'), { name: 'Asha, PM', address: 'asha@sub.com' }); assert.equal(g.sender('x@y.in').name, 'x');
  assert.equal(g.publicPage('', '<a href="https://open.substack.com/pub/asha/p/port-leadership?token=SECRET&amp;u=1">'), 'https://asha.substack.com/p/port-leadership'); assert.equal(g.publicPage('<https://asha.substack.com/p/x>', ''), 'https://asha.substack.com/p/x'); assert.equal(g.publicPage('', '<a href="https://evil.test/asha.substack.com/p/x">'), null);
  const para = 'Good leadership in a container port starts with clear goals and regular feedback for every team. ', html = `<style>p{}</style><div style="display:none">hidden preview text that should never be shown to anyone</div><p>${para.repeat(6)}</p><p>${para.repeat(6)}</p><p>Unsubscribe from this list at any time by following this link here</p>`;
  const mail = (subject: string, list: boolean, from = 'Asha <asha@substack.com>', body = html) => ({ internalDate: String(Date.now()), headers: [{ name: 'From', value: from }, { name: 'Subject', value: subject }, ...(list ? [{ name: 'List-Unsubscribe', value: '<x>' }] : [])], parts: [{ mimeType: 'text/plain', body: { data: 'eA' } }, { mimeType: 'text/html', body: { data: Buffer.from(body).toString('base64url') } }] });
  const box: Record<string, any> = { m1: mail('Port leadership lessons', true, undefined, html + '<a href="https://open.substack.com/pub/asha/p/lessons?token=SECRET">x</a>'), m2: mail('Dinner on Sunday and port leadership', false, 'Mum <mum@gmail.com>'), m3: mail('Your invoice for leadership course', true), m4: mail('Leadership digest', true, 'Ports Weekly <w@ports.test>'), m5: mail('Leadership tip', true, undefined, '<p>Short note</p>'), m6: mail('Nude leadership', true), m7: mail('Gardening in spring', true, undefined, html.replaceAll(para, 'Water your roses early in the morning and keep the soil loose around them always. ')) };
  const opened: string[] = []; let address = 'me@gmail.com';
  globalThis.fetch = (async (input: any, init: any) => {
    const u = new URL(String(input)), ok = (b: any) => new Response(JSON.stringify(b));
    if (u.pathname === '/token') return ok({ access_token: 'at', refresh_token: 'rt', scope: c.SCOPES.email, id_token: idToken(address) });
    if (u.pathname === '/revoke') return ok({});
    if (u.pathname.endsWith('/profile')) return ok({ emailAddress: address });
    if (u.pathname.endsWith('/messages')) return ok({ messages: Object.keys(box).map((id) => ({ id })) });
    const id = u.pathname.split('/').pop()!, m = box[id]; assert.ok(m, String(input)); if (u.searchParams.get('format') === 'metadata') return ok({ payload: { headers: m.headers } });
    opened.push(id); return ok({ internalDate: m.internalDate, payload: { headers: m.headers, parts: m.parts } });
  }) as any;
  const P = '22222222-2222-4222-8222-222222222222', O = '33333333-3333-4333-8333-333333333333', profile = { started: true, topics: [], answers: {}, goals: {} }, feed = async (v: string, filters = {}) => (await getFeed({ visitor: v, profile, filters, limit: 60 })).filter((i) => i.platform === 'email');
  const one = await c.link(P, 'email', 'code', 'cb', 'v'); await c.sync(one);
  assert.equal((await c.connections(P))[0].state, 'working', (await c.connections(P))[0].note);
  const mine = await feed(P); assert.deepEqual(mine.map((i) => i.title).sort(), ['Leadership digest', 'Port leadership lessons']);
  assert.ok(!opened.includes('m2') && !opened.includes('m3'), 'personal mail and bills are not opened');
  const sub = mine.find((i) => i.creator === 'Asha')!; assert.match(sub.url, /^https:\/\/asha\.substack\.com\/p\/lessons#/); assert.match(mine.find((i) => i.creator === 'Ports Weekly')!.url, /^https:\/\/mail\.google\.com\/.*#all\/m4/);
  assert.ok(!/hidden preview|Unsubscribe/.test(sub.excerpt) && sub.excerpt.length <= 280); assert.ok(!JSON.stringify(await q('select * from items')).includes('SECRET'));
  assert.equal((await feed(O)).length, 0, 'nobody else sees them'); assert.equal((await getFeed({ visitor: O, profile, only: sub.id })).length, 0, 'not even by number');
  const { POST } = await import('../app/api/react/route'); const { NextRequest } = await import('next/server');
  const react = (v: string) => POST(new NextRequest('https://n.test/r', { method: 'POST', headers: { cookie: `sift_visitor=${v}` }, body: JSON.stringify({ id: sub.id, vote: 1, saved: true }) }));
  assert.equal((await react(O)).status, 404); assert.equal((await react(P)).status, 200); assert.equal((await feed(P, { saved: '1' })).length, 1); assert.ok(!(await votes()).liked.includes(sub.title), 'private titles never leave as a hint for others');
  const n = opened.length; await c.sync(one); assert.ok(!opened.slice(n).includes('m1'), 'known letters are not read again');
  address = 'work@gmail.com'; const two = await c.link(P, 'email', 'code', 'cb', 'v'); await c.sync(two); assert.equal((await feed(P)).length, 4, 'both inboxes');
  const other = await c.link(O, 'email', 'code', 'cb', 'v'); await c.sync(other); assert.equal((await feed(O)).length, 2, 'the same letter for two people stays two items');
  const { DELETE } = await import('../app/api/follow/route'); await DELETE(new NextRequest('https://n.test/f', { method: 'DELETE', headers: { cookie: `sift_visitor=${P}` }, body: JSON.stringify({ platform: 'email', handle: 'w@ports.test' }) }));
  assert.equal((await feed(P)).length, 2); await c.sync(one); assert.equal((await feed(P)).length, 2, 'a removed newsletter stays away'); assert.equal((await feed(O)).length, 2);
  await c.unlink(P, one); assert.equal((await feed(P)).length, 1); await c.unlink(P, two); assert.equal((await q('select 1 from items where owner=$1', [P])).length, 0); assert.equal((await feed(O)).length, 2);
  await c.unlinkAll(O);
});
