// Minimal levels for simulation tests.
export function straightLane(length, kind, id = 0) {
  return {
    id,
    points: [{ x: -length, y: 0 }, { x: 0, y: 0 }],
    cum: [0, length],
    length,
    kinds: [kind],
  };
}

export function level(parts) {
  const lanes = parts.lanes ?? [straightLane(300, 'residential')];
  const wave = () => ({
    groups: [
      { laneId: lanes[0].id, type: 'walker', count: 5, startAt: 0, every: 0.5 },
      { laneId: lanes[0].id, type: 'runner', count: 2, startAt: 1, every: 1 },
    ],
  });
  return {
    center: { lat: 0, lon: 0 },
    size: 600,
    base: { x: 0, y: 0 },
    baseRoadPoint: { x: 0, y: 0 },
    buildings: [],
    positions: [],
    seed: 1,
    waves: Array.from({ length: 10 }, wave),
    startMoney: 300,
    baseHealth: 100,
    ...parts,
    lanes,
  };
}
