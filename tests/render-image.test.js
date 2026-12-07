import test from 'node:test';
import assert from 'node:assert/strict';
import { loadImageWithin } from '../src/render/image.js';

function rig() {
  const images = [];
  const timers = new Map();
  let next = 0;
  return {
    images,
    timers,
    fire() {
      for (const [id, fn] of timers) {
        timers.delete(id);
        fn();
      }
    },
    options: {
      createImage: () => {
        images.push({});
        return images.at(-1);
      },
      setTimer: (fn) => {
        timers.set(++next, fn);
        return next;
      },
      clearTimer: (id) => timers.delete(id),
    },
  };
}

test('a picture that never answers is given up on, and its download stopped', async () => {
  const x = rig();
  const result = loadImageWithin('u', 20000, x.options);
  x.fire();
  assert.equal(await result, null);
  assert.equal(x.images[0].src, '');
  assert.equal(x.images[0].onload, null);
});

test('a picture that loads in time is returned and leaves no timer', async () => {
  const x = rig();
  const result = loadImageWithin('u', 20000, x.options);
  assert.equal(x.images[0].src, 'u');
  assert.equal(x.images[0].crossOrigin, 'anonymous');
  x.images[0].onload();
  assert.equal(await result, x.images[0]);
  assert.equal(x.timers.size, 0);
});

test('a picture that fails gives null and leaves no timer', async () => {
  const x = rig();
  const result = loadImageWithin('u', 20000, x.options);
  x.images[0].onerror();
  assert.equal(await result, null);
  assert.equal(x.timers.size, 0);
});
