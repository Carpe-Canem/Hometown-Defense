// Saved map data and a tapped point to a playable level. Pure logic.
import { makeFrame } from '../geo.js';
import { buildNetwork } from './network.js';
import { buildLanes } from './lanes.js';
import { buildPositions } from './positions.js';
import { seedFromCenter, planWaves } from './balance.js';

export function generateLevel(osm, center, tap, config) {
  const frame = makeFrame(center, config.AREA_SIZE);
  const network = buildNetwork(osm, frame, config);
  const routed = buildLanes(network, tap, config);
  if (routed.error) return routed;

  const { lanes, baseRoadPoint } = routed;
  const { buildings, positions } = buildPositions(osm, frame, network, lanes, config);
  const seed = seedFromCenter(center.lat, center.lon);
  const { waves, startMoney, baseHealth } = planWaves(lanes, positions.length, seed, config);

  return {
    center,
    size: config.AREA_SIZE,
    base: { x: tap.x, y: tap.y },
    baseRoadPoint,
    lanes,
    buildings,
    positions,
    seed,
    waves,
    startMoney,
    baseHealth,
  };
}
