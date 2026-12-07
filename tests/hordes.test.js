import test from 'node:test';
import assert from 'node:assert/strict';
import { findHordes, edgeMark } from '../src/play/hordes.js';
import { createSim } from '../src/sim/sim.js';
import { CONFIG } from '../src/config.js';
import { level, straightLane } from './helpers/level.js';
import { near } from './helpers/assert.js';

const lanes = [7, 9].map((id) => straightLane(600, 'residential', id));
const simWith = (zombies) => {
  const sim = createSim(level({ lanes }), CONFIG);
  const slots = zombies.map(([laneId, s]) => sim.spawn('walker', laneId, s));
  return { sim, slots };
};

// Review Focus 6: a lone zombie is a horde of one
test('zombies close together on one lane are one horde, largest first', () => {
  const { sim, slots } = simWith([[7, 100], [7, 10], [9, 50], [7, 35], [7, 110], [7, 20]]);
  const hordes = findHordes(sim.state, lanes, CONFIG);
  assert.deepEqual(hordes.map((h) => ({ laneId: h.laneId, count: h.count })),
    [{ laneId: 7, count: 3 }, { laneId: 7, count: 2 }, { laneId: 9, count: 1 }]);
  const middle = slots[5]; // the zombie at s = 20
  assert.equal(hordes[0].x, sim.state.z.x[middle]);
  assert.equal(hordes[0].y, sim.state.z.y[middle]);
});

test('never more marks than the limit, and the largest survive it', () => {
  const lone = Array.from({ length: 30 }, (_, i) => [i < 15 ? 7 : 9, (i % 15) * 40]);
  assert.equal(findHordes(simWith(lone).sim.state, lanes, CONFIG).length, CONFIG.HORDE_MARK_MAX);
  const pair = findHordes(simWith([...lone, [9, 561]]).sim.state, lanes, CONFIG);
  assert.equal(pair[0].count, 2);
});

test('no zombies, no hordes; the dead are not counted', () => {
  const { sim, slots } = simWith([]);
  assert.deepEqual(findHordes(sim.state, lanes, CONFIG), []);
  sim.spawn('walker', 7, 100);
  sim.state.z.alive[0] = 0;
  assert.deepEqual(findHordes(sim.state, lanes, CONFIG), []);
  assert.equal(slots.length, 0);
});

test('a mark stays where it is on screen, or moves to the edge and points at it', () => {
  const box = { left: 28, top: 60, right: 362, bottom: 760 };
  assert.deepEqual(edgeMark(100, 200, box), { x: 100, y: 200, off: false, angle: 0 });
  assert.deepEqual(edgeMark(500, 200, box), { x: 362, y: 200, off: true, angle: 0 });
  near(edgeMark(100, -40, box), { x: 100, y: 60, angle: -Math.PI / 2 }, 1e-9);
  near(edgeMark(-72, 860, box), { x: 28, y: 760, angle: Math.atan2(100, -100) }, 1e-9);
});
