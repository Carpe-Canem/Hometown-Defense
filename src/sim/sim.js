// The game rules: zombies, waves, base, defenses, fires, building damage and events. Pure and deterministic.
import { makeRng } from './rng.js';
import { makeGrid } from './grid.js';

export const ZOMBIE_TYPES = ['walker', 'runner', 'brute']; // z.type holds the index

// What the next level of a defense costs, or null at the top level.
export function upgradeCost(defense, config) {
  return defense.level >= config.LEVEL_MULT.length ? null : config.DEFENSE[defense.type].cost * defense.level;
}

export function sellValue(defense, config) {
  return Math.round(config.SELL_REFUND * defense.spent);
}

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
  const grid = makeGrid(level.size, config.GRID_CELL);
  const found = []; // scratch for grid queries
  const positions = new Map(level.positions.map((p) => [p.id, p]));

  const state = {
    step: 0,
    money: level.startMoney,
    baseHealth: level.baseHealth,
    wave: 0,
    waveActive: false,
    wavesCleared: 0,
    kills: 0,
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

  function damage(i, amount) {
    z.hp[i] -= amount;
    if (z.hp[i] > 0) return;
    const type = ZOMBIE_TYPES[z.type[i]];
    state.money += config.ZOMBIE[type].reward;
    state.kills++;
    events.push({ kind: 'kill', x: z.x[i], y: z.y[i], type });
    remove(i);
  }

  // The live zombie within range that is furthest along its lane, as a share of the lane.
  function target(defense, range) {
    const count = grid.query(defense.x, defense.y, range, found);
    let best = -1;
    let bestShare = -1;
    for (let k = 0; k < count; k++) {
      const i = found[k];
      if (!z.alive[i]) continue;
      const share = z.s[i] / lanes[z.lane[i]].length;
      if (share > bestShare) {
        best = i;
        bestShare = share;
      }
    }
    return best;
  }

  function ignite(x, y, defense, stats) {
    const radius = stats.fireRadius;
    state.fires.push({ x, y, radius, timeLeft: stats.burn, dps: stats.dps * config.LEVEL_MULT[defense.level - 1] });
    events.push({ kind: 'fire', x, y, radius });
    const reach = radius + config.FIRE_BUILDING_MARGIN;
    level.buildings.forEach((building, index) => {
      if (Math.hypot(building.cx - x, building.cy - y) <= reach) raiseStage(index, 2);
    });
  }

  function fireDefenses() {
    for (const defense of state.defenses) {
      if (defense.cooldown > 0) defense.cooldown -= config.STEP;
      if (defense.cooldown > 1e-9) continue;
      defense.cooldown = 0;
      const stats = config.DEFENSE[defense.type];
      const i = target(defense, stats.range);
      if (i < 0) continue;
      defense.cooldown = stats.cooldown;
      if (defense.type === 'molotov') {
        ignite(z.x[i], z.y[i], defense, stats);
      } else {
        events.push({ kind: 'shot', type: defense.type, x1: defense.x, y1: defense.y, x2: z.x[i], y2: z.y[i] });
        damage(i, stats.damage * config.LEVEL_MULT[defense.level - 1]);
      }
    }
  }

  function burnFires() {
    let kept = 0;
    for (const fire of state.fires) {
      const count = grid.query(fire.x, fire.y, fire.radius, found);
      for (let k = 0; k < count; k++) {
        if (z.alive[found[k]]) damage(found[k], fire.dps * config.STEP);
      }
      fire.timeLeft -= config.STEP;
      if (fire.timeLeft > 1e-9) state.fires[kept++] = fire;
    }
    state.fires.length = kept;
  }

  function rebuildGrid() {
    grid.clear();
    for (let i = 0; i < z.n; i++) {
      if (z.alive[i]) grid.insert(i, z.x[i], z.y[i]);
    }
  }

  const defenseAt = (positionId) => state.defenses.find((d) => d.positionId === positionId);

  const arrived = () => level.waves[state.wave - 1].groups.every((group, g) => spawned[g] >= group.count);

  // Pays the active wave's bonus and counts it. `early`: the next wave was called before this one died.
  function clearWave(early) {
    state.waveActive = false;
    state.money += config.WAVE_BONUS;
    state.wavesCleared++;
    events.push({ kind: 'waveCleared', wave: state.wave, early });
  }

  function checkWaveCleared() {
    if (!state.waveActive || state.aliveCount > 0 || !arrived()) return;
    clearWave(false);
    if (state.wave === level.waves.length) state.result = 'won';
  }

  function canStartNextWave() {
    if (state.result || state.wave >= level.waves.length) return false;
    if (!state.waveActive) return true;
    const next = level.waves[state.wave].groups.reduce((sum, group) => sum + group.count, 0);
    return arrived() && state.aliveCount + next <= config.MAX_ZOMBIES;
  }

  return {
    state,
    spawn,
    step() {
      if (state.result) return;
      state.step++;
      if (state.waveActive) spawnDue();
      moveZombies();
      if (state.result) return;
      rebuildGrid();
      fireDefenses();
      burnFires();
      checkWaveCleared();
    },
    build(positionId, type) {
      const position = positions.get(positionId);
      if (state.result || !position || !Object.hasOwn(config.DEFENSE, type) || defenseAt(positionId)) return false;
      const { cost } = config.DEFENSE[type];
      if (state.money < cost) return false;
      state.money -= cost;
      state.defenses.push({ positionId, type, level: 1, x: position.x, y: position.y, cooldown: 0, spent: cost });
      return true;
    },
    upgrade(positionId) {
      const defense = defenseAt(positionId);
      if (state.result || !defense) return false;
      const cost = upgradeCost(defense, config);
      if (cost === null || state.money < cost) return false;
      state.money -= cost;
      defense.spent += cost;
      defense.level++;
      return true;
    },
    sell(positionId) {
      const defense = defenseAt(positionId);
      if (state.result || !defense) return false;
      state.money += sellValue(defense, config);
      state.defenses.splice(state.defenses.indexOf(defense), 1);
      return true;
    },
    canStartNextWave,
    startNextWave() {
      if (!canStartNextWave()) return false;
      if (state.waveActive) clearWave(true);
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
