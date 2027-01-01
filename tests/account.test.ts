import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { NextRequest } from 'next/server';

if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-acc-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 's', CRON_SECRET: 'a-long-random-secret-1', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_VERIFY_SID: 'VA1' });
const uuid = (d: string) => `${d.repeat(8)}-${d.repeat(4)}-4${d.repeat(3)}-8${d.repeat(3)}-${d.repeat(12)}`;
const req = (path: string, cookies: Record<string, string> = {}, body?: unknown, ip = '9.9.9.9') => new NextRequest(`https://n.test${path}`, { method: body === undefined ? 'GET' : 'POST', body: body === undefined ? undefined : JSON.stringify(body), headers: { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; '), 'x-real-ip': ip } });
let claims: any = {}, sms = 0, approve = '123456';
globalThis.fetch = (async (input: any, init: any) => {
  const u = String(input), ok = (b: any, status = 200) => new Response(JSON.stringify(b), { status });
  if (u.endsWith('/token')) return ok({ access_token: 'a', id_token: `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s` });
  if (u.endsWith('/Verifications')) { sms++; return ok({ status: 'pending' }); }
  if (u.endsWith('/VerificationCheck')) return init.body.get('Code') === approve ? ok({ status: 'approved' }) : ok({ status: 'pending' });
  if (u === 'https://lnkd.in/abc') return new Response(null, { status: 301, headers: { location: 'https://www.linkedin.com/posts/asha-rao-1a2b3c4_hello-activity-7123456789012345678-AbCd?x=1' } });
  if (u.startsWith('https://www.youtube.com/oembed')) return ok({ title: 'A talk', author_name: 'Speaker', author_url: 'https://www.youtube.com/@s' });
  throw new Error(`unexpected ${u}`);
}) as any;

async function google(sub: string, cookies: Record<string, string>, change: any = {}) {
  const start = await (await import('../app/api/auth/google/route')).GET(req('/api/auth/google', cookies));
  const to = new URL(start.headers.get('location')!), state = to.searchParams.get('state')!;
  assert.equal(to.searchParams.get('scope'), 'openid email profile');
  claims = { aud: 'cid', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 60, nonce: to.searchParams.get('nonce'), sub, email: `${sub}@x.test`, given_name: sub, ...change };
  const res = await (await import('../app/api/connect/youtube/callback/route')).GET(req(`/api/connect/youtube/callback?code=c&state=${state}`, { ...cookies, yt_state: change.badState ?? state }));
  return { to: new URL(res.headers.get('location')!).pathname + new URL(res.headers.get('location')!).search, session: res.cookies.get('nirin_session')?.value ?? '' };
}

test('sign up keeps what the browser had, and each person sees only their own', async () => {
  const { q } = await import('../lib/db'); const { save, profile, who } = await import('../lib/visitor');
  const jar = (c: Record<string, string>) => ({ get: (k: string) => (c[k] ? { value: c[k] } : undefined) });
  const A = uuid('a'), B = uuid('b'), empty = { started: true, topics: [], answers: {}, goals: {} };
  await save(A, { ...empty, answers: { role: 'product' } });
  const one = await google('shubham', { sift_visitor: A }); assert.equal(one.to, '/'); assert.ok(one.session);
  assert.equal((await who(jar({ nirin_session: one.session }))).id, A, 'existing data becomes the account');
  assert.equal((await who(jar({ sift_visitor: A }))).id, '', 'the old anonymous cookie no longer opens the account');
  assert.ok(!JSON.stringify(await q('select * from sessions')).includes(one.session), 'sessions are stored hashed');

  await save(B, { ...empty, answers: { role: 'design' } }); // second device, used before signing in
  const [item] = await q(`insert into items (platform,url,title,creator,format,published_at) values ('web','https://a.test/9','t','c','article',now()) returning id`);
  await q('insert into reactions (item_id, visitor, saved) values ($1,$2,true)', [item.id, B]);
  const two = await google('shubham', { sift_visitor: B });
  assert.equal((await who(jar({ nirin_session: two.session }))).id, A); assert.equal((await profile(A)).answers.role, 'product', 'the account wins'); assert.equal((await profile(B)).started, false);
  assert.equal((await q('select 1 from reactions where visitor=$1 and saved', [A])).length, 1, 'saves from the second device are added');

  const other = await google('someone', {}); const o = (await who(jar({ nirin_session: other.session }))).id; assert.ok(o && o !== A);
  assert.equal((await google('shubham', { nirin_session: other.session })).to, '/signin?note=taken', 'cannot take a Google account that belongs to someone else');

  await (await import('../app/api/auth/signout/route')).POST(req('/api/auth/signout', { nirin_session: one.session }, {}));
  assert.equal((await who(jar({ nirin_session: one.session }))).id, ''); assert.ok((await who(jar({ nirin_session: two.session }))).id);
  await (await import('../app/api/me/route')).DELETE(req('/api/me', { nirin_session: two.session }));
  for (const t of ['users where id', 'profiles where visitor', 'identities where user_id', 'sessions where user_id', 'reactions where visitor']) assert.equal((await q(`select 1 from ${t}=$1`, [A])).length, 0, t);
  assert.ok((await who(jar({ nirin_session: other.session }))).id, 'other people are untouched');
});

test('forged Google replies are refused', async () => {
  for (const bad of [{ aud: 'other' }, { iss: 'https://evil.test' }, { exp: 1 }, { nonce: 'x' }, { sub: '' }, { badState: 'login.other' }]) { const r = await google('eve', {}, bad); assert.equal(r.session, '', JSON.stringify(bad)); assert.match(r.to, /^\/signin\?note=/); }
});

test('mobile sign-in, its limits, and number formats', async () => {
  const { phoneNumber } = await import('../lib/account'); const { POST } = await import('../app/api/auth/phone/route');
  assert.equal(phoneNumber('98765 43210'), '+919876543210'); assert.equal(phoneNumber('09876543210'), '+919876543210'); assert.equal(phoneNumber('+91-98765-43210'), '+919876543210');
  for (const no of ['12345', '1234567890', '+14155550100', 'abc']) assert.equal(phoneNumber(no), null, no);
  const phone = '9876543210';
  for (let i = 0; i < 3; i++) assert.equal((await POST(req('/p', {}, { phone }))).status, 200);
  assert.equal((await POST(req('/p', {}, { phone }))).status, 429); assert.equal(sms, 3, 'no fourth text is paid for');
  assert.equal((await POST(req('/p', {}, { phone, code: '000000' }))).status, 400);
  const good = await POST(req('/p', {}, { phone, code: '123456' })); assert.equal(good.status, 200); assert.ok(good.cookies.get('nirin_session')?.value);
  for (let i = 0; i < 6; i++) await POST(req('/p', {}, { phone, code: '111111' })); assert.equal((await POST(req('/p', {}, { phone, code: '123456' }))).status, 429, 'codes cannot be guessed');
  for (let i = 0; i < 12; i++) await POST(req('/p', {}, { phone: `98765432${10 + i}` }, '7.7.7.7')); assert.equal(sms, 11, 'one connection can ask for eight at most');
});

test('saving links shared from a phone', async () => {
  const { q } = await import('../lib/db'); const { findLink, keep, shareKey } = await import('../lib/keep'); const route = await import('../app/api/share/[key]/route');
  const V = uuid('c'), W = uuid('d');
  assert.equal(findLink('Look at this https://x.com/a/status/12?s=20.'), 'https://x.com/a/status/12?s=20'); assert.equal(findLink('no link'), null);
  const reel = await keep(V, '', 'Nice reel https://www.instagram.com/reel/C_a-1/?igsh=abc'); assert.equal(reel.title, 'Instagram reel');
  await keep(V, 'https://lnkd.in/abc'); const [li] = await q(`select creator, status, embed_id from items where platform='linkedin'`); assert.deepEqual([li.creator, li.status, li.embed_id], ['Asha Rao', 'private', 'urn:li:activity:7123456789012345678']);
  await assert.rejects(keep(V, 'http://127.0.0.1/admin'), /not public/); await assert.rejects(keep(V, 'hello'), /no link/);
  const { getFeed } = await import('../lib/feed'); const profile = { started: true, topics: [], answers: {}, goals: {} };
  assert.equal((await getFeed({ visitor: V, profile, filters: { saved: '1' } })).length, 2); assert.equal((await getFeed({ visitor: W, profile })).filter((i) => i.platform !== 'web').length, 0, 'nobody else sees them');
  const key = await shareKey(V), call = (k: string, body: string) => route.POST(new NextRequest(`https://n.test/api/share/${k}`, { method: 'POST', body }), { params: Promise.resolve({ key: k }) }).then((r) => r.text());
  assert.equal(await shareKey(V), key); assert.equal(await call(key, JSON.stringify({ url: 'https://youtu.be/abcdefghijk' })), 'Saved: A talk'); assert.equal(await call(key, 'https://youtu.be/abcdefghijk'), 'Saved: A talk');
  assert.match(await call('x'.repeat(24), '{}'), /out of date/); const next = await shareKey(V, true); assert.notEqual(next, key); assert.match(await call(key, '{}'), /out of date/);
});
