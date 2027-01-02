import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { NextRequest } from 'next/server';

if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-own-'));
process.env.ANTHROPIC_API_KEY = 'k';
const uuid = (d: string) => `${d.repeat(8)}-${d.repeat(4)}-4${d.repeat(3)}-8${d.repeat(3)}-${d.repeat(12)}`;
const A = uuid('a'), B = uuid('b'), C = uuid('c');
const empty = { started: true, topics: [] as number[], answers: {}, goals: {} };

/** What the AI says, by the kind of question it is asked. */
let plan: any, score = 80, asked: string[] = [], judged = 0, down = false;
globalThis.fetch = (async (input: any, init: any) => {
  const u = String(input), say = (x: unknown) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(x) }] }));
  if (u.startsWith('https://hn.algolia.com/')) return new Response(JSON.stringify({ hits: [] }));
  if (!u.startsWith('https://api.anthropic.com/')) throw new Error(`unexpected ${u}`);
  const b = JSON.parse(init.body), text = b.messages[0].content;
  if (b.system.startsWith('Someone wants to add')) { asked.push(text); return say(plan); }
  if (b.system.startsWith('You choose what appears')) {
    if (down) return new Response('{"error":{"message":"busy"}}', { status: 529 });
    const list = JSON.parse(text), topic = Number(/Topics:\n(\d+):/.exec(b.system)![1]); judged += list.length;
    return say(list.map((c: any) => ({ i: c.i, topic, score: /bad/.test(c.title) ? 20 : score, safe: true, tags: ['finance'], reason: `about ${c.title}` })));
  }
  return say(['First point of the piece is here.', 'Second point of the piece is here.']);
}) as any;
const rss = (site: string, titles: string[]) => `<rss><channel><title>${site}</title><link>https://${site}</link>${titles.map((t, i) => `<item><title>${t}</title><link>https://${site}/${t.replace(/ /g, '-')}</link><description>${'Words about money. '.repeat(30)}</description><pubDate>${new Date(Date.now() - i * 3600_000).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
let pages: Record<string, string> = {};
const http = (async () => { const { net } = await import('../lib/net'); net.ask = (async (u: URL) => { const t = pages[u.toString()]; return t ? { status: 200, location: null, text: t } : { status: 404, location: null, text: '' }; }) as any; })();
const yes = async () => true;
const good = { ok: true, same: null, description: 'Managing money', keywords: ['budget', 'saving'], sites: ['https://one.test/feed', 'https://two.test/feed', 'https://three.test/feed', 'https://gone.test/feed'], news: '', tag: '' };

test('a typed topic is cleaned, and the plan is checked field by field', async () => {
  const { readPlan, topicName } = await import('../lib/own');
  assert.equal(topicName('  Bird   watching '), 'Bird watching'); assert.equal(topicName('व्यक्तिगत वित्त'), 'व्यक्तिगत वित्त');
  for (const bad of ['', 'a', '12345', 'https://x.test', 'me@x.test', 'x'.repeat(41), null, {}]) assert.equal(topicName(bad), bad && typeof bad === 'object' ? topicName('[object Object]') : '', String(bad));
  const p = readPlan('Sure: {"ok":true,"same":99,"description":"a\\n<b>x","keywords":["a","b"],"sites":["javascript:alert(1)","https://ok.test/f","https://ok.test/f",7],"tag":"Personal Finance!"}', [{ id: 1 }]);
  assert.deepEqual(p, { ok: true, same: null, description: 'a b x', keywords: 'a, b', sites: ['https://ok.test/f'], news: '', tag: 'personal-finance' });
  assert.equal(readPlan('{"ok":"true"}', []).ok, false);
});

test('a topic someone adds fills up, and only they see it', async () => {
  await http;
  const { q } = await import('../lib/db'), { addTopic, grow, ownTopics } = await import('../lib/own'), { getFeed } = await import('../lib/feed'), { save, profile } = await import('../lib/visitor');
  const [{ id: career }] = await q<{ id: number }>(`select id from topics where name='Career growth'`);
  await save(A, { ...empty, topics: [career] }); await save(B, empty);
  // One of the pages found is already in the shared feed, under another topic.
  await q(`insert into items (platform,url,title,creator,format,topic_id,score,status,published_at) values ('web','https://two.test/Shared-story','Shared story','c','article',$1,60,'published',now())`, [career]);
  pages = { 'https://one.test/feed': rss('one.test', ['Save more', 'bad idea']), 'https://two.test/feed': rss('two.test', ['Shared story', 'Tax basics']), 'https://three.test/feed': rss('three.test', ['Index funds']) };
  plan = good;
  const r = await addTopic(A, 'Bird watching', false, yes); assert.ok('topic' in r); const id = (r as any).topic.id;
  assert.deepEqual((await profile(A)).topics, [career, id], 'added to what they chose'); assert.equal((await ownTopics(A))[0].state, 'finding');
  assert.equal(await grow(id), 4);
  const [t] = await ownTopics(A); assert.deepEqual([t.state, t.found], ['ready', 4]);
  assert.deepEqual((await q('select value from topic_sources where topic_id=$1 order by 1', [id])).map((s) => s.value), ['https://one.test/feed', 'https://three.test/feed', 'https://two.test/feed'], 'a site that did not work is dropped');

  const mine = await getFeed({ visitor: A, profile: { ...empty, topics: [id] } });
  assert.deepEqual(mine.map((i) => i.title).sort(), ['Index funds', 'Save more', 'Shared story', 'Tax basics']);
  assert.ok(mine.every((i) => i.topic === 'Bird watching' && i.summarised)); assert.match(mine[0].reason, /^about /);
  const theirs = await getFeed({ visitor: B, profile: empty });
  assert.deepEqual(theirs.map((i) => [i.title, i.topic]), [['Shared story', 'Career growth']], 'nobody else sees the items, or that the topic exists');
  assert.equal((await getFeed({ visitor: B, profile: { ...empty, topics: [id] } })).length, 0, 'even when they ask for its number');
  const only = mine.find((i) => i.title === 'Tax basics')!.id;
  assert.equal((await getFeed({ visitor: B, profile: empty, only })).length, 0); assert.equal((await getFeed({ visitor: '', profile: empty, only })).length, 0);

  // Judged once: the next update looks only at what is new.
  judged = 0; pages['https://one.test/feed'] = rss('one.test', ['Save more', 'bad idea', 'Pension guide']);
  assert.equal(await grow(id), 1); assert.equal(judged, 1);
  // When the AI cannot be reached nothing is let through unchecked, and it is tried again later.
  down = true; pages['https://one.test/feed'] = rss('one.test', ['Cheap loans']); assert.equal(await grow(id), 0); down = false; assert.equal(await grow(id), 1);

  // Voting and saving work for the owner only.
  const { POST } = await import('../app/api/react/route');
  const react = (v: string) => POST(new NextRequest('https://n.test/api/react', { method: 'POST', headers: { cookie: `sift_visitor=${v}` }, body: JSON.stringify({ id: only, vote: 1, saved: true }) }));
  assert.equal((await react(B)).status, 404); assert.equal((await react(A)).status, 200);
});

test('limits, overlaps and refusals', async () => {
  const { q } = await import('../lib/db'), { addTopic, ownTopics, removeTopic } = await import('../lib/own'), { change, profile, topicIds } = await import('../lib/visitor');
  const [{ id: ai }] = await q<{ id: number }>(`select id from topics where name='AI'`);
  plan = { ...good, same: ai };
  assert.deepEqual(await addTopic(A, 'ai tools', false, yes), { same: { id: ai, name: 'AI' } });
  assert.equal((await ownTopics(A)).length, 1, 'nothing is added until they decide');
  assert.ok('topic' in await addTopic(A, 'ai tools', true, yes));
  asked = []; assert.deepEqual(await addTopic(A, 'ai', true, yes), { same: { id: ai, name: 'AI' } }); assert.equal(asked.length, 0, 'the same name needs no AI');
  plan = { ok: false }; await assert.rejects(addTopic(A, 'Poker tips', false, yes), /cannot add/);
  plan = good;
  await assert.rejects(addTopic(A, 'bird WATCHING', false, yes), /already added/); await assert.rejects(addTopic(A, 'Porn', false, yes), /cannot add/);
  await assert.rejects(addTopic(A, 'Gardening', false, async () => false), /tomorrow/);
  await addTopic(A, 'Gardening', false, yes); await assert.rejects(addTopic(A, 'Cricket', false, yes), /up to 3/);
  await addTopic(B, 'Gardening', false, yes); assert.equal((await ownTopics(B)).length, 1, 'two people can have the same topic');

  const [b] = await ownTopics(B), ids = await topicIds(A); assert.ok(!ids.includes(b.id));
  const p = await profile(A); assert.equal(change(p, { topics: [b.id] }, ids), 'Choose at least one topic', "another person's topic cannot be chosen");
  await removeTopic(A, b.id); assert.equal((await ownTopics(B)).length, 1, 'or removed');
  const g = (await ownTopics(A)).find((t) => t.name === 'Gardening')!; await removeTopic(A, g.id);
  assert.ok(!(await profile(A)).topics.includes(g.id)); assert.equal((await ownTopics(A)).length, 2);
});

test('the daily jobs keep personal topics apart, and deleting everything removes them', async () => {
  const { q } = await import('../lib/db'), { addTopic, growAll, ownTopics } = await import('../lib/own'), { collect } = await import('../lib/run'), { getFeed } = await import('../lib/feed');
  await q(`update topics set checked_at=now() - interval '1 day' where owner is not null`);
  await q(`update profiles set updated_at=now() - interval '9 days' where visitor=$1`, [B]); await q('delete from views where visitor=$1', [B]);
  assert.match(await growAll(), /^Updated 2 of 2/, 'people who stopped coming are skipped');
  // The shared collection finds a page that was only known from a personal topic.
  const [{ id: biz }] = await q<{ id: number }>(`select id from topics where name='Business and startups'`);
  await q('delete from sources'); await q(`insert into sources (kind, value, topic_id) values ('feed','https://three.test/feed',$1)`, [biz]);
  assert.match(await collect(), /^Added 1 of 1/);
  assert.ok((await getFeed({ visitor: B, profile: empty })).some((i) => i.title === 'Index funds'), 'it joins the shared feed');
  assert.ok((await getFeed({ visitor: A, profile: { ...empty, topics: [(await ownTopics(A))[0].id] } })).some((i) => i.title === 'Index funds' && i.topic === 'Bird watching'), 'and stays under their own topic for its owner');

  plan = good; await addTopic(C, 'Chess', false, yes);
  const { DELETE } = await import('../app/api/me/route');
  await DELETE(new NextRequest('https://n.test/api/me', { method: 'DELETE', headers: { cookie: `sift_visitor=${A}` } }));
  assert.equal((await ownTopics(A)).length, 0); assert.equal((await q('select 1 from finds')).length, 0);
  await q(`update items set created_at=now() - interval '2 days' where status='found'`); await collect();
  assert.equal((await q(`select 1 from items where status='found'`)).length, 0, 'items nobody has any more are cleared');
  await q(`update topics set created_at=now() - interval '3 days' where owner=$1`, [C]); await growAll();
  assert.equal((await ownTopics(C)).length, 0, 'a topic from someone who never finished starting is removed');
});

test('topics added before signing in come along', async () => {
  const { q } = await import('../lib/db'), { ownTopics } = await import('../lib/own'), { signIn } = await import('../lib/account'), { save, profile, topicIds } = await import('../lib/visitor');
  const D = uuid('d'), E = uuid('e'); plan = good;
  await q(`insert into topics (name, color, owner, state) values ('Chess','#fff',$1,'ready'),('Yoga','#fff',$1,'ready'),('chess','#fff',$2,'ready'),('Jazz','#fff',$2,'ready')`, [D, E]);
  const who = { provider: 'email' as const, subject: 'd@x.test', label: 'd@x.test', name: '', email: 'd@x.test' };
  await save(D, { ...empty, topics: (await topicIds(D)).slice(0, 1) }); await signIn(who, { id: D, user: null });
  await save(E, empty); await signIn(who, { id: E, user: null });
  assert.deepEqual((await ownTopics(D)).map((t) => t.name), ['Chess', 'Yoga', 'Jazz']); assert.equal((await ownTopics(E)).length, 0); assert.equal((await profile(D)).topics.length, 2);
});

test('accounts are offered only to people Google lets in', async () => {
  const { q } = await import('../lib/db'), { mayConnect } = await import('../lib/connect'), D = uuid('d'), F = uuid('f');
  assert.equal(await mayConnect(D), false); assert.equal(await mayConnect(''), false);
  process.env.CONNECT_TESTERS = 'x@x.test, D@x.test'; assert.equal(await mayConnect(D), true); delete process.env.CONNECT_TESTERS;
  await q(`insert into connections (visitor, platform, secret, account) values ($1,'youtube','s','a')`, [F]); assert.equal(await mayConnect(F), true, 'someone already connected keeps the option');
  process.env.CONNECT_OPEN = 'on'; assert.equal(await mayConnect(''), true);
  await q(`update tally set n=80 where name='google_access'`);
  assert.equal(await mayConnect(D), false, 'closed to new people before Google runs out'); assert.equal(await mayConnect(F), true);
  process.env.GOOGLE_CLIENT_ID = 'c'; process.env.GOOGLE_CLIENT_SECRET = 's'; process.env.CRON_SECRET = 'a-long-random-secret-1';
  const { GET } = await import('../app/api/connect/youtube/route'), go = async (cookie: string) => new URL((await GET(new NextRequest('https://n.test/api/connect/youtube', { headers: { cookie } }))).headers.get('location')!).hostname;
  const { hash } = await import('../lib/visitor'), person = async (id: string, letter: string, joined: boolean) => { const t = letter.repeat(43); await q(`insert into users (id, joined_at, username) values ($1, case when $2::boolean then now() end, 'u' || left(replace($1, '-', ''), 8)) on conflict do nothing`, [id, joined]); await q(`insert into sessions (token, user_id, expires_at) values ($1,$2, now() + interval '1 day')`, [hash(t), id]); return `nirin_session=${t}`; };
  const A2 = uuid('7'), f = await person(F, 'f', true), a = await person(A2, 'a', true), half = await person(uuid('8'), 'h', false);
  assert.equal(await go(a), 'n.test', 'the address itself is closed too'); assert.equal(await go(f), 'accounts.google.com');
  // Nothing is shown, and nothing can be started, before signing up is finished.
  const feed = (await import('../app/api/feed/route')).POST, add = (await import('../app/api/topics/route')).POST, set = (await import('../app/api/me/route')).POST;
  const ask = (cookie: string, body: unknown = {}) => new NextRequest('https://n.test/api/x', { method: 'POST', headers: { cookie }, body: JSON.stringify(body) });
  for (const c of ['', `sift_visitor=${uuid('9')}`, half]) { assert.equal((await feed(ask(c))).status, 401); assert.equal((await add(ask(c, { name: 'Chess' }))).status, 401); assert.equal((await set(ask(c, { topics: [1] }))).status, 401); }
  assert.equal((await feed(ask(a))).status, 200);
  delete process.env.CONNECT_OPEN;
});

test('a chosen topic with nothing in it is filled at once', async () => {
  const { q } = await import('../lib/db'), { emptyOnes, fill } = await import('../lib/run'), { chosenTopics } = await import('../lib/own');
  const [{ id }] = await q<{ id: number }>(`select id from topics where name='Consulting'`);
  await q(`insert into sources (kind, value, topic_id) values ('feed','https://cases.test/feed',$1),('feed','https://gone.test/feed',$1)`, [id]);
  pages = { 'https://cases.test/feed': rss('cases.test', ['Profit trees', 'Market sizing', 'bad pitch']) };
  assert.deepEqual(await emptyOnes([id]), [id]); assert.deepEqual(await emptyOnes([id]), [], 'two people choosing it at once start it once');
  assert.equal((await chosenTopics('', [id]))[0].state, 'finding');
  const real = globalThis.fetch; // the shared judge has to name a topic
  globalThis.fetch = (async (u: any, init: any) => { const b = JSON.parse(init.body); return b.system.startsWith('You choose') ? new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(JSON.parse(b.messages[0].content).map((c: any) => ({ i: c.i, topic: id, score: /bad/.test(c.title) ? 20 : 80, safe: true, tags: [], reason: 'x' }))) }] })) : real(u, init); }) as any;
  await fill([id]); globalThis.fetch = real;
  const [t] = await chosenTopics('', [id]); assert.deepEqual([t.state, t.found], ['ready', 2]);
  assert.match((await q(`select last_status from sources where value='https://gone.test/feed'`))[0].last_status, /^Failed/);
});

test('empty topics fill themselves, once, however many people are about', async () => {
  const { q } = await import('../lib/db'), { topUp } = await import('../lib/run');
  await q(`update topics set checked_at=null where owner is null`); await q('delete from sources');
  await Promise.all([topUp(3), topUp(3)]);
  const n = async () => (await q<{ n: number }>(`select count(*)::int as n from topics where owner is null and checked_at is not null`))[0].n, first = await n(); assert.ok(first >= 3 && first <= 6);
  for (let i = 0; i < 12; i++) await topUp(3);
  const all = await n(); await topUp(3); assert.equal(await n(), all); assert.equal((await q(`select 1 from topics where state='finding' and owner is null`)).length, 0);
});

test('an item can sit in two topics', async () => {
  const { q } = await import('../lib/db'), { resort } = await import('../lib/run'), { getFeed } = await import('../lib/feed');
  const id = async (n: string) => (await q<{ id: number }>('select id from topics where name=$1', [n]))[0].id, fin = await id('Finance'), con = await id('Consulting'), sci = await id('Science');
  await q(`update items set sorted=true`); await q(`insert into items (platform,url,title,creator,format,topic_id,score,status,published_at) values ('web','https://m.test/1','Banking research','c','article',$1,70,'published',now()),('web','https://m.test/2','Only finance','c','article',$1,70,'published',now())`, [fin]);
  const real = globalThis.fetch; let calls = 0;
  globalThis.fetch = (async (_: any, init: any) => { calls++; return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(JSON.parse(JSON.parse(init.body).messages[0].content).map((c: any) => ({ i: c.i, topic: /Banking/.test(c.title) ? con : fin, also: /Banking/.test(c.title) ? fin : null, score: 30, safe: true, tags: [], reason: 'x' }))) }] })); }) as any;
  await Promise.all([resort(), resort()]); await resort(); globalThis.fetch = real; assert.equal(calls, 1, 'judged once');
  const see = async (...topics: number[]) => (await getFeed({ visitor: B, profile: { ...empty, topics }, limit: 60 })).filter((i) => i.url.startsWith('https://m.test')).map((i) => [i.title, i.topic]).sort();
  assert.deepEqual(await see(con), [['Banking research', 'Consulting']], 'named after the topic they chose'); assert.deepEqual(await see(fin), [['Banking research', 'Finance'], ['Only finance', 'Finance']]);
  assert.equal((await see(con, fin)).length, 2, 'and never twice'); assert.equal((await see(sci)).length, 0); assert.equal((await see()).length, 2);
});

test('a topic added later comes first, once', async () => {
  const { q } = await import('../lib/db'), { getFeed } = await import('../lib/feed'), { change, save, profile, topicIds } = await import('../lib/visitor'), { addTopic } = await import('../lib/own');
  const id = async (n: string) => (await q<{ id: number }>('select id from topics where name=$1 and owner is null', [n]))[0].id, ai = await id('AI'), re = await id('Real estate'), N = uuid('6');
  for (const [t, score, n] of [[ai, 95, 30], [re, 58, 8]]) await q(`insert into items (platform,url,title,creator,format,topic_id,score,status,published_at,sorted) select 'web','https://n.test/'||$1::int||'/'||g,'item '||g,'site '||$1::int||g,'article',$1::int,$2::int,'published',now(),true from generate_series(1,$3::int) g`, [t, score, n]);
  const top = async (exclude: number[] = []) => (await getFeed({ visitor: N, profile: await profile(N), exclude })), names = (l: { topic: string | null }[]) => l.map((i) => i.topic);
  const first: any = { ...empty, started: false }; change(first, { topics: [ai] }, await topicIds(N)); assert.deepEqual(first.added ?? {}, {}, 'the first choice is not news'); await save(N, first);
  assert.ok(!names(await top()).includes('Real estate'));
  const p = await profile(N); change(p, { topics: [ai, re] }, await topicIds(N)); assert.deepEqual(Object.keys(p.added!), [String(re)]); await save(N, p);
  const page = await top(); assert.deepEqual(names(page).slice(0, 4), Array(4).fill('Real estate')); assert.ok(names(page).includes('AI'), 'the rest stays');
  await q(`insert into views (visitor, item_id, at) select $1, x::int, now() - interval '1 minute' from unnest($2::text[]) x`, [N, page.slice(0, 4).map((i) => String(i.id))]);
  const again = await top(); assert.ok(!again.some((i) => page.slice(0, 4).some((x) => x.id === i.id)), 'seen ones step back'); assert.equal(names(again)[0], 'Real estate', 'and the next ones follow');
  const ps = await id('Psychology'); await q(`insert into items (platform,url,title,creator,format,topic_id,score,status,published_at,sorted) select 'web','https://n.test/p/'||g,'item '||g,'p '||g,'article',$1::int,58,'published',now(),true from generate_series(1,8) g`, [ps]);
  const both = await profile(N); both.topics = [ai, re, ps]; both.added = { ...both.added, [ps]: new Date().toISOString() };
  assert.deepEqual(names(await getFeed({ visitor: N, profile: both })).slice(0, 4), ['Psychology', 'Real estate', 'Psychology', 'Real estate'], 'several new ones take turns, newest first');
  const old = await profile(N); old.added = { [re]: new Date(Date.now() - 4 * 86400_000).toISOString() }; await save(N, old); assert.equal(names(await top())[0], 'AI', 'for a few days only');
  change(old, { topics: [ai] }, await topicIds(N)); assert.deepEqual(old.added, {});
  plan = good; const r: any = await addTopic(N, 'Origami', false, yes); assert.ok((await profile(N)).added![r.topic.id], 'their own topics count as well');
});

test('several answers to one question', async () => {
  const { answer, aims, searches, tuned, weights } = await import('../lib/persona'), { change } = await import('../lib/visitor');
  const p = { ...empty, answers: {} as Record<string, string>, goals: {} };
  assert.equal(change(p, { question: 'goal', answer: ['ai', 'promotion', 'ai'] }, []), null); assert.equal(p.answers.goal, 'promotion,ai');
  for (const bad of [[], ['x'], ['ai', 'x'], [['ai']], 'ai,promotion', { length: 1 }]) assert.equal(change(p, { question: 'goal', answer: bad }, []), 'Unknown answer');
  assert.equal(answer('depth', ['basics', 'deep']), null, 'some questions have one answer'); assert.equal(answer('depth', 'deep'), 'deep', 'answers from before still count');
  const w = weights(p.answers, []); assert.ok(w.ai >= 12 && w.leadership >= 9); assert.match(tuned(p.answers, []), /AI and leadership/);
  assert.equal(aims({ role: 'product,data' })!.length, 4);
  const days = new Set([0, 1].flatMap((d) => searches({ industry: 'shipping,finance', goal: 'ai' }, [], d)).map((s) => s.text)); assert.ok([...days].some((t) => /shipping/.test(t)) && [...days].some((t) => /finance/.test(t)), 'industries take turns');
});
