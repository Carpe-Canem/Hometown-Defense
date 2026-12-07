// Building outlines and defense positions. Pure logic.
import { distanceToLane, pointOnLane, projectOnSegment } from './lanes.js';

// Every way tagged as a building with at least three distinct points, as { id, outline, cx, cy }.
export function buildingOutlines(osm, frame) {
  const out = [];
  for (const el of osm.elements) {
    if (el.type !== 'way' || !el.tags?.building || !el.geometry) continue;
    const outline = [];
    const seen = new Set();
    for (const g of el.geometry) {
      if (!g || !Number.isFinite(g.lat) || !Number.isFinite(g.lon)) continue;
      const key = `${g.lat},${g.lon}`;
      if (seen.has(key)) continue; // drops repeats and the closing point
      seen.add(key);
      outline.push(frame.toWorld(g.lat, g.lon));
    }
    if (outline.length < 3) continue;
    const cx = outline.reduce((sum, p) => sum + p.x, 0) / outline.length;
    const cy = outline.reduce((sum, p) => sum + p.y, 0) / outline.length;
    out.push({ id: el.id, outline, cx, cy });
  }
  return out;
}

function nearestLane(lanes, x, y) {
  let best = null;
  for (const lane of lanes) {
    const hit = distanceToLane(lane, x, y);
    if (!best || hit.dist < best.laneDist) best = { laneId: lane.id, laneS: hit.s, laneDist: hit.dist };
  }
  return best;
}

export function buildPositions(osm, frame, network, lanes, config) {
  const half = config.AREA_SIZE / 2;
  const inArea = (x, y) => Math.abs(x) <= half && Math.abs(y) <= half;

  const onStreet = (x, y) => network.segs.some((seg) => {
    const a = network.nodes.get(seg.a);
    const b = network.nodes.get(seg.b);
    return projectOnSegment(a.x, a.y, b.x, b.y, x, y).dist <= config.ROAD[seg.kind].halfWidth;
  });

  const positions = [];
  const tryPlace = (x, y, buildingId) => {
    if (positions.some((p) => Math.hypot(p.x - x, p.y - y) < config.POSITION_SPACING)) return;
    if (onStreet(x, y)) return;
    positions.push({ id: positions.length, x, y, buildingId });
  };

  const near = buildingOutlines(osm, frame)
    .filter((b) => inArea(b.cx, b.cy))
    .map((b) => ({ ...b, ...nearestLane(lanes, b.cx, b.cy) }));

  const buildings = near.filter((b) => b.laneDist <= config.BUILDING_DAMAGE_RANGE);

  const candidates = near
    .filter((b) => b.laneDist <= config.POSITION_RANGE)
    .sort((a, b) => a.laneDist - b.laneDist);
  for (const b of candidates) {
    if (positions.length >= config.MAX_POSITIONS) break;
    tryPlace(b.cx, b.cy, b.id);
  }

  // Too few buildings: points beside the lanes, taking the lanes in turn, alternating sides.
  const longest = Math.max(0, ...lanes.map((lane) => lane.length));
  for (let i = 0, s = config.FALLBACK_START; s <= longest; i++, s += config.FALLBACK_STEP) {
    const side = i % 2 === 0 ? 1 : -1;
    for (const lane of lanes) {
      if (positions.length >= config.MIN_POSITIONS || s > lane.length) continue;
      const p = pointOnLane(lane, s);
      const offset = side * (config.ROAD[p.kind].halfWidth + config.FALLBACK_OFFSET);
      const x = p.x + p.nx * offset;
      const y = p.y + p.ny * offset;
      if (inArea(x, y)) tryPlace(x, y, null);
    }
  }

  return { buildings, positions };
}
