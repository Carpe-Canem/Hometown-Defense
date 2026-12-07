// Which zombies move together, and where to put a mark for them on the screen. Pure.

// A horde: the live zombies on one lane with no gap along it larger than HORDE_GAP.
// `lanes` is the level's lanes, in the order z.lane counts them. Largest first.
export function findHordes(state, lanes, config) {
  const { z } = state;
  const along = lanes.map(() => []);
  for (let i = 0; i < z.n; i++) {
    if (z.alive[i]) along[z.lane[i]].push(i);
  }
  const hordes = [];
  along.forEach((members, lane) => {
    members.sort((a, b) => z.s[a] - z.s[b]);
    let from = 0;
    for (let k = 1; k <= members.length; k++) {
      if (k < members.length && z.s[members[k]] - z.s[members[k - 1]] <= config.HORDE_GAP) continue;
      const count = k - from;
      const middle = members[from + Math.floor(count / 2)];
      hordes.push({ laneId: lanes[lane].id, count, x: z.x[middle], y: z.y[middle] });
      from = k;
    }
  });
  return hordes.sort((a, b) => b.count - a.count).slice(0, config.HORDE_MARK_MAX);
}

// A screen point kept inside `box`. Outside it, `angle` points from the edge at the real place.
export function edgeMark(sx, sy, box) {
  const x = Math.max(box.left, Math.min(box.right, sx));
  const y = Math.max(box.top, Math.min(box.bottom, sy));
  const off = x !== sx || y !== sy;
  return { x, y, off, angle: off ? Math.atan2(sy - y, sx - x) : 0 };
}
