// Builds map-data samples from metre coordinates.
// Points are [x, y] or [x, y, nodeId]; points given the same nodeId share a node.
export function way(id, tags, pts, frame) {
  return {
    type: 'way',
    id,
    nodes: pts.map(([, , nodeId], i) => nodeId ?? `${id}:${i}`),
    geometry: pts.map(([x, y]) => frame.toLatLon(x, y)),
    tags,
  };
}
