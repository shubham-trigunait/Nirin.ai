import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

/** The first published version had no profiles. Its data must survive the upgrade. */
test('upgrades a database from the first version without losing anything', { skip: !!process.env.DATABASE_URL }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nirin-old-'));
  const old = execFileSync('git', ['show', '37a5914:lib/db.ts'], { encoding: 'utf8' });
  const db = new PGlite(dir);
  await db.exec(/const SCHEMA = `([\s\S]*?)`;/.exec(old)![1]);
  await db.exec(`insert into topics (name, color) values ('Ports', '#57BFA3'), ('Mine', '#123456'); insert into items (platform,url,title,excerpt,creator,format,topic_id,score,published_at) values ('web','https://a.test/1','Kept container port news','First sentence that is long enough. Second one that is long enough.','c','article',1,70,now()); insert into reactions values (1,'v',1,true);`);
  await db.close();
  process.env.PGLITE_DIR = dir;
  const { getFeed } = await import('../lib/feed');
  const profile = { started: true, topics: [], answers: {}, goals: {} };
  const [a] = await getFeed({ visitor: 'v', profile });
  assert.equal(a.title, 'Kept container port news');
  assert.equal((await getFeed({ visitor: 'v', profile, tags: ['shipping'] })).length, 1, 'older items get tags'); assert.ok(a.saved); assert.equal(a.bullets.length, 2); assert.equal(a.summarised, false);
  const { q } = await import('../lib/db');
  assert.deepEqual((await q('select color from topics order by id limit 2')).map((t) => t.color), ['#F5DFAE', '#123456'], 'old palette is swapped, custom colours are kept');
  assert.ok((await q(`select 1 from topics where name in ('Consulting', 'Marketing', 'Venture capital', 'Finance', 'Sports management', 'Technology')`)).length === 6, 'later topics are added');
  assert.equal((await q(`select 1 from topics t where id > 2 and not exists (select 1 from sources s where s.topic_id=t.id)`)).length, 0, 'each with somewhere to look');
});

/** The version before accounts: one YouTube connection per person, keyed by platform. */
test('an existing YouTube connection survives the change to several accounts', { skip: !!process.env.DATABASE_URL }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'nirin-mid-'));
  const out = execFileSync('npx', ['tsx', '-e', `
    import { PGlite } from '@electric-sql/pglite'; import { execFileSync } from 'node:child_process';
    (async () => {
      const old = execFileSync('git', ['show', '46d1092:lib/db.ts'], { encoding: 'utf8' }), db = new PGlite(${JSON.stringify(dir)});
      for (const n of ['SCHEMA', 'UPGRADE', 'UPGRADE_2']) await db.exec(new RegExp('const ' + n + ' = \\x60([^\\x60]*)\\x60;').exec(old)[1]);
      await db.exec("insert into connections (visitor, platform, secret, name) values ('v','youtube','s','Mine'),('w','youtube','s','Other')"); await db.close();
      const { connections } = await import('./lib/connect.ts'); const a = await connections('v'), b = await connections('w');
      console.log(JSON.stringify([a.length, a[0].name, a[0].id.length, a[0].id !== b[0].id])); process.exit(0);
    })();`], { encoding: 'utf8', env: { ...process.env, PGLITE_DIR: dir } });
  assert.deepEqual(JSON.parse(out.trim().split('\n').at(-1)!), [1, 'Mine', 36, true]);
});

/** Topics added in a later version reach databases that already had some. */
test('more topics arrive once, and people keep the ones they had', { skip: !!process.env.DATABASE_URL }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'nirin-wide-'));
  const run = (code: string) => execFileSync('npx', ['tsx', '-e', `(async () => { const { q } = await import('./lib/db.ts'); ${code} process.exit(0); })();`], { encoding: 'utf8', env: { ...process.env, PGLITE_DIR: dir } }).trim().split('\n').at(-1)!;
  run(`await q("delete from tally where name='wider_topics'"); await q("delete from topics where id > 2"); await q("insert into profiles (visitor) values ('v')"); await q("update topics set name='AI and technology' where id=2");`);
  const first = JSON.parse(run(`console.log(JSON.stringify([(await q("select topics from profiles"))[0].topics, (await q("select name from topics where id=2"))[0].name, (await q("select 1 from topics")).length]));`));
  assert.deepEqual(first, ['[1, 2]', 'AI', 25]);
  run(`await q("delete from topics where name='Science'");`);
  assert.equal(run(`console.log((await q("select 1 from topics where name='Science'")).length);`), '0', 'a topic the owner removed stays removed');
});

/** Market sources reach a database that already had the later topics, once, and do not undo what the owner changed. */
test('official and market sources arrive once', { skip: !!process.env.DATABASE_URL }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'nirin-market-'));
  const run = (code: string) => execFileSync('npx', ['tsx', '-e', `(async () => { const { q } = await import('./lib/db.ts'); ${code} process.exit(0); })();`], { encoding: 'utf8', env: { ...process.env, PGLITE_DIR: dir } }).trim().split('\n').at(-1)!;
  const count = `console.log(JSON.stringify([(await q("select 1 from sources s join topics t on t.id=s.topic_id where t.name='Markets and trading'")).length, (await q("select 1 from sources where value in ('https://finshots.in/rss/', 'https://www.rbi.org.in/pressreleases_rss.xml', 'https://fred.stlouisfed.org/blog/rss')")).length]));`;
  run(`await q("delete from tally where name='market_sources'"); await q("delete from sources where topic_id = (select id from topics where name='Markets and trading')"); await q("delete from topics where name='Markets and trading'"); await q("delete from sources where value in ('https://finshots.in/rss/', 'https://www.rbi.org.in/pressreleases_rss.xml', 'https://fred.stlouisfed.org/blog/rss')");`);
  assert.deepEqual(JSON.parse(run(count)), [4, 3]);
  run(`await q("delete from topics where name='Markets and trading'"); await q("delete from sources where value='https://finshots.in/rss/'");`);
  assert.deepEqual(JSON.parse(run(count)), [0, 2], 'what the owner removes stays removed');
});

/** Turned-down market posts get a second look, and nothing else does. */
test('market posts are judged again once, and the two channels arrive', { skip: !!process.env.DATABASE_URL }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'nirin-chan-'));
  const run = (code: string) => execFileSync('npx', ['tsx', '-e', `(async () => { const { q } = await import('./lib/db.ts'); ${code} process.exit(0); })();`], { encoding: 'utf8', env: { ...process.env, PGLITE_DIR: dir } }).trim().split('\n').at(-1)!;
  run(`await q("delete from tally where name='two_channels'"); await q("delete from sources where kind='yt_channel'"); for (const [u, s] of [['https://wolfstreet.com/a', 'rejected'], ['https://wolfstreet.com/b', 'published'], ['https://other.com/wolfstreet.com/', 'rejected']]) await q("insert into items (platform,url,title,excerpt,creator,format,status,score,published_at) values ('web',$1,'t','e','c','article',$2,50,now())", [u, s]);`);
  const look = `console.log(JSON.stringify([(await q("select url from items order by url")).map((r) => r.url), (await q("select t.name from sources s join topics t on t.id=s.topic_id where s.kind='yt_channel' order by 1")).map((r) => r.name)]));`;
  assert.deepEqual(JSON.parse(run(look)), [['https://other.com/wolfstreet.com/', 'https://wolfstreet.com/b'], ['Business and startups', 'Psychology']]);
});
