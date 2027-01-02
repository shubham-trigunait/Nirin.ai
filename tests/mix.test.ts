import assert from 'node:assert/strict';
import test from 'node:test';
import { mix, share } from '../lib/mix';
import { DEFAULT_TOPICS, MORE_TOPICS } from '../lib/defaults';
import { SHORTS } from '../lib/shorts';

const row = (id: number, short: boolean, o = {}) => ({ id, place: 100 - id, platform: short ? 'youtube' : 'web', format: short ? 'short' : 'article', seen: false, vote: 0, ...o });
test('the share of Shorts follows what people finish', () => {
  const t = (s: [number, number], r: [number, number]) => [{ short: true, seen: s[0], good: s[1] }, { short: false, seen: r[0], good: r[1] }];
  assert.equal(share({}, []), 0.4); assert.equal(share({ style: 'short' }, []), 0.5); assert.equal(share({ style: 'read' }, []), 0.25); assert.equal(share({ style: 'read,mix' }, []), 0.4);
  assert.ok(share({}, t([30, 27], [30, 9])) > 0.6, 'finishes Shorts: more'); assert.ok(share({}, t([30, 3], [30, 24])) < 0.25, 'skips them: fewer');
  assert.equal(share({}, t([500, 500], [500, 0])), 0.7); assert.equal(share({}, t([500, -400], [500, 500])), 0.2);
  assert.ok(Math.abs(share({}, t([2, 0], [1, 1])) - 0.4) < 0.1, 'a few swipes change little');
});
test('Shorts are spread through the page, best first, and never repeated or forced', () => {
  const rows = [...Array(10)].map((_, i) => row(i, false)).concat([...Array(10)].map((_, i) => row(20 + i, true)));
  const page = mix(rows, 0.4, 10), at = page.map((r) => (r.format === 'short' ? 'S' : '-')).join('');
  assert.equal(at, 'S-S--S-S--'); assert.deepEqual(page.filter((r) => r.format === 'short').map((r) => r.id), [20, 21, 22, 23]);
  assert.equal(mix(rows, 0.7, 10).filter((r) => r.format === 'short').length, 7);
  assert.equal(mix([row(1, false), row(2, true, { seen: true }), row(3, true, { vote: -1 })], 0.7, 10)[0].id, 1, 'seen or disliked ones keep their own place');
  assert.equal(mix([row(1, false)], 0.7, 10).length, 1); assert.equal(mix([row(1, true), row(2, true)], 0.2, 10).length, 2);
  assert.equal(mix([row(5, false, { place: 9800 }), row(6, true)], 0.7, 2)[0].id, 5, 'a topic just added leads');
});
test('every topic has a Shorts search and all of them fit the daily limit', () => {
  const all = [...DEFAULT_TOPICS, ...MORE_TOPICS], names = all.map((t) => t.name);
  for (const n of Object.keys(SHORTS)) assert.ok(names.includes(n), n);
  for (const t of all) assert.ok(SHORTS[t.name] || t.sources.some(([k]) => k === 'yt_shorts'), t.name);
  assert.ok((Object.keys(SHORTS).length + all.flatMap((t) => t.sources).filter(([k]) => /^yt_(shorts|videos)$/.test(k)).length) + all.length * 2 <= 92);
  assert.ok(!/'/.test(Object.values(SHORTS).join()), 'they go into SQL');
});
