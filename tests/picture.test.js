import test from 'node:test';
import assert from 'node:assert/strict';
import { isBlank, loadPicture } from '../src/data/picture.js';
import { CONFIG } from '../src/config.js';

const dark = new Uint8ClampedArray([0, 0, 0, 255]);
const lit = new Uint8ClampedArray([90, 80, 70, 255]);

test('a picture is blank when every color channel is near black', () => {
  assert.equal(isBlank(new Uint8ClampedArray([0, 0, 0, 255, 3, 8, 1, 255]), CONFIG), true);
  assert.equal(isBlank(new Uint8ClampedArray([0, 0, 0, 255, 3, 9, 1, 255]), CONFIG), false);
  assert.equal(isBlank(new Uint8ClampedArray([0, 0, 0, 0]), CONFIG), true); // alpha is ignored
});

// Stands in for the browser: `images` are what successive loads give.
function fake(images, pixels = lit) {
  const urls = [];
  return {
    urls,
    options: {
      load: async (url) => { urls.push(url); return images[urls.length - 1] ?? null; },
      sample: () => pixels,
    },
  };
}

test('a picture that loads is returned', async () => {
  const image = {};
  const x = fake([image]);
  assert.deepEqual(await loadPicture('u', x.options), { image, reason: null });
  assert.deepEqual(x.urls, ['u']);
});

test('a failed load is retried once', async () => {
  const image = {};
  let x = fake([null, image]);
  assert.deepEqual(await loadPicture('u', x.options), { image, reason: null });
  assert.equal(x.urls.length, 2);
  x = fake([null, null, image]);
  assert.deepEqual(await loadPicture('u', x.options), { image: null, reason: 'PICTURE_FAILED' });
  assert.equal(x.urls.length, 2);
});

test('a black picture means no coverage', async () => {
  const x = fake([{}], dark);
  assert.deepEqual(await loadPicture('u', x.options), { image: null, reason: 'NO_COVERAGE' });
  assert.equal(x.urls.length, 1);
});

test('a cancelled load rejects and is not retried', async () => {
  const ac = new AbortController();
  const urls = [];
  const load = async (url) => { urls.push(url); ac.abort(); return null; };
  await assert.rejects(loadPicture('u', { signal: ac.signal, load }), (e) => e.name === 'AbortError');
  assert.equal(urls.length, 1);
  await assert.rejects(loadPicture('u', { signal: ac.signal, load }), (e) => e.name === 'AbortError');
  assert.equal(urls.length, 1);
});
