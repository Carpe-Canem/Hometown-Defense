import test from 'node:test';
import assert from 'node:assert/strict';
import { encodePlace, decodePlace, placeKey } from '../src/share.js';
import { CONFIG } from '../src/config.js';

test('a place round-trips through the address fragment', () => {
  assert.equal(encodePlace({ lat: 45.519, lon: -122.679 }, CONFIG), '#p=45.51900,-122.67900');
  assert.deepEqual(decodePlace('#p=45.51900,-122.67900', CONFIG), { lat: 45.519, lon: -122.679 });
  assert.deepEqual(
    decodePlace(encodePlace({ lat: 33.0500049, lon: -96.7500049 }, CONFIG), CONFIG),
    { lat: 33.05, lon: -96.75 },
  );
});

test('a broken or out-of-range place is ignored', () => {
  for (const bad of ['', '#', '#p=', '#p=abc', '#p=45.5', '#p=999,10', '#p=45,-181', '#p=45,10,3', '#x=45,10', '#p=NaN,NaN', '#p=1e3,5']) {
    assert.equal(decodePlace(bad, CONFIG), null, bad);
  }
});

test('places within rounding share a key', () => {
  assert.equal(placeKey({ lat: 45.5190004, lon: -122.6790004 }, CONFIG), '45.51900,-122.67900');
});
