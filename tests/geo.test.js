import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFrame } from '../src/geo.js';
import { near } from './helpers/assert.js';

const f = makeFrame({ lat: 45.5190, lon: -122.6790 }, 600);

test('world metres: origin at center, x east, y south', () => {
  near(f.toWorld(45.5190, -122.6790), { x: 0, y: 0 }, 1e-6);
  near(f.toWorld(45.5190 + 300 / 111319.49, -122.6790).y, -300, 0.3);
  near(f.toWorld(45.5190, -122.6790 + 0.001).x, 78.0, 0.3);
});

test('toLatLon is the inverse of toWorld', () => {
  const ll = f.toLatLon(120, -45);
  near(f.toWorld(ll.lat, ll.lon), { x: 120, y: -45 }, 1e-6);
});

test('picture bounding box matches the live service values', () => {
  // values confirmed against the live service on 2026-12-07
  [-13656991.97, 5703172.69, -13656135.65, 5704029.01].forEach((v, i) => near(f.bbox3857[i], v, 0.02));
});

test('world to picture pixels', () => {
  near(f.worldToPicture(-300, -300, 1536), { px: 0, py: 0 }, 1e-6);
  near(f.worldToPicture(300, 300, 1536), { px: 1536, py: 1536 }, 1e-6);
});

test('picture address', () => {
  assert.match(f.pictureUrl(1536), /USGSNAIPImagery\/ImageServer\/exportImage\?bbox=.*&bboxSR=3857&imageSR=3857&size=1536,1536&format=jpg&f=image$/);
});
