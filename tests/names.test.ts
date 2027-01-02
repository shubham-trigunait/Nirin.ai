import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
if (!process.env.DATABASE_URL) process.env.PGLITE_DIR = mkdtempSync(join(tmpdir(), 'nirin-names-'));
import { q } from '../lib/db';
import { FIRST, invent, SECOND } from '../lib/names';
import { named } from '../lib/people';
import { usernameProblem } from '../lib/username';

test('every username Nirin can make up is allowed', () => {
  for (const a of FIRST) for (const b of SECOND) assert.equal(usernameProblem(`${a}_${b}_99`), null, `${a}_${b}`);
  assert.equal(new Set([...FIRST, ...SECOND]).size, FIRST.length + SECOND.length); assert.match(invent(), /^[a-z]+_[a-z]+_\d\d$/);
});
test('a made-up username is given once, never twice, and never replaces a chosen one', async () => {
  for (const [id, u] of [['a', null], ['b', null], ['c', 'Chosen_One']]) await q('insert into users (id, name, username) values ($1,$1,$2)', [id, u]);
  const real = Math.random;
  try {
    Math.random = () => 0; const first = await named('a'); assert.equal(first, 'amber_badger_10'); assert.equal(await named('a'), first);
    let n = 0; Math.random = () => (n++ < 6 ? 0 : 0.5); assert.notEqual(await named('b'), first, 'taken, so another is tried');
  } finally { Math.random = real; }
  assert.equal(await named('c'), 'Chosen_One'); assert.equal(await named('nobody'), '');
  await q(`insert into users (id, name) select 'm' || g, 'm' from generate_series(1, 40) g`); const all = await Promise.all(Array.from({ length: 40 }, (_, i) => named(`m${i + 1}`))); assert.ok(all.every(Boolean)); assert.equal(new Set(all).size, 40);
});
