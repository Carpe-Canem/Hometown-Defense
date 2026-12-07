import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuery, slim, fetchStreets, fromOsmApi } from '../src/data/overpass.js';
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
// Four Overpass servers and no fallback, for the tests about moving from one server to the next.
const FOUR = {
  ...CONFIG,
  OVERPASS_ENDPOINTS: ['a', 'b', 'c', 'd'].map((n) => `https://${n}.example/api/interpreter`),
  OSM_API_URL: '',
};
const run = (fetch, extra = {}) => fetchStreets(f, { fetch, config: FOUR, ...extra });

// The fixture as the OpenStreetMap API would give it: nodes apart from ways,
// newest first, among things the game does not use.
const asOsmApi = (osm) => {
  const nodes = new Map();
  const ways = [];
  for (const { id, nodes: refs, geometry, tags } of osm.elements) {
    refs.forEach((ref, i) => nodes.set(ref, { type: 'node', id: ref, lat: geometry[i].lat, lon: geometry[i].lon, user: 'x' }));
    ways.push({ type: 'way', id, nodes: refs, tags, user: 'x' });
  }
  const far = [
    { type: 'node', id: 1, lat: 45.53, lon: -122.679 },
    { type: 'node', id: 2, lat: 45.531, lon: -122.679 },
    { type: 'node', id: 3, lat: 45.519, lon: -122.69 }, // west of the area
    { type: 'node', id: 4, lat: 45.519, lon: -122.67 }, // east of the area
  ];
  const extra = [
    { type: 'way', id: 5, nodes: [1, 2], tags: { highway: 'residential' } }, // wholly outside
    { type: 'way', id: 6, nodes: [1, 2], tags: { building: 'yes' } }, // wholly outside
    { type: 'way', id: 7, nodes: [3, 4], tags: { highway: 'footway' } }, // not a road kind
    { type: 'way', id: 8, nodes: [3, 4], tags: { waterway: 'river' } },
    { type: 'way', id: 9, nodes: [3, 99], tags: { highway: 'primary' } }, // a point is missing
    { type: 'relation', id: 10, members: [], tags: { building: 'yes' } },
  ];
  return { version: '0.6', elements: [...far, ...nodes.values(), ...extra, ...ways.reverse()] };
};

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
  assert.equal(ff.calls[0].url, FOUR.OVERPASS_ENDPOINTS[0]);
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
  const config = { ...FOUR, OVERPASS_TIMEOUT_MS: 20 };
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
  const config = { ...FOUR, OVERPASS_TIMEOUT_MS: 20 };
  const stuck = { status: 200, text: () => new Promise(() => {}) };
  const ff = seq(stuck, ok);
  assert.equal((await fetchStreets(f, { fetch: ff, config })).elements.length, 3);
});

test('an OpenStreetMap API answer is reshaped into the same streets and buildings', () => {
  const api = asOsmApi(portland.osm);
  assert.deepEqual(slim(fromOsmApi(api, f, CONFIG)), slim(portland.osm));
  assert.deepEqual(
    generateLevel(slim(fromOsmApi(api, f, CONFIG)), portland.center, { x: 0, y: 0 }, CONFIG),
    generateLevel(portland.osm, portland.center, { x: 0, y: 0 }, CONFIG),
  );
});

test('a street that crosses the area with no point inside it is kept', () => {
  const api = {
    elements: [
      { type: 'node', id: 3, lat: 45.519, lon: -122.69 },
      { type: 'node', id: 4, lat: 45.519, lon: -122.67 },
      { type: 'node', id: 5, lat: 45.53, lon: -122.69 },
      { type: 'way', id: 20, nodes: [3, 4], tags: { highway: 'primary', name: 'Through' } },
      { type: 'way', id: 21, nodes: [3, 5], tags: { highway: 'primary' } }, // passes west of the area
    ],
  };
  assert.deepEqual(slim(fromOsmApi(api, f, CONFIG)).elements, [
    {
      type: 'way', id: 20, nodes: [3, 4],
      geometry: [{ lat: 45.519, lon: -122.69 }, { lat: 45.519, lon: -122.67 }],
      tags: { highway: 'primary' },
    },
  ]);
});

test('the OpenStreetMap API is asked when no Overpass server answers', async () => {
  const servers = CONFIG.OVERPASS_ENDPOINTS.length;
  assert.ok(servers > 0 && CONFIG.OSM_API_URL);
  const body = JSON.stringify(asOsmApi(portland.osm));
  const ff = seq(...CONFIG.OVERPASS_ENDPOINTS.map(() => answer(502, 'busy')), answer(200, body));
  const r = await fetchStreets(f, { fetch: ff, config: CONFIG });
  assert.deepEqual(r, slim(portland.osm));
  assert.equal(ff.calls.length, servers + 1);
  const last = ff.calls[servers];
  assert.equal(last.init.method, 'GET');
  assert.equal(last.init.body, undefined);
  const m = last.url.match(/^https:\/\/api\.openstreetmap\.org\/api\/0\.6\/map\.json\?bbox=(-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)$/);
  assert.ok(m, last.url);
  const [west, south, east, north] = m.slice(1).map(Number);
  // 100 m wider than the play area on every side: west, south, east, north.
  const a = f.toWorld(south, west);
  const b = f.toWorld(north, east);
  for (const [got, want] of [[a.x, -400], [a.y, 400], [b.x, 400], [b.y, -400]]) assert.ok(Math.abs(got - want) < 0.2, `${got} ${want}`);
});

test('the OpenStreetMap API is not asked when an Overpass server answers', async () => {
  const ff = seq(answer(502, 'busy'), ok);
  assert.equal((await fetchStreets(f, { fetch: ff, config: CONFIG })).elements.length, 3);
  assert.equal(ff.calls.length, 2);
  assert.ok(ff.calls.every((c) => CONFIG.OVERPASS_ENDPOINTS.includes(c.url)));
});

test('when the OpenStreetMap API fails too the error says so', async () => {
  const n = CONFIG.OVERPASS_ENDPOINTS.length + 1;
  const ff = seq(...Array.from({ length: n }, () => answer(509, 'slow down')));
  await assert.rejects(fetchStreets(f, { fetch: ff, config: CONFIG }), (e) => e.code === 'MAP_DATA_UNAVAILABLE'
    && e.message.includes('api.openstreetmap.org'));
  assert.equal(ff.calls.length, n);
});

test('cancelling during the OpenStreetMap API request stops it', async () => {
  const ac = new AbortController();
  const config = { ...CONFIG, OVERPASS_ENDPOINTS: [] };
  const hang = () => {
    setImmediate(() => ac.abort());
    return new Promise(() => {});
  };
  await assert.rejects(fetchStreets(f, { fetch: hang, config, signal: ac.signal }), (e) => e.name === 'AbortError');
});
