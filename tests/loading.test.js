import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPlace } from '../src/ui/loading.js';
import { generateLevel } from '../src/levelgen/index.js';
import { makeFrame } from '../src/geo.js';
import { messageFor } from '../src/messages.js';
import { CONFIG } from '../src/config.js';
import { portland } from './helpers/fixtures.js';
import { mem } from './helpers/storage.js';

const place = { lat: 45.519, lon: -122.679 };
const okFetch = () => {
  const fn = async () => {
    fn.count++;
    return { status: 200, text: async () => JSON.stringify(portland.osm) };
  };
  fn.count = 0;
  return fn;
};
const noPic = async () => ({ image: null, reason: 'NO_COVERAGE' });
const load = (at, extra) => loadPlace(at, { storage: mem(), config: CONFIG, loadPicture: noPic, ...extra });

test('a place is fetched once and then comes from the device', async () => {
  const storage = mem();
  const fetch = okFetch();
  const r = await load(place, { fetch, storage });
  assert.equal(fetch.count, 1);
  assert.deepEqual(r.center, place);
  assert.equal(r.picture, null);
  assert.equal(r.notice, messageFor('NO_COVERAGE'));
  assert.ok(!generateLevel(r.osm, r.center, { x: 0, y: 0 }, CONFIG).error);
  const again = await load(place, { fetch, storage });
  assert.equal(fetch.count, 1);
  assert.deepEqual(again.osm, r.osm);
  await load({ lat: 45.5190004, lon: -122.6790004 }, { fetch, storage }); // same rounded place
  assert.equal(fetch.count, 1);
  assert.ok(storage.getItem(CONFIG.STORAGE_KEYS.places));
});

test('only the most recent places are kept', async () => {
  const storage = mem();
  const fetch = okFetch();
  for (let i = 0; i <= CONFIG.CACHE_MAX_PLACES; i++) await load({ lat: 40 + i, lon: -100 }, { fetch, storage });
  assert.equal(JSON.parse(storage.getItem(CONFIG.STORAGE_KEYS.places)).length, CONFIG.CACHE_MAX_PLACES);
});

test('storage that refuses writes does not stop the load', async () => {
  const storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  const r = await load(place, { fetch: okFetch(), storage });
  assert.ok(r.osm.elements.length);
});

test('a picture that loads gives its address and no notice', async () => {
  const urls = [];
  const r = await load(place, {
    fetch: okFetch(),
    loadPicture: async (url) => { urls.push(url); return { image: {}, reason: null }; },
  });
  const url = makeFrame(place, CONFIG.AREA_SIZE).pictureUrl(CONFIG.PICTURE_PX);
  assert.deepEqual(urls, [url]);
  assert.equal(r.picture, url);
  assert.equal(r.notice, '');
});

test('the picture is asked for while the streets are still on their way, and progress is told', async () => {
  const order = [];
  const steps = [];
  await load(place, {
    fetch: async () => {
      await new Promise((resolve) => setImmediate(resolve));
      order.push('streets answered');
      return { status: 200, text: async () => JSON.stringify(portland.osm) };
    },
    loadPicture: async () => { order.push('picture asked'); return { image: null, reason: 'PICTURE_FAILED' }; },
    onProgress: (text) => steps.push(text),
  });
  assert.deepEqual(order, ['picture asked', 'streets answered']);
  assert.deepEqual(steps, ['Getting the streets…', 'Getting the satellite picture…']);
});

test('no map-data server rejects, and stops the picture', async () => {
  let pictureSignal;
  await assert.rejects(load({ lat: 40, lon: -100 }, {
    fetch: async () => { throw new Error('net'); },
    loadPicture: (url, { signal }) => { pictureSignal = signal; return new Promise(() => {}); },
  }), (e) => e.code === 'MAP_DATA_UNAVAILABLE');
  assert.equal(pictureSignal.aborted, true);
});

test('a cancelled load rejects with AbortError', async () => {
  const before = new AbortController();
  before.abort();
  const fetch = okFetch();
  await assert.rejects(load({ lat: 41, lon: -100 }, { fetch, signal: before.signal }), (e) => e.name === 'AbortError');
  assert.equal(fetch.count, 0);

  // cancelled while the picture is still loading, with the streets already in
  const during = new AbortController();
  await assert.rejects(load({ lat: 42, lon: -100 }, {
    fetch: okFetch(),
    signal: during.signal,
    loadPicture: () => { setImmediate(() => during.abort()); return new Promise(() => {}); },
  }), (e) => e.name === 'AbortError');

  // cancelled after the picture finished but before the result is handed over
  const late = new AbortController();
  await assert.rejects(load({ lat: 43, lon: -100 }, {
    fetch: okFetch(),
    signal: late.signal,
    loadPicture: async () => { late.abort(); return { image: {}, reason: null }; },
  }), (e) => e.name === 'AbortError');
});

test('a picture that never arrives is given up on', async () => {
  const config = { ...CONFIG, PICTURE_TIMEOUT_MS: 20 };
  let pictureSignal;
  const r = await loadPlace(place, {
    fetch: okFetch(), storage: mem(), config,
    loadPicture: (url, { signal }) => { pictureSignal = signal; return new Promise(() => {}); },
  });
  assert.equal(r.picture, null);
  assert.equal(r.notice, messageFor('PICTURE_FAILED'));
  assert.equal(pictureSignal.aborted, true);
});

test('the picture limit does not stop slow streets', async () => {
  const config = { ...CONFIG, PICTURE_TIMEOUT_MS: 20 };
  const slow = async () => {
    await new Promise((resolve) => { setTimeout(resolve, 60); });
    return { status: 200, text: async () => JSON.stringify(portland.osm) };
  };
  const r = await loadPlace(place, { fetch: slow, storage: mem(), config, loadPicture: () => new Promise(() => {}) });
  assert.ok(r.osm.elements.length > 0);
  assert.equal(r.picture, null);
  assert.equal(r.notice, messageFor('PICTURE_FAILED'));
});

test('an empty answer is not kept on the device', async () => {
  const storage = mem();
  const empty = () => { const fn = async () => { fn.count++; return { status: 200, text: async () => '{"elements":[]}' }; }; fn.count = 0; return fn; };
  const fetch = empty();
  await load(place, { fetch, storage });
  await load(place, { fetch, storage });
  assert.equal(fetch.count, 2);
});

test('the picture limit leaves no timer behind, however the load ends', async () => {
  const pending = new Set();
  const timers = {
    setTimer: (fn, ms) => { const id = { fn, ms }; pending.add(id); return id; },
    clearTimer: (id) => pending.delete(id),
  };
  await load(place, { fetch: okFetch(), ...timers });
  assert.equal(pending.size, 0);
  await assert.rejects(load({ lat: 40, lon: -100 }, {
    fetch: async () => { throw new Error('net'); }, loadPicture: () => new Promise(() => {}), ...timers,
  }));
  assert.equal(pending.size, 0);
  const cancelled = new AbortController();
  await assert.rejects(load({ lat: 41, lon: -100 }, {
    fetch: okFetch(), signal: cancelled.signal,
    loadPicture: () => { setImmediate(() => cancelled.abort()); return new Promise(() => {}); }, ...timers,
  }));
  assert.equal(pending.size, 0);
});
