import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNetwork } from '../src/levelgen/network.js';
import { makeFrame } from '../src/geo.js';
import { CONFIG } from '../src/config.js';
import { way } from './helpers/osm.js';
import { near } from './helpers/assert.js';
import { portland } from './helpers/fixtures.js';

const f = makeFrame({ lat: 45.519, lon: -122.679 }, 600);
const R = { highway: 'residential' };
const net = (...elements) => buildNetwork({ elements }, f, CONFIG);

test('a shared node id makes a junction', () => {
  const n = net(
    way(1, R, [[-50, 0, 'a'], [0, 0, 'j'], [50, 0, 'b']], f),
    way(2, R, [[0, -50, 'c'], [0, 0, 'j'], [0, 50, 'd']], f),
  );
  assert.equal(n.adj.get('j').length, 4);
});

test('a geometric crossing without a shared node does not join (a bridge)', () => {
  const n = net(way(1, R, [[-50, 0], [50, 0]], f), way(2, R, [[0, -50], [0, 50]], f));
  assert.equal(n.segs.length, 2);
  assert.equal(n.nodes.size, 4);
});

test('a street is clipped at the area edge', () => {
  const n = net(way(1, R, [[0, 0], [400, 0]], f));
  const e = [...n.nodes.values()].find((v) => v.edge);
  near(e, { x: 300, y: 0 }, 0.01);
  near(n.segs[0].len, 300, 0.01);
  assert.equal(n.nodes.size, 2);
});

test('a segment with both ends outside but crossing the area is kept', () => {
  const n = net(way(1, R, [[-400, 10], [400, 10]], f));
  assert.equal(n.segs.length, 1);
  near(n.segs[0].len, 600, 0.01);
  assert.equal([...n.nodes.values()].filter((v) => v.edge).length, 2);
});

test('footpaths are left out and wholly outside streets are dropped', () => {
  const n = net(way(1, { highway: 'footway' }, [[0, 0], [50, 0]], f), way(2, R, [[400, 0], [500, 0]], f));
  assert.equal(n.segs.length, 0);
  assert.equal(n.nodes.size, 0);
});

test('repeated nodes and missing geometry are tolerated', () => {
  const n = net(
    way(1, R, [[0, 0, 'a'], [0, 0, 'a'], [50, 0, 'b']], f),
    { type: 'way', id: 2, nodes: [1, 2], tags: R },
  );
  assert.equal(n.segs.length, 1);
  assert.ok(n.segs.every((s) => s.len > 0 && Number.isFinite(s.len)));
});

test('null geometry points and a single node way give no segments or NaN', () => {
  const gap = way(1, R, [[0, 0], [50, 0], [90, 0]], f);
  gap.geometry[1] = null;
  const n = net(gap, way(2, R, [[10, 10]], f));
  assert.equal(n.segs.length, 0);
});

test('real data', () => {
  const n = buildNetwork(portland.osm, makeFrame(portland.center, 600), CONFIG);
  assert.ok(n.segs.length > 100);
  assert.ok([...n.nodes.values()].filter((v) => v.edge).length >= 8);
  assert.ok([...n.nodes.values()].every((v) => Math.abs(v.x) <= 300.01 && Math.abs(v.y) <= 300.01));
});
