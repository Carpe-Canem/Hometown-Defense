import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim, upgradeCost, sellValue } from '../src/sim/sim.js';
import { CONFIG } from '../src/config.js';
import { level, straightLane } from './helpers/level.js';

const L = level({
  lanes: [straightLane(300, 'residential')],
  positions: [{ id: 0, x: -100, y: 20 }, { id: 1, x: -100, y: -20 }],
  startMoney: 1000,
});
const steps = (sim, n) => { for (let k = 0; k < n; k++) sim.step(); };

test('building costs money', () => {
  const sim = createSim(L, CONFIG);
  assert.equal(sim.build(0, 'rifle'), true);
  assert.equal(sim.state.money, 900);
  assert.deepEqual(sim.state.defenses, [{ positionId: 0, type: 'rifle', level: 1, x: -100, y: 20, cooldown: 0, spent: 100 }]);
});

test('a rifle kills a walker in one shot and is paid', () => {
  const sim = createSim(L, CONFIG);
  sim.build(0, 'rifle');
  sim.spawn('walker', 0, 190);
  steps(sim, 2);
  assert.equal(sim.state.aliveCount, 0);
  assert.equal(sim.state.money, 902);
  const events = sim.drainEvents();
  assert.ok(events.some((e) => e.kind === 'shot' && e.type === 'rifle' && e.x1 === -100 && e.y1 === 20 && Number.isFinite(e.x2)));
  assert.ok(events.some((e) => e.kind === 'kill' && e.type === 'walker' && Number.isFinite(e.x) && Number.isFinite(e.y)));
});

test('fire rate follows the cooldown', () => {
  const sim = createSim(L, CONFIG);
  sim.build(0, 'mg');
  sim.spawn('brute', 0, 180);
  steps(sim, 60);
  assert.equal(sim.drainEvents().filter((e) => e.kind === 'shot').length, 10);
});

test('out of range is untouched', () => {
  const sim = createSim(L, CONFIG);
  sim.build(0, 'molotov');
  const far = sim.spawn('walker', 0, 10);
  sim.step();
  assert.equal(sim.state.z.hp[far], 40);
  assert.equal(sim.state.fires.length, 0);
});

test('targets the zombie closest to the base', () => {
  const sim = createSim(L, CONFIG);
  sim.build(0, 'rifle');
  const a = sim.spawn('brute', 0, 180);
  const b = sim.spawn('brute', 0, 210);
  steps(sim, 2);
  assert.equal(sim.state.z.hp[a], 600);
  assert.equal(sim.state.z.hp[b], 540);
});

const LF = level({
  lanes: [straightLane(300, 'residential')],
  positions: [{ id: 0, x: -100, y: 20 }],
  buildings: [{ id: 9, cx: -100, cy: 10, laneId: 0, laneS: 200, laneDist: 10 }],
  startMoney: 1000,
});

test('a molotov fire burns over time and ignites a nearby building', () => {
  const sim = createSim(LF, CONFIG);
  sim.build(0, 'molotov');
  const z = sim.spawn('brute', 0, 200);
  steps(sim, 61);
  // about one second of burning at 20 per second
  assert.ok(sim.state.z.hp[z] < 585 && sim.state.z.hp[z] > 575);
  assert.equal(sim.state.buildingStage[0], 2);
  const events = sim.drainEvents();
  assert.ok(events.some((e) => e.kind === 'fire' && e.radius === 6));
  assert.ok(events.some((e) => e.kind === 'stage' && e.buildingId === 9 && e.stage === 2));
});

test('a fire goes out after its burn time', () => {
  const sim = createSim(LF, CONFIG);
  sim.build(0, 'molotov');
  sim.spawn('brute', 0, 200);
  sim.step();
  assert.equal(sim.state.fires.length, 1);
  sim.sell(0);
  steps(sim, 298);
  assert.equal(sim.state.fires.length, 1);
  sim.step();
  assert.equal(sim.state.fires.length, 0);
});

test('upgrades raise damage', () => {
  const sim = createSim(L, CONFIG);
  sim.build(0, 'rifle');
  sim.upgrade(0);
  const z = sim.spawn('brute', 0, 190);
  sim.step();
  assert.equal(sim.state.z.hp[z], 600 - 96);
});

test('upgrade and sell', () => {
  const sim = createSim(L, CONFIG);
  sim.build(0, 'rifle');
  assert.equal(sim.upgrade(0), true);
  assert.equal(sim.state.money, 800);
  assert.equal(sim.upgrade(0), true);
  assert.equal(sim.upgrade(0), false);
  assert.equal(sim.sell(0), true);
  assert.equal(sim.state.money, 600 + Math.round(0.6 * 400));
  assert.equal(sim.state.defenses.length, 0);
});

test('commands that cannot happen change nothing', () => {
  let sim = createSim({ ...L, startMoney: 50 }, CONFIG);
  const before = JSON.stringify(sim.state.defenses) + sim.state.money;
  assert.equal(sim.build(0, 'rifle'), false);
  assert.equal(sim.build(99, 'rifle'), false);
  assert.equal(sim.upgrade(0), false);
  assert.equal(sim.sell(0), false);
  assert.equal(JSON.stringify(sim.state.defenses) + sim.state.money, before);

  sim = createSim(L, CONFIG);
  assert.equal(sim.build(99, 'rifle'), false);
  assert.equal(sim.build(0, 'cannon'), false);
  sim.build(0, 'rifle');
  assert.equal(sim.build(0, 'mg'), false);
  sim.state.result = 'lost';
  const ended = JSON.stringify(sim.state.defenses) + sim.state.money;
  assert.equal(sim.build(1, 'rifle'), false);
  assert.equal(sim.upgrade(0), false);
  assert.equal(sim.sell(0), false);
  assert.equal(sim.startNextWave(), false);
  assert.equal(JSON.stringify(sim.state.defenses) + sim.state.money, ended);
});

test('1,000 zombies and 40 defenses step well within a frame', () => {
  const lanes = [0, 1, 2, 3].map((id) => straightLane(600, 'residential', id));
  const positions = Array.from({ length: 40 }, (_, i) => ({ id: i, x: -300 + i * 7, y: i % 2 ? 20 : -20 }));
  const sim = createSim(level({ lanes, positions, startMoney: 1e6, baseHealth: 1e9 }), CONFIG);
  positions.forEach((p, i) => sim.build(p.id, ['rifle', 'mg', 'molotov'][i % 3]));
  const fill = () => { while (sim.state.aliveCount < 1000) sim.spawn('walker', sim.state.aliveCount % 4, (sim.state.aliveCount * 37) % 500); };
  let spent = 0;
  for (let k = 0; k < 600; k++) {
    fill();
    const start = performance.now();
    sim.step();
    spent += performance.now() - start;
    sim.drainEvents();
  }
  assert.equal(sim.state.step, 600);
  assert.ok(spent / 600 < 2, `average step ${(spent / 600).toFixed(3)} ms`);
});

test('upgrade cost and sell value', () => {
  assert.equal(upgradeCost({ type: 'mg', level: 1 }, CONFIG), 250);
  assert.equal(upgradeCost({ type: 'mg', level: 2 }, CONFIG), 500);
  assert.equal(upgradeCost({ type: 'mg', level: 3 }, CONFIG), null);
  assert.equal(sellValue({ spent: 400 }, CONFIG), 240);
});

test('a rifle kill is counted; a zombie reaching the base is not', () => {
  const sim = createSim(L, CONFIG);
  sim.build(0, 'rifle');
  sim.spawn('walker', 0, 190);
  steps(sim, 2);
  assert.equal(sim.state.kills, 1);
  sim.spawn('walker', 0, 299.99);
  steps(sim, 2);
  assert.equal(sim.state.aliveCount, 0);
  assert.equal(sim.state.baseHealth, 99);
  assert.equal(sim.state.kills, 1);
});
