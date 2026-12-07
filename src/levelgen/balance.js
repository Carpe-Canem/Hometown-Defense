// Seed, wave plan and starting money. Pure logic.

// FNV-1a over the coordinates rounded to five decimals.
export function seedFromCenter(lat, lon) {
  const text = `${Math.round(lat * 1e5)},${Math.round(lon * 1e5)}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return hash >>> 0;
}

// Whole counts per lane, proportional to length, adding up to `count` (largest remainder).
// `turn` rotates which lane wins a tie.
function split(count, lanes, totalLength, turn) {
  const shares = lanes.map((lane, i) => {
    const exact = (count * lane.length) / totalLength;
    return { i, count: Math.floor(exact), rest: exact - Math.floor(exact), tie: (i + turn) % lanes.length };
  });
  let left = count - shares.reduce((sum, s) => sum + s.count, 0);
  for (const share of [...shares].sort((a, b) => b.rest - a.rest || a.tie - b.tie)) {
    if (left <= 0) break;
    share.count++;
    left--;
  }
  return shares.map((s) => s.count);
}

function waveCounts(w, scale, config) {
  const horde = Math.round(config.HORDE_BASE * (1 + config.HORDE_GROWTH * w) * scale);
  const runner = Math.round(horde * config.RUNNER_SHARE);
  const counts = {
    walker: horde - runner,
    runner,
    brute: w >= config.BRUTE_FIRST_WAVE ? Math.floor(w * config.BRUTES_PER_WAVE * scale) : 0,
  };
  let over = counts.walker + counts.runner + counts.brute - config.MAX_ZOMBIES;
  for (const type of ['walker', 'runner', 'brute']) {
    if (over <= 0) break;
    const cut = Math.min(over, counts[type]);
    counts[type] -= cut;
    over -= cut;
  }
  return counts;
}

export function planWaves(lanes, positionCount, seed, config) {
  const totalLength = lanes.reduce((sum, lane) => sum + lane.length, 0);
  const raw = Math.sqrt(totalLength / config.SCALE_LANE_LENGTH) * Math.sqrt(positionCount / config.SCALE_POSITIONS);
  const scale = Math.max(config.SCALE_MIN, Math.min(config.SCALE_MAX, raw));

  const startAt = { runner: 0, walker: 0, brute: config.BRUTE_START_SECONDS };
  const waves = [];
  for (let w = 1; w <= config.WAVES; w++) {
    const counts = waveCounts(w, scale, config);
    const groups = [];
    for (const type of ['runner', 'walker', 'brute']) {
      const perLane = split(counts[type], lanes, totalLength, (seed + w) % lanes.length);
      perLane.forEach((count, i) => {
        if (!count) return;
        // Each group arrives evenly between its start and the end of the arrival window.
        const every = (config.WALKER_ARRIVAL_SECONDS - startAt[type]) / count;
        groups.push({ laneId: lanes[i].id, type, count, startAt: startAt[type], every });
      });
    }
    waves.push({ groups });
  }

  return {
    waves,
    startMoney: Math.round(config.START_MONEY * scale),
    baseHealth: config.BASE_HEALTH,
    scale,
  };
}
