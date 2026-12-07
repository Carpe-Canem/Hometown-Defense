import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLanes, pointOnLane, distanceToLane } from '../src/levelgen/lanes.js';
import { buildNetwork } from '../src/levelgen/network.js';
import { makeFrame } from '../src/geo.js';
import { CONFIG } from '../src/config.js';
import { way } from './helpers/osm.js';
import { near } from './helpers/assert.js';
import { portland, plano } from './helpers/fixtures.js';

const f = makeFrame({ lat: 45.519, lon: -122.679 }, 600);
const R = { highway: 'residential' };
const net = (ways, tags = R) => buildNetwork({ elements: ways.map((pts, i) => way(i + 1, tags, pts, f)) }, f, CONFIG);

const plus = net([
  [[-400, 0], [0, 0, 'j']], [[0, 0, 'j'], [400, 0]],
  [[0, -400], [0, 0, 'j']], [[0, 0, 'j'], [0, 400]],
]);

const wellFormed = (l, base) => {
  near(l.points.at(-1), base, 1e-6);
  assert.equal(l.cum.length, l.points.length);
  assert.equal(l.kinds.length, l.points.length - 1);
  assert.ok(l.cum.every((c, i) => i === 0 || c > l.cum[i - 1]), 'no zero-length segments');
  near(l.cum.at(-1), l.length, 1e-9);
};

test('four arms to the edge give four lanes ending at the base', () => {
  const r = buildLanes(plus, { x: 5, y: 5 }, CONFIG);
  assert.equal(r.lanes.length, 4);
  r.lanes.forEach((l, i) => {
    assert.equal(l.id, i);
    near(l.length, 300, 6);
    wellFormed(l, r.baseRoadPoint);
  });
});

test('building lanes does not change the network', () => {
  const before = JSON.stringify([plus.segs, [...plus.adj], [...plus.nodes]]);
  buildLanes(plus, { x: 5, y: 5 }, CONFIG);
  assert.equal(JSON.stringify([plus.segs, [...plus.adj], [...plus.nodes]]), before);
});

test('a tap too far from a street is rejected', () => {
  assert.deepEqual(buildLanes(plus, { x: 150, y: 150 }, CONFIG), { error: 'NO_STREET_NEAR' });
});

test('streets that are too short are rejected', () => {
  assert.deepEqual(buildLanes(net([[[0, 0], [80, 0]]]), { x: 0, y: 0 }, CONFIG), { error: 'TOO_SHORT' });
});

test('an enclosed loop uses the farthest-point rule', () => {
  const r = buildLanes(net([
    [[-200, 0, 'a'], [200, 0, 'b']], [[200, 0, 'b'], [200, 200, 'c']],
    [[200, 200, 'c'], [-200, 200, 'd']], [[-200, 200, 'd'], [-200, 0, 'a']],
  ]), { x: -200, y: 0 }, CONFIG);
  assert.ok(r.lanes.length >= 1);
  assert.ok(r.lanes[0].length >= 550);
  r.lanes.forEach((l) => wellFormed(l, r.baseRoadPoint));
});

test('the faster road wins when distances are equal', () => {
  for (const side of [1, -1]) {
    const two = buildNetwork({ elements: [
      way(1, { highway: 'primary' }, [[-400, 0], [-200, 0, 'j']], f),
      way(2, { highway: 'primary' }, [[-200, 0, 'j'], [-100, 50 * side], [0, 0, 'k']], f),
      way(3, { highway: 'service' }, [[-200, 0, 'j'], [-100, -50 * side], [0, 0, 'k']], f),
    ] }, f, CONFIG);
    const r = buildLanes(two, { x: 0, y: 0 }, CONFIG);
    assert.equal(r.lanes.length, 1);
    assert.ok(r.lanes[0].kinds.every((k) => k === 'primary'));
  }
});

test('one-way tags do not block a route', () => {
  const r = buildLanes(net([[[-400, 0], [0, 0]]], { highway: 'residential', oneway: 'yes' }), { x: 0, y: 0 }, CONFIG);
  assert.equal(r.lanes.length, 1);
  const p = pointOnLane(r.lanes[0], 100);
  near(Math.hypot(p.nx, p.ny), 1, 1e-9);
  near(p, { x: -200, y: 0 }, 1e-6);
  assert.equal(p.kind, 'residential');
  near(distanceToLane(r.lanes[0], -150, 20).dist, 20, 1e-6);
  near(distanceToLane(r.lanes[0], -150, 20).s, 150, 1e-6);
});

test('pointOnLane clamps to the ends of the lane', () => {
  const r = buildLanes(net([[[-400, 0], [0, 0]]]), { x: 0, y: 0 }, CONFIG);
  near(pointOnLane(r.lanes[0], -5), { x: -300, y: 0 }, 1e-6);
  near(pointOnLane(r.lanes[0], 999), { x: 0, y: 0 }, 1e-6);
});

test('real data', () => {
  for (const fx of [portland, plano]) {
    const r = buildLanes(buildNetwork(fx.osm, makeFrame(fx.center, 600), CONFIG), { x: 0, y: 0 }, CONFIG);
    assert.ok(!r.error);
    assert.ok(r.lanes.length >= 1 && r.lanes.length <= 4);
    assert.ok(r.lanes.every((l) => l.length >= 150));
    r.lanes.forEach((l) => wellFormed(l, r.baseRoadPoint));
  }
});
