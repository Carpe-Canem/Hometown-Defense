import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPositions, buildingOutlines } from '../src/levelgen/positions.js';
import { buildLanes } from '../src/levelgen/lanes.js';
import { buildNetwork } from '../src/levelgen/network.js';
import { makeFrame } from '../src/geo.js';
import { CONFIG } from '../src/config.js';
import { way } from './helpers/osm.js';
import { near } from './helpers/assert.js';

const f = makeFrame({ lat: 45.519, lon: -122.679 }, 600);
const street = way(1, { highway: 'residential' }, [[-400, 0], [0, 0]], f);
const b = (id, cx, cy, half = 5) => way(id, { building: 'yes' },
  [[cx - half, cy - half], [cx + half, cy - half], [cx + half, cy + half], [cx - half, cy + half], [cx - half, cy - half]], f);

const build = (buildings) => {
  const osm = { elements: [street, ...buildings] };
  const network = buildNetwork(osm, f, CONFIG);
  const { lanes } = buildLanes(network, { x: 0, y: 0 }, CONFIG);
  return buildPositions(osm, f, network, lanes, CONFIG);
};

test('positions come from spaced buildings in range; damage list only near lanes', () => {
  const r = build([b(10, -100, 20), b(11, -100, 26), b(12, -100, 200), b(13, -100, 60)]);
  assert.deepEqual(r.positions.filter((p) => p.buildingId).map((p) => p.buildingId), [10, 13]);
  assert.deepEqual(r.buildings.map((x) => x.id).sort(), [10, 11]);
  const ten = r.buildings.find((x) => x.id === 10);
  near(ten, { cx: -100, cy: 20, laneDist: 20, laneS: 200 }, 0.1);
  assert.equal(ten.laneId, 0);
  assert.equal(ten.outline.length, 4);
  r.positions.forEach((p, i) => assert.equal(p.id, i));
});

test('fallback positions beside the lane when there are no buildings', () => {
  const r = build([]);
  assert.equal(r.positions.length, 8);
  assert.ok(r.positions.every((p) => p.buildingId === null && Math.abs(p.y) >= 3.5 + 8 - 0.01));
  assert.ok(r.positions.some((p) => p.y > 0) && r.positions.some((p) => p.y < 0));
});

test('positions are capped', () => {
  const many = Array.from({ length: 80 }, (_, i) => b(100 + i, -290 + (i % 40) * 14, i < 40 ? 20 : -20));
  assert.equal(build(many).positions.length, 40);
});

test('odd buildings', () => {
  const r = build([way(20, { building: 'yes' }, [[-50, 10], [-40, 10]], f), b(21, 0, 0, 400), b(22, -100, 1, 1)]);
  assert.ok(!r.buildings.some((x) => x.id === 20));
  assert.ok(!r.positions.some((p) => p.buildingId === 21 || p.buildingId === 22));
  assert.ok(r.buildings.some((x) => x.id === 21));
});

test('all usable outlines are available for the plain map', () => {
  const outlines = buildingOutlines({ elements: [street, b(10, -100, 200), way(20, { building: 'yes' }, [[0, 0], [1, 1]], f)] }, f);
  assert.deepEqual(outlines.map((o) => o.id), [10]);
});
