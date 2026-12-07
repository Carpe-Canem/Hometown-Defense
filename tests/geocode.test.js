import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGeocoder } from '../src/data/geocode.js';
import { makeCache } from '../src/data/cache.js';
import { CONFIG } from '../src/config.js';
import { mem } from './helpers/storage.js';

const hit = {
  status: 200,
  json: async () => [{ lat: '45.5189876', lon: '-122.6750367', display_name: '97204, Downtown, Portland' }],
};
const none = { status: 200, json: async () => [] };

function setup(...answers) {
  const calls = [];
  const waits = [];
  let t = 0;
  const g = makeGeocoder({
    fetch: async (url) => {
      calls.push(url);
      const a = answers[calls.length - 1];
      if (a instanceof Error) throw a;
      return a;
    },
    cache: makeCache(mem(), 's', 20),
    now: () => t,
    wait: async (ms) => { waits.push(ms); t += ms; },
    config: CONFIG,
  });
  return { g, calls, waits, tick: (ms) => { t += ms; } };
}

test('a search asks once and is then remembered', async () => {
  const x = setup(hit);
  const found = { lat: 45.5189876, lon: -122.6750367, label: '97204, Downtown, Portland' };
  assert.deepEqual(await x.g.search('  97204 '), found);
  const u = new URL(x.calls[0]);
  assert.equal(u.origin + u.pathname, CONFIG.NOMINATIM_URL);
  assert.equal(u.searchParams.get('q'), '97204');
  assert.equal(u.searchParams.get('format'), 'jsonv2');
  assert.equal(u.searchParams.get('limit'), '1');
  assert.equal(u.searchParams.get('countrycodes'), 'us');
  assert.deepEqual(await x.g.search('97204'), found);
  assert.equal(x.calls.length, 1);
  assert.equal(await x.g.search('   '), null);
  assert.equal(x.calls.length, 1);
});

test('requests are spaced, and "nothing found" is remembered too', async () => {
  const x = setup(hit, none);
  await x.g.search('a');
  x.tick(300);
  assert.equal(await x.g.search('nowhere at all'), null);
  assert.deepEqual(x.waits, [700]);
  assert.equal(await x.g.search('Nowhere At All'), null);
  assert.equal(x.calls.length, 2);
});

test('searches started together are still spaced', async () => {
  const x = setup(hit, hit, hit);
  await Promise.all([x.g.search('a'), x.g.search('b'), x.g.search('c')]);
  assert.equal(x.calls.length, 3);
  assert.deepEqual(x.waits, [1000, 1000]);
});

test('a failure is reported and not remembered', async () => {
  let x = setup(new Error('net'), hit);
  await assert.rejects(x.g.search('b'), (e) => e.code === 'SEARCH_UNAVAILABLE');
  x.tick(5000);
  assert.ok(await x.g.search('b'));
  for (const bad of [
    { status: 429, json: async () => ({}) },
    { status: 200, json: async () => ({ error: 'blocked' }) },
    { status: 200, json: async () => { throw new SyntaxError('not JSON'); } },
    { status: 200, json: async () => [{ display_name: 'no position' }] },
  ]) {
    x = setup(bad, hit);
    await assert.rejects(x.g.search('c'), (e) => e.code === 'SEARCH_UNAVAILABLE');
    x.tick(5000);
    assert.ok(await x.g.search('c'));
  }
});
