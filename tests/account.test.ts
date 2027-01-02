import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { NextRequest } from 'next/server';

if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-acc-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 's', CRON_SECRET: 'a-long-random-secret-1', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_VERIFY_SID: 'VA1', RESEND_API_KEY: 'r', EMAIL_FROM: 'Nirin <hello@n.test>' });
const uuid = (d: string) => `${d.repeat(8)}-${d.repeat(4)}-4${d.repeat(3)}-8${d.repeat(3)}-${d.repeat(12)}`;
const req = (path: string, cookies: Record<string, string> = {}, body?: unknown, ip = '9.9.9.9') => new NextRequest(`https://n.test${path}`, { method: body === undefined ? 'GET' : 'POST', body: body === undefined ? undefined : JSON.stringify(body), headers: { cookie: Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; '), 'x-real-ip': ip } });
let claims: any = {}, scope = '', mail: any[] = [], person: any = {}, sms = 0, approve = '123456';
const http = (async () => (await import('../lib/net')).net)();
globalThis.fetch = (async (input: any, init: any) => {
  const u = String(input), ok = (b: any, status = 200) => new Response(JSON.stringify(b), { status });
  if (u.endsWith('/token')) return ok({ access_token: 'a', scope, id_token: `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s` });
  if (u === 'https://api.resend.com/emails') { mail.push(JSON.parse(init.body)); return ok({ id: '1' }); }
  if (u.startsWith('https://people.googleapis.com/')) return ok(person);
  if (u.endsWith('/Verifications')) { sms++; return ok({ status: 'pending' }); }
  if (u.endsWith('/VerificationCheck')) return init.body.get('Code') === approve ? ok({ status: 'approved' }) : ok({ status: 'pending' });
  if (u.startsWith('https://www.youtube.com/oembed')) return ok({ title: 'A talk', author_name: 'Speaker', author_url: 'https://www.youtube.com/@s' });
  throw new Error(`unexpected ${u}`);
}) as any;

async function google(sub: string, cookies: Record<string, string>, change: any = {}) {
  const start = await (await import('../app/api/auth/google/route')).GET(req('/api/auth/google', cookies));
  const to = new URL(start.headers.get('location')!), state = to.searchParams.get('state')!, trip = start.cookies.get('yt_state')!.value;
  scope = to.searchParams.get('scope')!; if (!process.env.GOOGLE_PROFILE) assert.equal(scope, 'openid email profile');
  claims = { aud: 'cid', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 60, nonce: to.searchParams.get('nonce'), sub, email: `${sub}@x.test`, given_name: sub, ...change };
  const res = await (await import('../app/api/connect/youtube/callback/route')).GET(req(`/api/connect/youtube/callback?code=c&state=${state}`, { ...cookies, yt_state: change.badState ?? trip }));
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
  for (const bad of [{ aud: 'other' }, { iss: 'https://evil.test' }, { exp: 1 }, { nonce: 'x' }, { sub: '' }, { badState: 'login.other.v.x' }]) { const r = await google('eve', {}, bad); assert.equal(r.session, '', JSON.stringify(bad)); assert.match(r.to, /^\/signin\?note=/); }
});

test('mobile sign-in, its limits, and number formats', async () => {
  const { phoneNumber } = await import('../lib/account'); const { POST } = await import('../app/api/auth/phone/route');
  assert.equal(phoneNumber('98765 43210'), '+919876543210'); assert.equal(phoneNumber('09876543210'), '+919876543210'); assert.equal(phoneNumber('+91-98765-43210'), '+919876543210');
  for (const no of ['12345', '1234567890', '+14155550100', 'abc']) assert.equal(phoneNumber(no), null, no);
  const phone = '9876543210';
  for (let i = 0; i < 3; i++) assert.equal((await POST(req('/p', {}, { to: phone }))).status, 200);
  assert.equal((await POST(req('/p', {}, { to: phone }))).status, 429); assert.equal(sms, 3, 'no fourth text is paid for');
  assert.equal((await POST(req('/p', {}, { to: phone, code: '000000' }))).status, 400);
  const good = await POST(req('/p', {}, { to: phone, code: '123456' })); assert.equal(good.status, 200); assert.ok(good.cookies.get('nirin_session')?.value);
  for (let i = 0; i < 6; i++) await POST(req('/p', {}, { to: phone, code: '111111' })); assert.equal((await POST(req('/p', {}, { to: phone, code: '123456' }))).status, 429, 'codes cannot be guessed');
  for (let i = 0; i < 12; i++) await POST(req('/p', {}, { to: `98765432${10 + i}` }, '7.7.7.7')); assert.equal(sms, 11, 'one connection can ask for eight at most');
});

test('saving links shared from a phone', async () => {
  const real = (await http).ask; (await http).ask = async (u, m) => (u.href === 'https://lnkd.in/abc' ? { status: 301, text: '', location: 'https://www.linkedin.com/posts/asha-rao-1a2b3c4_hello-activity-7123456789012345678-AbCd?x=1' } : real(u, m));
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

const jarOf = (c: Record<string, string>) => ({ get: (k: string) => (c[k] ? { value: c[k] } : undefined) });
test('email codes: one use, five tries, limits, and the same address is the same person', async () => {
  const { q } = await import('../lib/db'); const { who } = await import('../lib/visitor'); const { POST } = await import('../app/api/auth/email/route');
  const ask = (b: any, ip = '5.5.5.5', c = {}) => POST(req('/e', c, b, ip)), code = () => /\d{6}/.exec(mail.at(-1).subject)![0];
  for (const no of ['x', 'a@b', 'a b@c.in', 'a@c.in, d@e.in', '"<x>"@c.in']) assert.equal((await ask({ to: no })).status, 400, no);
  assert.equal(mail.length, 0);
  const g = await google('asha', {}, { email: 'asha@gmail.com', email_verified: true }), id = (await who(jarOf({ nirin_session: g.session }))).id;
  assert.equal((await ask({ to: ' Asha@Gmail.com ' })).status, 200); assert.deepEqual(mail.at(-1).to, ['asha@gmail.com']);
  const c = code(); assert.ok(!JSON.stringify(await q('select * from email_codes')).includes(c), 'codes are stored locked');
  const good = await ask({ to: 'asha@gmail.com', code: c }); assert.equal((await who(jarOf({ nirin_session: good.cookies.get('nirin_session')!.value }))).id, id, 'joins the Google account');
  assert.equal((await ask({ to: 'asha@gmail.com', code: c })).status, 400, 'a code works once');
  const wrong = await google('fake', {}, { email: 'boss@work.test', email_verified: true }); await ask({ to: 'boss@work.test' });
  const boss = await ask({ to: 'boss@work.test', code: code() }); assert.notEqual((await who(jarOf({ nirin_session: boss.cookies.get('nirin_session')!.value }))).id, (await who(jarOf({ nirin_session: wrong.session }))).id, 'other domains are not joined on a claim alone');
  await ask({ to: 'guess@c.in' }); const real = code(), bad = real === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await ask({ to: 'guess@c.in', code: bad })).status, 400); assert.equal((await ask({ to: 'guess@c.in', code: real })).status, 400, 'locked after five wrong tries');
  await ask({ to: 'guess@c.in' }); await ask({ to: 'guess@c.in' }); assert.equal((await ask({ to: 'guess@c.in' })).status, 429);
});

test('sign-up details, age, and details from Google', async () => {
  const { q } = await import('../lib/db'); const { who } = await import('../lib/visitor'); const { check, age } = await import('../lib/details'); const { POST } = await import('../app/api/me/details/route');
  const s = { nirin_session: (await google('ravi', {})).session }, row = async () => (await q(`select name, gender, to_char(born,'YYYY-MM-DD') as born, joined_at from users where id=$1`, [(await who(jarOf(s))).id]))[0];
  assert.equal((await who(jarOf(s))).user!.joined, false);
  assert.equal(age('2000-06-15', new Date('2018-06-14')), 17); assert.equal(age('2000-06-15', new Date('2018-06-15')), 18);
  const ok = { username: ' @Ravi_K ', name: '  Ravi <b>  Kumar ', gender: 'unsaid', born: '1990-02-28' };
  for (const b of [null, { ...ok, name: ' ' }, { ...ok, gender: 'x' }, { ...ok, gender: 'toString' }, { ...ok, born: '1990-02-30' }, { ...ok, born: '2990-01-01' }, { ...ok, born: '' }, ...['', 'ab', '1abc', 'a b', 'admin', 'nirin_team', 'x'.repeat(21), 'sexy_1', 'rávi'].map((username) => ({ ...ok, username }))]) assert.ok('error' in check(b), JSON.stringify(b));
  const child = `${new Date().getUTCFullYear() - 10}-01-01`; assert.equal((await POST(req('/d', s, { ...ok, born: child }))).status, 400); assert.equal((await row()).born, null, 'nothing is kept about a child');
  assert.equal((await POST(req('/d', {}, ok))).status, 401);
  assert.equal((await POST(req('/d', s, ok))).status, 200); const r = await row(); assert.deepEqual([r.name, r.gender, r.born], ['Ravi b Kumar', 'unsaid', '1990-02-28']); assert.equal((await who(jarOf(s))).user!.joined, true);
  assert.equal((await who(jarOf(s))).user!.username, 'ravi_k'); const s2 = { nirin_session: (await google('ravi2', {})).session };
  const taken = await POST(req('/d', s2, { ...ok, username: 'RAVI_K' })); assert.equal(taken.status, 400); assert.match((await taken.json()).error, /taken/); assert.equal((await who(jarOf(s2))).user!.joined, false);
  const ask = async (c: any, u: string) => (await (await import('../app/api/me/username/route')).GET(req(`/api/me/username?u=${u}`, c))).json();
  assert.match((await ask(s2, 'Ravi_K')).problem, /taken/); assert.equal((await ask(s, 'ravi_k')).problem, null, 'your own is fine'); assert.equal((await ask(s2, 'ravi_two')).problem, null);
  process.env.GOOGLE_PROFILE = 'on';
  person = { birthdays: [{ date: { month: 3, day: 4 } }, { date: { year: 1988, month: 3, day: 4 } }], genders: [{ value: 'female' }] };
  const m = (await who(jarOf({ nirin_session: (await google('meera', {})).session }))); const [u] = await q(`select gender, to_char(born,'YYYY-MM-DD') as born from users where id=$1`, [m.id]);
  assert.deepEqual([u.gender, u.born, m.user!.joined], ['female', '1988-03-04', false], 'filled in, but the person still confirms');
  person = {}; assert.ok((await google('nodata', {})).session, 'works when Google has neither');
  delete process.env.GOOGLE_PROFILE;
});

test('location becomes a city, and only that is stored', async () => {
  const { q } = await import('../lib/db'); const { who } = await import('../lib/visitor'); const { cityAt } = await import('../lib/place'); const { POST, DELETE } = await import('../app/api/me/place/route');
  for (const [lat, lon, city, country] of [[19.07, 72.88, 'Mumbai', 'India'], [28.46, 77.03, 'Gurgaon', 'India'], [28.63, 77.22, 'Delhi', 'India'], [12.93, 77.62, 'Bengaluru', 'India'], [25.2, 55.27, 'Dubai', 'United Arab Emirates'], [51.5, -0.12, 'London', 'United Kingdom']] as const) assert.deepEqual(cityAt(lat, lon), { city, country });
  for (const [a, b] of [[0, -30], [91, 0], ['19', 72], [NaN, 1], [undefined, undefined]]) assert.equal(cityAt(a, b), null);
  const s = { nirin_session: (await google('leela', {})).session }, id = (await who(jarOf(s))).id;
  assert.equal((await POST(req('/l', {}, { lat: 19.07, lon: 72.88 }))).status, 401);
  assert.deepEqual(await (await POST(req('/l', s, { lat: 19.07, lon: 72.88 }))).json(), { city: 'Mumbai', country: 'India' });
  const { getFeed } = await import('../lib/feed'); const [t] = await q('select id from topics limit 1'), profile = { started: true, topics: [], answers: {}, goals: {} };
  for (const [n, title] of [['1', 'What is next for Mumbai'], ['2', 'Indiana goals']]) await q(`insert into items (platform,url,title,creator,format,score,topic_id,published_at) values ('web',$1,$2,$1,'article',50,$3,now())`, [`https://city.test/${n}`, title, t.id]);
  const first = async (v: string) => (await getFeed({ visitor: v, profile })).filter((i) => i.url.includes('city.test'))[0].title;
  assert.equal(await first(id), 'What is next for Mumbai', 'their city moves up'); assert.equal(await first(uuid('e')), 'Indiana goals', 'nobody else is affected');
  await DELETE(req('/l', s, {})); assert.equal((await q('select city from users where id=$1', [id]))[0].city, '');
});
