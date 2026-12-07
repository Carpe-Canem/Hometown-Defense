import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel } from '../src/levelgen/index.js';
import { seedFromCenter } from '../src/levelgen/balance.js';
import { CONFIG } from '../src/config.js';
import { portland, plano } from './helpers/fixtures.js';

test('real places make levels', () => {
  for (const fx of [portland, plano]) {
    const L = generateLevel(fx.osm, fx.center, { x: 0, y: 0 }, CONFIG);
    assert.ok(!L.error);
    assert.ok(L.positions.length >= 8 && L.positions.length <= 40);
    assert.equal(L.waves.length, 10);
    assert.equal(L.seed, seedFromCenter(fx.center.lat, fx.center.lon));
    assert.deepEqual(L.center, fx.center);
    assert.equal(L.size, 600);
    assert.deepEqual(L.base, { x: 0, y: 0 });
    assert.ok(L.baseRoadPoint && L.lanes.length && L.buildings.length);
    assert.ok(L.startMoney > 0);
    assert.equal(L.baseHealth, 100);
  }
});

test('the same place gives the same level', () => {
  const make = () => generateLevel(portland.osm, portland.center, { x: 0, y: 0 }, CONFIG);
  assert.deepEqual(make(), make());
});

test('no streets', () => {
  assert.deepEqual(generateLevel({ elements: [] }, portland.center, { x: 0, y: 0 }, CONFIG), { error: 'NO_STREET_NEAR' });
});

test('a place with no building outlines still has positions', () => {
  const noBuildings = { elements: plano.osm.elements.filter((e) => !e.tags.building) };
  const L = generateLevel(noBuildings, plano.center, { x: 0, y: 0 }, CONFIG);
  assert.ok(L.positions.length >= 8);
  assert.ok(L.positions.every((p) => p.buildingId === null));
});
