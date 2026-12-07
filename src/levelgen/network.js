// Map data to a street network clipped to the play area. Pure logic.

const EPS = 1e-6;

// Liang-Barsky: the part [t0, t1] of segment p->q inside the square of half-size h, or null.
function clip(p, q, h) {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  let t0 = 0;
  let t1 = 1;
  for (const [d, dist] of [[-dx, p.x + h], [dx, h - p.x], [-dy, p.y + h], [dy, h - p.y]]) {
    if (d === 0) {
      if (dist < 0) return null;
    } else {
      const t = dist / d;
      if (d < 0) {
        if (t > t0) t0 = t;
      } else if (t < t1) {
        t1 = t;
      }
      if (t0 > t1) return null;
    }
  }
  return [t0, t1];
}

export function buildNetwork(osm, frame, config) {
  const h = config.AREA_SIZE / 2;
  const nodes = new Map();
  const segs = [];
  const adj = new Map();
  let edgeCount = 0;

  const inside = (id, p) => {
    if (!nodes.has(id)) nodes.set(id, { id, x: p.x, y: p.y, edge: false });
    return nodes.get(id);
  };
  const onEdge = (p, q, t) => {
    const id = `e${edgeCount++}`;
    const node = { id, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, edge: true };
    nodes.set(id, node);
    return node;
  };

  const addSegment = (p, q, kind) => {
    const range = clip(p, q, h);
    if (!range) return;
    const [t0, t1] = range;
    const len = Math.hypot(q.x - p.x, q.y - p.y) * (t1 - t0);
    if (!(len > EPS)) return; // zero length, or only touches the boundary
    const a = t0 > 0 ? onEdge(p, q, t0) : inside(p.id, p);
    const b = t1 < 1 ? onEdge(p, q, t1) : inside(q.id, q);
    const index = segs.push({ a: a.id, b: b.id, len, kind }) - 1;
    for (const id of [a.id, b.id]) {
      if (!adj.has(id)) adj.set(id, []);
      adj.get(id).push(index);
    }
  };

  for (const el of osm.elements) {
    const kind = el.tags?.highway;
    if (el.type !== 'way' || !Object.hasOwn(config.ROAD, kind ?? '')) continue;
    const { nodes: ids, geometry } = el;
    if (!ids || !geometry || ids.length !== geometry.length) continue;
    let prev = null;
    for (let i = 0; i < ids.length; i++) {
      const g = geometry[i];
      if (!g || !Number.isFinite(g.lat) || !Number.isFinite(g.lon)) {
        prev = null;
        continue;
      }
      const point = { id: String(ids[i]), ...frame.toWorld(g.lat, g.lon) };
      if (prev) {
        if (point.id === prev.id || Math.hypot(point.x - prev.x, point.y - prev.y) <= EPS) continue;
        addSegment(prev, point, kind);
      }
      prev = point;
    }
  }

  return { nodes, segs, adj };
}
