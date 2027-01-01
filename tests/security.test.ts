import assert from 'node:assert/strict';
import { createCipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { NextRequest } from 'next/server';

if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-sec-'));
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 's', CRON_SECRET: 'a-long-random-secret-1' });
const quick = <T,>(name: string, f: () => T): T => { const t = Date.now(), r = f(); assert.ok(Date.now() - t < 700, `${name} took ${Date.now() - t} ms`); return r; };

test('text written to jam the server is handled in one pass', async () => {
  const { articleText, robotsAllow } = await import('../lib/summary'); const { plain, drop, first, inside } = await import('../lib/text'); const { letterText } = await import('../lib/sources/gmail'); const { parseFeed } = await import('../lib/sources/web');
  quick('plain', () => plain('<'.repeat(1_000_000))); quick('plain script', () => plain('<script '.repeat(100_000)));
  for (const t of ['<script ', '<article>', '<p>', '<!--', '<nav><p>', '</p><p ']) quick(`article ${t}`, () => articleText(t.repeat(300_000)));
  quick('letter', () => letterText('<a display:'.repeat(90_000))); quick('letter hidden', () => letterText('<div style="display:none">'.repeat(30_000)));
  quick('robots', () => robotsAllow(`User-agent: *\nDisallow: /${'*a'.repeat(200)}b`, `/${'a'.repeat(2000)}`));
  assert.throws(() => quick('feed', () => parseFeed('<!-- -->'.repeat(100_000), 'https://a.test')));
  assert.equal(drop('a<SCRIPT x>bad</script >b', 'script'), 'a b'); assert.equal(first('<title a="1">Hi</title>', 'title'), 'Hi'); assert.deepEqual(inside('<p>1</p><pre>x</pre><P c>2</P>', 'p'), ['1', '2']);
  assert.equal(plain('a <b>bold</b> &lt;i&gt;x&lt;/i&gt;'), 'a bold x');
  const r = (d: string, p: string) => !robotsAllow(`User-agent: *\nDisallow: ${d}`, p);
  for (const [d, p, hit] of [['/*.pdf$', '/a/b.pdf', true], ['/*.pdf$', '/a/b.pdf?x', false], ['/a*c', '/abxc1', true], ['/a$', '/a', true], ['/a$', '/ab', false], ['/*', '/', true], ['/x*y*z', '/xzy', false], ['/a*$', '/abc', true], ['/a*a$', '/a', false]] as const) assert.equal(r(d, p), hit, `${d} ${p}`);
});

test('the server cannot be sent to private addresses, or given endless pages', async () => {
  const { isPrivateIp, net } = await import('../lib/net'); const { getPage } = await import('../lib/http');
  for (const ip of ['127.0.0.1', '10.1.1.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.100.0.1', '198.18.0.1', '192.0.0.1', '0.0.0.0', '255.255.255.255', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', 'junk']) assert.ok(isPrivateIp(ip), ip);
  for (const ip of ['1.1.1.1', '8.8.8.8', '2606:4700:4700::1111', '2a00:1450:4009::200e']) assert.ok(!isPrivateIp(ip), ip);
  let hits = 0; const server = createServer((q, s) => { hits++; s.end('secret'); }).listen(0, '127.0.0.1'); await new Promise((r) => server.once('listening', r)); const port = (server.address() as AddressInfo).port;
  // localhost is a name, so this is refused while connecting, which is what stops a name that changes its answer.
  for (const u of ['http://localhost/', 'https://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://2130706433/', 'http://0x7f.1/', `http://localhost:${port}/`, 'http://user:pw@1.1.1.1/', 'http://1.1.1.1:22/']) await assert.rejects(getPage(u), /not public/, u);
  await assert.rejects(getPage('file:///etc/passwd'), /Only web links/); assert.equal(hits, 0); server.close();
  const real = net.ask; net.ask = async (u, m) => (u.hostname === 'start.test' ? { status: 302, location: 'http://169.254.169.254/latest/meta-data', text: '' } : real(u, m));
  await assert.rejects(getPage('https://start.test/'), /not public/, 'nor by redirect'); net.ask = real;
  assert.ok(gzipSync(Buffer.alloc(50_000_000)).length < 100_000); // why the size is counted after unpacking
});

test('limits hold when many requests arrive at once', async () => {
  const { allow, from, told } = await import('../lib/limit');
  const got = await Promise.all(Array.from({ length: 40 }, () => allow('burst', 5, 10))); assert.ok(got.filter(Boolean).length <= 5); assert.equal(await allow('other', 5, 10), true);
  const ip = (v: string) => from({ get: () => v }); assert.equal(ip('2a00:1450:4009:81f::200e'), ip('2a00:1450:4009:81f:1:2:3:4')); assert.notEqual(ip('2a00:1450:4009:81f::1'), ip('2a00:1450:4009:820::1')); assert.equal(ip('9.9.9.9'), '9.9.9.9');
  assert.equal(told(new Error('There was no link in that')), 'There was no link in that');
  for (const e of [Object.assign(new Error('relation "users" does not exist'), { code: '42P01' }), new TypeError('x is undefined'), Object.assign(new Error('m'), { name: 'PostgresError' })]) assert.match(told(e), /^That did not work/);
  const { POST } = await import('../app/api/share/route'); let last = 200;
  for (let i = 0; i < 62; i++) last = (await POST(new NextRequest('https://n.test/api/share', { method: 'POST', body: '{"url":"none"}', headers: { 'x-real-ip': '4.4.4.4' } }))).status; assert.equal(last, 429, 'even for a new visitor each time');
});

test('a Google reply only works in the browser, for the person and for the purpose it was started for', async () => {
  const { begin, finish } = await import('../lib/oauth'); const r = (path: string, cookie = '') => new NextRequest(`https://n.test${path}`, { headers: { cookie } });
  const res = begin(r('/x'), 'email', 'me', { scope: 's' }), to = new URL(res.headers.get('location')!).searchParams, trip = res.cookies.get('yt_state')!, state = to.get('state')!;
  assert.equal(to.get('code_challenge_method'), 'S256'); assert.ok(trip.httpOnly && trip.sameSite === 'lax' && trip.maxAge === 600); assert.ok(!res.headers.get('location')!.includes(trip.value.split('.')[2]), 'the proof stays in the browser');
  const back = (s: string, c: string, who = 'me') => finish(r(`/cb?code=abc&state=${s}`, c ? `yt_state=${c}` : ''), who).code;
  assert.equal(back(state, trip.value), 'abc'); assert.equal(back(state, trip.value, 'someone else'), null); assert.equal(back('wrong', trip.value), null); assert.equal(back(state, ''), null); assert.equal(back('', 'email...'), null); assert.equal(back(state, trip.value.replace('email', 'other')), null);
  assert.equal(finish(r(`/cb?state=${state}`, `yt_state=${trip.value}`), 'me').code, null);
});

test('connection tokens: bound to their row, resealed from the older form, never sent to the browser', async () => {
  const { q } = await import('../lib/db'); const { seal, unseal, isOld } = await import('../lib/vault'); const c = await import('../lib/connect');
  const iv = randomBytes(12), k = createCipheriv('aes-256-gcm', Buffer.from(hkdfSync('sha256', process.env.CRON_SECRET!, 'nirin', 'connections-v1', 32)), iv), old = Buffer.concat([iv, k.update('old-token', 'utf8'), k.final(), k.getAuthTag()]).toString('base64url');
  assert.ok(isOld(old)); assert.equal(unseal(old, 'any'), 'old-token');
  await q(`insert into connections (id, visitor, platform, account, secret) values ('c1','v1','youtube','one',$1)`, [old]);
  const sent: string[] = []; globalThis.fetch = (async (u: any, i: any) => { if (String(u).endsWith('/token')) { sent.push(i.body.get('refresh_token')); return Response.json({ access_token: 'at' }); } return Response.json({}); }) as any;
  assert.equal(await c.accessToken('v1'), 'at'); const [row] = await q(`select secret from connections where id='c1'`); assert.ok(!isOld(row.secret)); assert.equal(unseal(row.secret, 'c1'), 'old-token');
  await q(`insert into connections (id, visitor, platform, account, secret) values ('c2','thief','youtube','two',$1)`, [row.secret]); await assert.rejects(c.accessToken('thief'), () => true, 'a copied token is useless to another person'); assert.equal(sent.length, 1);
  assert.notEqual(seal('x', 'a'), seal('x', 'a')); await c.unlinkAll('v1');
});

test('changes are only accepted from our own pages, and every page carries its policy', async () => {
  const { proxy } = await import('../proxy');
  const call = (path: string, headers: Record<string, string>, method = 'POST') => proxy(new NextRequest(`https://nirin.in${path}`, { method, headers: { host: 'nirin.in', ...headers } }));
  assert.equal(call('/api/me', { origin: 'https://nirin.in', 'sec-fetch-site': 'same-origin' }).status, 200);
  for (const h of [{ origin: 'https://evil.test' }, { origin: 'https://x.nirin.in', 'sec-fetch-site': 'same-site' }, { origin: 'null' }, {}, { origin: 'https://nirin.in.evil.test' }]) assert.equal(call('/api/me', h as any, 'DELETE').status, 403, JSON.stringify(h));
  assert.equal(call('/api/share/abcdefghijklmnopqrstuvwx', {}).status, 200, 'the iPhone Shortcut still works'); assert.equal(call('/api/share', {}).status, 403); assert.equal(call('/api/feed', {}, 'GET').status, 200);
  const a = call('/', {}, 'GET').headers.get('content-security-policy')!, b = call('/', {}, 'GET').headers.get('content-security-policy')!; assert.notEqual(a, b); assert.match(a, /script-src 'self' 'nonce-[\w+/=]{24}' 'strict-dynamic'[^;]*;/); assert.ok(!/script-src[^;]*unsafe-inline/.test(a)); assert.match(a, /frame-ancestors 'none'/);
});
