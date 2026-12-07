import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFrame, pictureTileUrl } from '../src/geo.js';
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

test('a picker square of the aerial picture covers its map tile', () => {
  // The whole world as one 256-pixel tile.
  const whole = pictureTileUrl(0, 0, 0, 256);
  assert.match(whole, /USGSNAIPImagery\/ImageServer\/exportImage\?bbox=-20037508\.343,-20037508\.343,20037508\.343,20037508\.343&bboxSR=3857&imageSR=3857&size=256,256&format=jpgpng&f=image$/);
  // A 512-pixel square at zoom 18 holds the play-area center it was chosen for, and is 512 map pixels wide.
  const center = { lat: 40.472, lon: -79.913 };
  const zoom = 18;
  const worldPx = 256 * 2 ** zoom;
  const px = ((center.lon + 180) / 360) * worldPx;
  const py = ((1 - Math.asinh(Math.tan((center.lat * Math.PI) / 180)) / Math.PI) / 2) * worldPx;
  const url = pictureTileUrl(Math.floor(px / 512), Math.floor(py / 512), zoom, 512);
  const [west, south, east, north] = url.match(/bbox=([^&]+)/)[1].split(',').map(Number);
  const f = makeFrame(center, 600);
  const [x0, y0, x1, y1] = f.bbox3857;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  assert.ok(west <= mx && mx <= east && south <= my && my <= north);
  const metresPerPixel = (2 * Math.PI * 6378137) / worldPx;
  assert.ok(Math.abs((east - west) - 512 * metresPerPixel) < 0.01);
  assert.ok(Math.abs((north - south) - (east - west)) < 0.01);
  assert.match(url, /&size=512,512&format=jpgpng&f=image$/);
});
