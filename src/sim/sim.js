// The game rules: zombies, waves, base, building damage and events. Pure and deterministic.
import { makeRng } from './rng.js';

export const ZOMBIE_TYPES = ['walker', 'runner', 'brute']; // z.type holds the index

// A lane as flat arrays so zombies can be moved without allocating.
function compileLane(lane, buildings, config) {
  const n = lane.kinds.length;
  const seg = {
    x: new Float64Array(n),
    y: new Float64Array(n),
    dx: new Float64Array(n),
    dy: new Float64Array(n),
    start: new Float64Array(n),
    end: new Float64Array(n),
    halfWidth: new Float64Array(n),
    speed: new Float64Array(n),
  };
  for (let i = 0; i < n; i++) {
    const a = lane.points[i];
    const b = lane.points[i + 1];
    const len = lane.cum[i + 1] - lane.cum[i];
    seg.x[i] = a.x;
    seg.y[i] = a.y;
    seg.dx[i] = (b.x - a.x) / len;
    seg.dy[i] = (b.y - a.y) / len;
    seg.start[i] = lane.cum[i];
    seg.end[i] = lane.cum[i + 1];
    seg.halfWidth[i] = config.ROAD[lane.kinds[i]].halfWidth;
    seg.speed[i] = config.ROAD[lane.kinds[i]].speed;
  }
  const passed = buildings
    .map((b, index) => ({ index, laneId: b.laneId, s: b.laneS }))
    .filter((b) => b.laneId === lane.id)
    .sort((a, b) => a.s - b.s);
  return { length: lane.length, last: n - 1, seg, passed };
}

export function createSim(level, config) {
  const rng = makeRng(level.seed);
  const capacity = config.ZOMBIE_CAPACITY;
  const lanes = level.lanes.map((lane) => compileLane(lane, level.buildings, config));
  const laneIndex = new Map(level.lanes.map((lane, i) => [lane.id, i]));

  const z = {
    n: 0, // high-water count of slots used
    x: new Float32Array(capacity),
    y: new Float32Array(capacity),
    s: new Float32Array(capacity),
    u: new Float32Array(capacity),
    hp: new Float32Array(capacity),
    speed: new Float32Array(capacity),
    type: new Uint8Array(capacity),
    lane: new Uint8Array(capacity),
    alive: new Uint8Array(capacity),
  };
  const segmentOf = new Uint16Array(capacity);
  const nextBuilding = new Uint16Array(capacity);
  const free = [];

  const state = {
    step: 0,
    money: level.startMoney,
    baseHealth: level.baseHealth,
    wave: 0,
    waveActive: false,
    result: null,
    z,
    aliveCount: 0,
    defenses: [],
    fires: [],
    buildingExposure: new Float32Array(level.buildings.length),
    buildingStage: new Uint8Array(level.buildings.length),
  };

  let events = [];
  let waveStep = 0;
  let spawned = []; // per group of the current wave

  function place(i) {
    const { seg, last } = lanes[z.lane[i]];
    const s = z.s[i];
    let k = segmentOf[i];
    while (k < last && s >= seg.end[k]) k++;
    segmentOf[i] = k;
    const along = Math.min(s, seg.end[k]) - seg.start[k];
    const off = z.u[i] * seg.halfWidth[k];
    z.x[i] = seg.x[k] + seg.dx[k] * along - seg.dy[k] * off;
    z.y[i] = seg.y[k] + seg.dy[k] * along + seg.dx[k] * off;
  }

  function spawn(type, laneId, s = 0) {
    let i = free.length ? free.pop() : -1;
    if (i < 0) {
      if (z.n >= capacity) return -1;
      i = z.n++;
    }
    const lane = laneIndex.get(laneId);
    const stats = config.ZOMBIE[type];
    z.type[i] = ZOMBIE_TYPES.indexOf(type);
    z.lane[i] = lane;
    z.s[i] = s;
    z.u[i] = rng.next() * 2 - 1;
    z.speed[i] = stats.speed * (1 + config.ZOMBIE_SPEED_JITTER * (rng.next() * 2 - 1));
    z.hp[i] = stats.hp;
    z.alive[i] = 1;
    segmentOf[i] = 0;
    const { passed } = lanes[lane];
    let b = 0;
    while (b < passed.length && passed[b].s <= z.s[i]) b++;
    nextBuilding[i] = b;
    place(i);
    state.aliveCount++;
    return i;
  }

  function remove(i) {
    z.alive[i] = 0;
    free.push(i);
    state.aliveCount--;
  }

  function raiseStage(index, stage) {
    while (state.buildingStage[index] < stage) {
      state.buildingStage[index]++;
      events.push({ kind: 'stage', buildingId: level.buildings[index].id, stage: state.buildingStage[index] });
    }
  }

  function expose(index, amount) {
    const total = (state.buildingExposure[index] += amount);
    let stage = 0;
    while (stage < config.DAMAGE_STAGES.length && total >= config.DAMAGE_STAGES[stage]) stage++;
    raiseStage(index, stage);
  }

  function moveZombies() {
    for (let i = 0; i < z.n; i++) {
      if (!z.alive[i]) continue;
      const lane = lanes[z.lane[i]];
      const stats = config.ZOMBIE[ZOMBIE_TYPES[z.type[i]]];
      z.s[i] += z.speed[i] * lane.seg.speed[segmentOf[i]] * config.STEP;

      const { passed } = lane;
      while (nextBuilding[i] < passed.length && z.s[i] >= passed[nextBuilding[i]].s) {
        expose(passed[nextBuilding[i]++].index, stats.exposure);
      }

      if (z.s[i] >= lane.length) {
        state.baseHealth -= stats.baseDamage;
        events.push({ kind: 'baseHit', amount: stats.baseDamage });
        remove(i);
        if (state.baseHealth <= 0) state.result = 'lost';
        continue;
      }
      place(i);
    }
  }

  function spawnDue() {
    const { groups } = level.waves[state.wave - 1];
    const now = waveStep * config.STEP + 1e-9;
    groups.forEach((group, g) => {
      while (spawned[g] < group.count && group.startAt + spawned[g] * group.every <= now) {
        if (spawn(group.type, group.laneId) < 0) return; // full: try again next step
        spawned[g]++;
      }
    });
    waveStep++;
  }

  function checkWaveCleared() {
    if (!state.waveActive || state.aliveCount > 0) return;
    const { groups } = level.waves[state.wave - 1];
    if (groups.some((group, g) => spawned[g] < group.count)) return;
    state.waveActive = false;
    state.money += config.WAVE_BONUS;
    events.push({ kind: 'waveCleared', wave: state.wave });
    if (state.wave === level.waves.length) state.result = 'won';
  }

  return {
    state,
    spawn,
    step() {
      if (state.result) return;
      state.step++;
      if (state.waveActive) spawnDue();
      moveZombies();
      if (!state.result) checkWaveCleared();
    },
    startNextWave() {
      if (state.result || state.waveActive || state.wave >= level.waves.length) return false;
      state.wave++;
      state.waveActive = true;
      waveStep = 0;
      spawned = level.waves[state.wave - 1].groups.map(() => 0);
      return true;
    },
    drainEvents() {
      const out = events;
      events = [];
      return out;
    },
  };
}
