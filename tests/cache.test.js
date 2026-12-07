import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCache } from '../src/data/cache.js';
import { mem } from './helpers/storage.js';

test('keeps the most recently used items', () => {
  const c = makeCache(mem(), 'k', 2);
  assert.equal(c.get('a'), null);
  assert.equal(c.put('a', { n: 1 }), true);
  c.put('b', { n: 2 });
  assert.deepEqual(c.get('a'), { n: 1 });
  c.put('c', { n: 3 }); // 'b' is now the least recently used
  assert.equal(c.get('b'), null);
  assert.deepEqual(c.get('a'), { n: 1 });
  assert.deepEqual(c.get('c'), { n: 3 });
  c.put('a', { n: 9 }); // replace, not duplicate
  assert.deepEqual(c.get('a'), { n: 9 });
});

test('storage that throws or holds rubbish does not crash', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  let c = makeCache(broken, 'k', 2);
  assert.equal(c.put('a', 1), false);
  assert.equal(c.get('a'), null);

  for (const rubbish of ['{not json', '{"a":1}', '[null,3]']) {
    const junk = mem();
    junk.setItem('k', rubbish);
    c = makeCache(junk, 'k', 2);
    assert.equal(c.get('a'), null, rubbish);
    assert.equal(c.put('a', 1), true, rubbish);
    assert.equal(c.get('a'), 1, rubbish);
  }
});

test('a write that fails for size drops the oldest item and tries again', () => {
  const m = new Map();
  const small = {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { if (v.length > 60) throw new Error('quota'); m.set(k, v); },
  };
  const c = makeCache(small, 'k', 5);
  c.put('a', 'x'.repeat(20));
  assert.equal(c.put('b', 'y'.repeat(20)), true);
  assert.equal(c.get('a'), null);
  assert.equal(c.get('b'), 'y'.repeat(20));
  assert.equal(c.put('huge', 'z'.repeat(100)), false); // nothing dropped for an item that can never fit
  assert.equal(c.get('b'), 'y'.repeat(20));
});
