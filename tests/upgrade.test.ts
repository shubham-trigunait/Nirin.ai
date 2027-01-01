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
  assert.deepEqual((await q('select color from topics order by id')).map((t) => t.color), ['#F5D9A6', '#123456'], 'old palette is swapped, custom colours are kept');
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
