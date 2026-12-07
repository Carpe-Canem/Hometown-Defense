import test from 'node:test';
import assert from 'node:assert/strict';
import { seedFromCenter, planWaves } from '../src/levelgen/balance.js';
import { CONFIG } from '../src/config.js';

const lane = (length, id = 0) => ({ id, length });
const four = () => [0, 1, 2, 3].map((id) => lane(600, id));
const total = (w) => w.groups.reduce((a, g) => a + g.count, 0);
const ofType = (w, type) => w.groups.filter((g) => g.type === type).reduce((a, g) => a + g.count, 0);

test('seed comes from the place, rounded to five decimals', () => {
  assert.equal(seedFromCenter(45.519, -122.679), seedFromCenter(45.5190004, -122.6790004));
  assert.notEqual(seedFromCenter(45.519, -122.679), seedFromCenter(45.52, -122.679));
  const seed = seedFromCenter(45.519, -122.679);
  assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32);
});

test('scale is clamped and wave sizes follow it', () => {
  const small = planWaves([lane(150)], 8, 1, CONFIG);
  const big = planWaves(four(), 40, 1, CONFIG);
  assert.equal(small.scale, 0.5);
  assert.equal(big.scale, 2);
  assert.equal(small.waves.length, 10);
  assert.equal(total(small.waves[1]), 51);
  assert.equal(total(big.waves[9]), 550);
  assert.equal(ofType(big.waves[9], 'brute'), 10);
  assert.equal(ofType(big.waves[9], 'runner'), 81);
  assert.equal(small.startMoney, 150);
  assert.equal(small.baseHealth, 100);
});

test('brutes appear from wave four', () => {
  const small = planWaves([lane(150)], 8, 1, CONFIG);
  const big = planWaves(four(), 40, 1, CONFIG);
  assert.ok(!small.waves[2].groups.some((g) => g.type === 'brute'));
  assert.ok(big.waves[3].groups.some((g) => g.type === 'brute'));
});

test('lanes share a wave in proportion to length', () => {
  const plan = planWaves([lane(600, 0), lane(200, 1)], 20, 3, CONFIG);
  for (const wave of plan.waves) {
    const inLane = (id) => wave.groups.filter((g) => g.laneId === id).reduce((a, g) => a + g.count, 0);
    assert.equal(inLane(0) + inLane(1), total(wave));
    assert.ok(Math.abs(inLane(0) - total(wave) * 0.75) <= 2);
  }
});

test('group timing', () => {
  const wave = planWaves([lane(600)], 40, 1, CONFIG).waves[9];
  const group = (type) => wave.groups.find((g) => g.type === type);
  assert.equal(group('runner').startAt, 0);
  assert.equal(group('walker').startAt, 0);
  assert.equal(group('brute').startAt, 10);
  assert.ok(Math.abs(group('walker').count * group('walker').every - 20) < 1e-9);
  assert.ok(wave.groups.every((g) => g.every > 0 && g.startAt + (g.count - 1) * g.every < 20));
});

test('same inputs give the same plan', () => {
  assert.deepEqual(planWaves([lane(300)], 20, 7, CONFIG), planWaves([lane(300)], 20, 7, CONFIG));
});

test('wave totals are capped, walkers reduced first', () => {
  const plan = planWaves(four(), 40, 1, { ...CONFIG, MAX_ZOMBIES: 200 });
  assert.ok(plan.waves.every((w) => total(w) <= 200));
  assert.equal(total(plan.waves[9]), 200);
  assert.equal(ofType(plan.waves[9], 'runner'), 81);
  assert.equal(ofType(plan.waves[9], 'brute'), 10);
});
