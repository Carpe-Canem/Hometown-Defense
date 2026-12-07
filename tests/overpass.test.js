import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuery, slim, fetchStreets } from '../src/data/overpass.js';
import { makeFrame } from '../src/geo.js';
import { generateLevel } from '../src/levelgen/index.js';
import { CONFIG } from '../src/config.js';
import { portland } from './helpers/fixtures.js';

const f = makeFrame({ lat: 45.519, lon: -122.679 }, 600);
const answer = (status, body) => ({ status, text: async () => body });
const ok = answer(200, JSON.stringify({ elements: portland.osm.elements.slice(0, 3) }));
const seq = (...answers) => {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const a = answers[calls.length - 1];
    if (a instanceof Error) throw a;
    return a;
  };
  fn.calls = calls;
  return fn;
};
const run = (fetch, extra = {}) => fetchStreets(f, { fetch, config: CONFIG, ...extra });

test('the query covers the play area', () => {
  const q = buildQuery(f, CONFIG);
  assert.match(q, /^\[out:json\]\[timeout:25\];\(way\["highway"~"\^\(motorway\|/);
  assert.match(q, /way\["building"\]\(45\.5163\d\d,-122\.6828\d\d,45\.5216\d\d,-122\.6751\d\d\);\);out body geom;$/);
  assert.ok(q.includes(`^(${Object.keys(CONFIG.ROAD).join('|')})$`));
});

test('slimming keeps what level generation needs', () => {
  const s = slim(portland.osm);
  assert.equal(s.elements.length, portland.osm.elements.length);
  assert.ok(s.elements.every((e) => Object.keys(e).sort().join() === 'geometry,id,nodes,tags,type'
    && Object.keys(e.tags).every((k) => k === 'highway' || k === 'building')));
  assert.deepEqual(
    generateLevel(s, portland.center, { x: 0, y: 0 }, CONFIG),
    generateLevel(portland.osm, portland.center, { x: 0, y: 0 }, CONFIG),
  );
  assert.ok(JSON.stringify(s).length < JSON.stringify(portland.osm).length);
});

test('slimming drops what is not a street or a building way', () => {
  const geometry = [{ lat: 1, lon: 2, extra: true }];
  const s = slim({
    elements: [
      { type: 'node', id: 1, tags: { highway: 'crossing' } },
      { type: 'way', id: 2, tags: { waterway: 'river' }, nodes: [1], geometry },
      { type: 'way', id: 3, tags: { highway: 'service' }, nodes: [1] },
      { type: 'way', id: 4, tags: { building: 'yes', name: 'Hall' }, nodes: [1], geometry },
    ],
  });
  assert.deepEqual(s.elements, [
    { type: 'way', id: 4, nodes: [1], geometry: [{ lat: 1, lon: 2 }], tags: { building: 'yes' } },
  ]);
});

test('the first server that answers is used', async () => {
  const ff = seq(ok);
  const r = await run(ff);
  assert.equal(r.elements.length, 3);
  assert.equal(ff.calls.length, 1);
  assert.equal(ff.calls[0].url, CONFIG.OVERPASS_ENDPOINTS[0]);
  assert.equal(ff.calls[0].init.method, 'POST');
  assert.ok(ff.calls[0].init.body.startsWith('data=%5Bout%3Ajson%5D'));
  assert.equal(ff.calls[0].init.headers['Content-Type'], 'application/x-www-form-urlencoded');
});

test('each kind of unusable answer moves on to the next server', async () => {
  const ff = seq(
    answer(502, 'busy'),
    answer(200, '<html>error</html>'),
    answer(200, JSON.stringify({ remark: 'runtime error: Query timed out', elements: [] })),
    ok,
  );
  const r = await run(ff);
  assert.equal(ff.calls.length, 4);
  assert.equal(r.elements.length, 3);
  const ff2 = seq(answer(200, '{"version":0.6}'), answer(200, 'null'), ok);
  assert.equal((await run(ff2)).elements.length, 3);
  assert.equal(ff2.calls.length, 3);
});

test('an empty area is a valid answer', async () => {
  const ff = seq(answer(200, JSON.stringify({ elements: [] })));
  assert.deepEqual(await run(ff), { elements: [] });
  assert.equal(ff.calls.length, 1);
});

test('when every server fails the error says so', async () => {
  const ff = seq(new Error('net'), new Error('net'), new Error('net'), new Error('net'));
  await assert.rejects(run(ff), (e) => e.code === 'MAP_DATA_UNAVAILABLE');
  assert.equal(ff.calls.length, 4);
});

test('an already cancelled request asks no server', async () => {
  const ac = new AbortController();
  ac.abort();
  const ff = seq(ok, ok);
  await assert.rejects(run(ff, { signal: ac.signal }), (e) => e.name === 'AbortError');
  assert.equal(ff.calls.length, 0);
});

test('cancelling during a request stops it and tries no further server', async () => {
  const ac = new AbortController();
  const calls = [];
  const hang = (url, init) => {
    calls.push(init);
    setImmediate(() => ac.abort());
    return new Promise(() => {}); // ignores its signal
  };
  await assert.rejects(run(hang, { signal: ac.signal }), (e) => e.name === 'AbortError');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].signal.aborted, true);
});

test('a slow server is abandoned for the next one', async () => {
  const config = { ...CONFIG, OVERPASS_TIMEOUT_MS: 20 };
  const calls = [];
  const fetch = (url, init) => {
    calls.push(init);
    return calls.length === 1 ? new Promise(() => {}) : Promise.resolve(ok);
  };
  const r = await fetchStreets(f, { fetch, config });
  assert.equal(r.elements.length, 3);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].signal.aborted, true);
});

test('a server that answers but never finishes the body is abandoned', async () => {
  const config = { ...CONFIG, OVERPASS_TIMEOUT_MS: 20 };
  const stuck = { status: 200, text: () => new Promise(() => {}) };
  const ff = seq(stuck, ok);
  assert.equal((await fetchStreets(f, { fetch: ff, config })).elements.length, 3);
});
