import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCamera, makeStepper, makeFrameMeter } from '../src/render/camera.js';
import { CONFIG } from '../src/config.js';
import { near } from './helpers/assert.js';

test('fit shows the whole area and screen/world round-trips', () => {
  const c = makeCamera(390, 844, 600);
  c.fit();
  near(c.ppm, 390 / 600, 1e-9);
  const { sx, sy } = c.worldToScreen(120, -45);
  near(c.screenToWorld(sx, sy), { x: 120, y: -45 }, 1e-6);
});

test('zoom is capped and holds the point under the finger', () => {
  const c = makeCamera(390, 844, 600);
  c.zoomAt(1000, 195, 422);
  assert.equal(c.ppm, 40);
  const w = c.screenToWorld(100, 100);
  c.zoomAt(0.5, 100, 100);
  near(c.screenToWorld(100, 100), w, 1e-6);
  c.zoomAt(1e-9, 0, 0);
  near(c.ppm, 390 / 600, 1e-9);
});

test('panning follows the finger and never leaves the play area', () => {
  const c = makeCamera(390, 844, 600);
  c.zoomAt(10, 195, 422);
  const before = c.screenToWorld(200, 300);
  c.panBy(13, -26);
  near(c.screenToWorld(213, 274), before, 1e-6);
  c.panBy(1e6, 1e6);
  assert.ok(c.screenToWorld(0, 0).x >= -300 - 1e-6 && c.screenToWorld(0, 0).y >= -300 - 1e-6);
  c.panBy(-1e6, -1e6);
  assert.ok(c.screenToWorld(390, 844).x <= 300 + 1e-6 && c.screenToWorld(390, 844).y <= 300 + 1e-6);
});

test('an axis larger than the area stays centered', () => {
  const c = makeCamera(390, 844, 600);
  c.panBy(500, 500);
  assert.equal(c.x, 0);
  assert.equal(c.y, 0);
});

test('resize keeps the zoom within the new limits', () => {
  const c = makeCamera(390, 844, 600);
  c.resize(844, 390);
  near(c.ppm, 390 / 600, 1e-9);
  c.resize(1200, 900);
  near(c.ppm, 900 / 600, 1e-9);
  near(c.worldToScreen(0, 0), { sx: 600, sy: 450 }, 1e-6);
});

const run = (frames, ms, speed) => {
  const st = makeStepper(CONFIG);
  let sum = 0;
  for (let k = 0; k < frames; k++) sum += st.advance(ms, speed);
  return sum;
};

test('one second of frames is one second of game, at any refresh rate', () => {
  assert.ok([59, 60].includes(run(60, 1000 / 60, 1)));
  assert.ok([59, 60].includes(run(120, 1000 / 120, 1)));
  assert.ok([119, 120].includes(run(60, 1000 / 60, 2)));
});

test('returning to a background tab does not fast-forward', () => {
  const st = makeStepper(CONFIG);
  assert.equal(st.advance(5 * 60 * 1000, 1), 5);
  assert.ok(st.advance(1000 / 60, 1) <= 1);
  assert.equal(makeStepper(CONFIG).advance(5 * 60 * 1000, 2), 10);
});

test('frame meter: average and slowest 1% over the last five seconds', () => {
  const meter = makeFrameMeter(5000);
  assert.deepEqual(meter.stats(), { fps: 0, low: 0, frames: 0 });
  for (let k = 0; k < 198; k++) meter.add(10);
  meter.add(40);
  meter.add(60);
  const s = meter.stats();
  assert.equal(s.frames, 200);
  near(s.fps, 200 / 2.08, 1e-9);
  near(s.low, 1000 / 50, 1e-9); // mean of the two slowest frames
  for (let k = 0; k < 500; k++) meter.add(10);
  near(meter.stats(), { fps: 100, low: 100, frames: 500 }, 1e-9);
  meter.reset();
  assert.equal(meter.stats().frames, 0);
});

test('cover fills the view and centers on a point', () => {
  const c = makeCamera(390, 844, 600);
  c.cover(0, 0);
  near(c.ppm, 844 / 600, 1e-9);
  near({ x: c.x, y: c.y }, { x: 0, y: 0 }, 1e-9);
  c.cover(290, -290); // near a corner: held inside the area
  const half = 390 / (844 / 600) / 2;
  near({ x: c.x, y: c.y }, { x: 300 - half, y: 0 }, 1e-6); // the tall axis shows the whole area, so it stays centered
  const wide = makeCamera(844, 390, 600);
  wide.cover(0, 100);
  near(wide.ppm, 844 / 600, 1e-9);
  near(wide.y, 100, 1e-6);
});
