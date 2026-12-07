// Base attachment, entry choice and routes. Pure logic.

const EPS = 1e-6;

// Nearest point to (x, y) on segment a->b, with t in [0, 1].
export function projectOnSegment(ax, ay, bx, by, x, y) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
  const px = ax + dx * t;
  const py = ay + dy * t;
  return { x: px, y: py, t, dist: Math.hypot(x - px, y - py) };
}

// Where the base meets the streets, and a node -> [{to, len, kind}] graph containing it.
function attachBase(network, tap) {
  let best = null;
  network.segs.forEach((seg, index) => {
    const a = network.nodes.get(seg.a);
    const b = network.nodes.get(seg.b);
    const hit = projectOnSegment(a.x, a.y, b.x, b.y, tap.x, tap.y);
    if (!best || hit.dist < best.dist) best = { ...hit, index };
  });
  if (!best) return null;

  const seg = network.segs[best.index];
  let baseId = null;
  if (best.t * seg.len <= EPS) baseId = seg.a;
  else if ((1 - best.t) * seg.len <= EPS) baseId = seg.b;
  const split = baseId === null;
  if (split) baseId = 'base';

  const graph = new Map();
  const link = (a, b, len, kind) => {
    if (!graph.has(a)) graph.set(a, []);
    if (!graph.has(b)) graph.set(b, []);
    graph.get(a).push({ to: b, len, kind });
    graph.get(b).push({ to: a, len, kind });
  };
  network.segs.forEach((s, index) => {
    if (split && index === best.index) {
      link(s.a, baseId, s.len * best.t, s.kind);
      link(baseId, s.b, s.len * (1 - best.t), s.kind);
    } else {
      link(s.a, s.b, s.len, s.kind);
    }
  });

  const node = split ? null : network.nodes.get(baseId);
  const point = node ? { x: node.x, y: node.y } : { x: best.x, y: best.y };
  return { dist: best.dist, baseId, point, graph };
}

// Dijkstra. Returns node -> { cost, length, prev, kind } for every reachable node.
function shortestRoutes(graph, from, weight) {
  const found = new Map([[from, { cost: 0, length: 0, prev: null, kind: null }]]);
  const done = new Set();
  const heap = [{ id: from, cost: 0 }];

  const push = (item) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].cost <= item.cost) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= heap.length) break;
        if (child + 1 < heap.length && heap[child + 1].cost < heap[child].cost) child++;
        if (heap[child].cost >= last.cost) break;
        heap[i] = heap[child];
        i = child;
      }
      heap[i] = last;
    }
    return top;
  };

  while (heap.length) {
    const { id } = pop();
    if (done.has(id)) continue;
    done.add(id);
    const here = found.get(id);
    for (const edge of graph.get(id)) {
      const cost = here.cost + weight(edge);
      const old = found.get(edge.to);
      if (!old || cost < old.cost) {
        found.set(edge.to, { cost, length: here.length + edge.len, prev: id, kind: edge.kind });
        push({ id: edge.to, cost });
      }
    }
  }
  return found;
}

function chooseEntries(network, graph, routes, config) {
  const longestFirst = [...routes.keys()].sort((a, b) => routes.get(b).length - routes.get(a).length);
  const edges = longestFirst.filter((id) => network.nodes.get(id)?.edge);
  const taken = [];

  if (edges.length) {
    for (const id of edges) {
      if (taken.length >= config.MAX_LANES) break;
      const p = network.nodes.get(id);
      const apart = taken.every((other) => {
        const q = network.nodes.get(other);
        return Math.hypot(p.x - q.x, p.y - q.y) >= config.MIN_ENTRY_SEPARATION;
      });
      if (apart) taken.push(id);
    }
    return taken;
  }

  // Enclosed place: the farthest points, spread along the network.
  const fromTaken = [];
  for (const id of longestFirst) {
    if (taken.length >= config.MAX_LANES) break;
    const apart = fromTaken.every((d) => d.get(id).length >= config.ENCLOSED_ENTRY_SEPARATION);
    if (!apart) continue;
    taken.push(id);
    fromTaken.push(shortestRoutes(graph, id, (edge) => edge.len));
  }
  return taken;
}

function makeLane(id, entry, routes, positionOf) {
  const points = [positionOf(entry)];
  const cum = [0];
  const kinds = [];
  let length = 0;
  for (let node = entry; routes.get(node).prev !== null; node = routes.get(node).prev) {
    const { prev, kind } = routes.get(node);
    const from = points[points.length - 1];
    const to = positionOf(prev);
    length += Math.hypot(to.x - from.x, to.y - from.y);
    points.push(to);
    cum.push(length);
    kinds.push(kind);
  }
  return { id, points, cum, length, kinds };
}

export function buildLanes(network, tap, config) {
  const base = attachBase(network, tap);
  if (!base || base.dist > config.BASE_MAX_DIST) return { error: 'NO_STREET_NEAR' };

  const { graph, baseId, point } = base;
  const routes = shortestRoutes(graph, baseId, (edge) => edge.len / config.ROAD[edge.kind].speed);
  const positionOf = (id) => {
    if (id === baseId) return { x: point.x, y: point.y };
    const n = network.nodes.get(id);
    return { x: n.x, y: n.y };
  };

  const lanes = chooseEntries(network, graph, routes, config)
    .filter((entry) => routes.get(entry).length >= config.MIN_LANE_LENGTH)
    .map((entry, i) => makeLane(i, entry, routes, positionOf));

  if (!lanes.length) return { error: 'TOO_SHORT' };
  return { lanes, baseRoadPoint: { x: point.x, y: point.y } };
}

export function pointOnLane(lane, s) {
  const { points, cum, kinds } = lane;
  const at = Math.max(0, Math.min(lane.length, s));
  let lo = 0;
  let hi = kinds.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= at) lo = mid;
    else hi = mid - 1;
  }
  const a = points[lo];
  const b = points[lo + 1];
  const len = cum[lo + 1] - cum[lo];
  const dx = (b.x - a.x) / len;
  const dy = (b.y - a.y) / len;
  const along = at - cum[lo];
  return { x: a.x + dx * along, y: a.y + dy * along, nx: -dy, ny: dx, kind: kinds[lo] };
}

export function distanceToLane(lane, x, y) {
  let best = { dist: Infinity, s: 0 };
  for (let i = 0; i < lane.kinds.length; i++) {
    const a = lane.points[i];
    const b = lane.points[i + 1];
    const hit = projectOnSegment(a.x, a.y, b.x, b.y, x, y);
    if (hit.dist < best.dist) best = { dist: hit.dist, s: lane.cum[i] + hit.t * (lane.cum[i + 1] - lane.cum[i]) };
  }
  return best;
}
