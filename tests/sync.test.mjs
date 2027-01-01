import test from 'node:test'; import assert from 'node:assert/strict'; import { plan } from '../js/sync.js';
test('newest copy wins, deletions travel, nothing moves twice', () => {
  const p = plan({ a: 5, b: 3, c: 9, d: -8, e: -4, f: 2, g: -7 }, { a: 5, b: 6, c: 7, d: 6, e: 5, f: -3, h: 1, i: -9 });
  assert.deepEqual({ ...p, pull: p.pull.sort() }, { pull: ['b', 'e', 'h'], push: ['c'], drop: ['f', 'i'], bury: ['d'] });
});
