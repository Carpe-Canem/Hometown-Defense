import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim/sim.js';
import { makeRng } from '../src/sim/rng.js';
import { makeGrid } from '../src/sim/grid.js';
import { pointOnLane } from '../src/levelgen/lanes.js';
import { CONFIG } from '../src/config.js';
import { level, straightLane } from './helpers/level.js';
import { near } from './helpers/assert.js';

const L = level({ lanes: [straightLane(300, 'residential')] });
const steps = (sim, n) => { for (let k = 0; k < n; k++) sim.step(); };

test('movement and sideways spread', () => {
  const sim = createSim(L, CONFIG);
  const i = sim.spawn('walker', 0);
  steps(sim, 60);
  near(sim.state.z.s[i], sim.state.z.speed[i], 1e-3);
  assert.ok(sim.state.z.speed[i] >= 5 * 0.85 - 1e-6 && sim.state.z.speed[i] <= 5 * 1.15 + 1e-6);
  assert.ok(Math.abs(sim.state.z.y[i]) <= 3.5 + 1e-6);
});

test('position matches pointOnLane around a bend, and road class changes speed and width', () => {
  const bent = {
    id: 0,
    points: [{ x: -100, y: -100 }, { x: -100, y: 0 }, { x: 0, y: 0 }],
    cum: [0, 100, 200],
    length: 200,
    kinds: ['primary', 'service'],
  };
  const sim = createSim(level({ lanes: [bent] }), CONFIG);
  const i = sim.spawn('runner', 0, 99.9);
  const check = () => {
    const { z } = sim.state;
    const p = pointOnLane(bent, z.s[i]);
    const off = z.u[i] * CONFIG.ROAD[p.kind].halfWidth;
    near({ x: z.x[i], y: z.y[i] }, { x: p.x + p.nx * off, y: p.y + p.ny * off }, 1e-3);
  };
  check();
  const start = sim.state.z.s[i];
  sim.step();
  near(sim.state.z.s[i] - start, sim.state.z.speed[i] * 1.3 / 60, 1e-4);
  steps(sim, 10);
  const after = sim.state.z.s[i];
  sim.step();
  near(sim.state.z.s[i] - after, sim.state.z.speed[i] * 0.85 / 60, 1e-4);
  check();
});

test('reaching the base', () => {
  const sim = createSim(L, CONFIG);
  sim.spawn('brute', 0, 299.99);
  steps(sim, 2);
  assert.equal(sim.state.baseHealth, 90);
  assert.equal(sim.state.aliveCount, 0);
  assert.equal(sim.state.money, 300);
  assert.ok(sim.drainEvents().some((e) => e.kind === 'baseHit' && e.amount === 10));
  assert.deepEqual(sim.drainEvents(), []);
});

test('dead slots are reused', () => {
  const sim = createSim(L, CONFIG);
  const first = sim.spawn('walker', 0, 299.99);
  sim.step();
  assert.equal(sim.state.z.alive[first], 0);
  assert.equal(sim.spawn('walker', 0), first);
  assert.equal(sim.state.z.n, 1);
});

test('spawn refuses beyond capacity', () => {
  const sim = createSim(L, { ...CONFIG, ZOMBIE_CAPACITY: 3 });
  for (let k = 0; k < 3; k++) sim.spawn('walker', 0);
  assert.equal(sim.spawn('walker', 0), -1);
  assert.equal(sim.state.aliveCount, 3);
});

test('loss freezes the game', () => {
  const sim = createSim(L, CONFIG);
  for (let k = 0; k < 10; k++) sim.spawn('brute', 0, 299.99);
  steps(sim, 2);
  assert.equal(sim.state.result, 'lost');
  const frozen = sim.state.step;
  sim.step();
  assert.equal(sim.state.step, frozen);
  assert.equal(sim.startNextWave(), false);
});

test('one wave at a time', () => {
  const sim = createSim(L, CONFIG);
  assert.equal(sim.state.wave, 0);
  assert.equal(sim.startNextWave(), true);
  assert.equal(sim.startNextWave(), false);
  assert.equal(sim.state.wave, 1);
  assert.equal(sim.state.waveActive, true);
});

test('a wave spawns on schedule', () => {
  const sim = createSim(L, CONFIG);
  sim.startNextWave();
  sim.step();
  assert.equal(sim.state.aliveCount, 1);
  steps(sim, 60);
  assert.equal(sim.state.aliveCount, 4); // walkers at 0, 0.5, 1 s and a runner at 1 s
  steps(sim, 120);
  assert.equal(sim.state.aliveCount, 7);
});

test('clearing waves pays a bonus; clearing the last one wins', () => {
  const quick = level({ waves: [0, 1].map(() => ({ groups: [{ laneId: 0, type: 'walker', count: 1, startAt: 0, every: 1 }] })) });
  const sim = createSim({ ...quick, lanes: [straightLane(1, 'residential')] }, CONFIG);
  sim.startNextWave();
  steps(sim, 60);
  assert.equal(sim.state.waveActive, false);
  assert.equal(sim.state.money, 400);
  assert.equal(sim.state.result, null);
  assert.ok(sim.drainEvents().some((e) => e.kind === 'waveCleared' && e.wave === 1));
  assert.equal(sim.startNextWave(), true);
  steps(sim, 60);
  assert.equal(sim.state.result, 'won');
  assert.equal(sim.state.money, 500);
  assert.equal(sim.startNextWave(), false);
});

test('determinism', () => {
  const run = () => {
    const s = createSim(L, CONFIG);
    s.startNextWave();
    steps(s, 1200);
    return [s.state.aliveCount, s.state.baseHealth, Array.from(s.state.z.s.slice(0, 20)), Array.from(s.state.z.x.slice(0, 20))];
  };
  assert.deepEqual(run(), run());
});

test('passing zombies damage buildings', () => {
  const LB = level({ buildings: [{ id: 5, laneId: 0, laneS: 100, laneDist: 15 }] });
  const sim = createSim(LB, CONFIG);
  for (let k = 0; k < 25; k++) sim.spawn('walker', 0, 99.99);
  steps(sim, 5);
  assert.equal(sim.state.buildingExposure[0], 25);
  assert.equal(sim.state.buildingStage[0], 1);
  assert.ok(sim.drainEvents().some((e) => e.kind === 'stage' && e.buildingId === 5 && e.stage === 1));
  for (let k = 0; k < 45; k++) sim.spawn('brute', 0, 99.99);
  steps(sim, 5);
  assert.equal(sim.state.buildingStage[0], 3);
});

test('grid finds only what is near', () => {
  const g = makeGrid(600, 20);
  g.insert(7, 10, 10);
  g.insert(8, 200, 200);
  g.insert(9, 18, 18); // same cell as the query, outside the radius
  const out = [];
  assert.equal(g.query(12, 12, 5, out), 1);
  assert.equal(out[0], 7);
  g.insert(10, -305, 305); // just outside the area
  assert.equal(g.query(-300, 300, 10, out), 1);
  assert.equal(out[0], 10);
  g.clear();
  assert.equal(g.query(12, 12, 500, out), 0);
});

test('rng is seeded', () => {
  assert.deepEqual([makeRng(42).next(), makeRng(42).int(10)], [makeRng(42).next(), makeRng(42).int(10)]);
  const r = makeRng(7);
  for (let k = 0; k < 1000; k++) {
    const v = r.next();
    assert.ok(v >= 0 && v < 1);
    const n = r.int(5);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 5);
  }
});

test('the next wave can be called once the current one has arrived', () => {
  const sim = createSim(L, CONFIG);
  assert.equal(sim.canStartNextWave(), true);
  sim.startNextWave();
  steps(sim, 60); // still arriving
  assert.equal(sim.canStartNextWave(), false);
  assert.equal(sim.startNextWave(), false);
  steps(sim, 120); // all 7 have arrived, none has reached the base
  assert.equal(sim.state.aliveCount, 7);
  assert.equal(sim.canStartNextWave(), true);
  sim.drainEvents();
  assert.equal(sim.startNextWave(), true);
  assert.equal(sim.state.wave, 2);
  assert.equal(sim.state.wavesCleared, 1);
  assert.equal(sim.state.money, 300 + CONFIG.WAVE_BONUS);
  assert.deepEqual(sim.drainEvents().filter((e) => e.kind === 'waveCleared'), [{ kind: 'waveCleared', wave: 1, early: true }]);
});

// Review Focus 3
test('an early wave is refused when it would pass the horde limit', () => {
  const config = { ...CONFIG, MAX_ZOMBIES: 13 }; // 7 alive + 7 more = 14
  const sim = createSim(L, config);
  sim.startNextWave();
  steps(sim, 180);
  assert.equal(sim.canStartNextWave(), false);
  assert.equal(sim.startNextWave(), false);
  assert.equal(sim.state.wave, 1);
  const exact = createSim(L, { ...CONFIG, MAX_ZOMBIES: 14 }); // exactly at the limit is allowed
  exact.startNextWave();
  steps(exact, 180);
  assert.equal(exact.startNextWave(), true);
});

// two waves of one walker each
const oneWalker = () => level({ waves: [0, 1].map(() => ({ groups: [{ laneId: 0, type: 'walker', count: 1, startAt: 0, every: 1 }] })) });

test('waves cleared and kills are counted; an ordinary clear is not early', () => {
  const sim = createSim({ ...oneWalker(), lanes: [straightLane(1, 'residential')] }, CONFIG);
  assert.equal(sim.state.wavesCleared, 0);
  assert.equal(sim.state.kills, 0);
  const cleared = () => sim.drainEvents().filter((e) => e.kind === 'waveCleared');
  sim.startNextWave();
  steps(sim, 60);
  assert.equal(sim.state.wavesCleared, 1);
  assert.deepEqual(cleared(), [{ kind: 'waveCleared', wave: 1, early: false }]);
  sim.startNextWave();
  steps(sim, 60);
  assert.equal(sim.state.result, 'won');
  assert.equal(sim.state.wavesCleared, 2);
  assert.equal(sim.state.kills, 0); // both walkers reached the base
  assert.equal(sim.canStartNextWave(), false);
});

test('calling the last wave early still needs every zombie dead to win', () => {
  const two = level({ waves: level({}).waves.slice(0, 2) });
  const sim = createSim(two, CONFIG);
  sim.startNextWave();
  steps(sim, 180);
  assert.equal(sim.startNextWave(), true);
  steps(sim, 180);
  assert.equal(sim.state.result, null);
  assert.equal(sim.state.wavesCleared, 1);
  assert.equal(sim.state.aliveCount, 14);
  assert.equal(sim.canStartNextWave(), false); // no wave remains
});
