// Streets and buildings of a play area from the public Overpass servers,
// or from the OpenStreetMap API when none of them answers.

// The play area, grown by `pad` metres on every side, in degrees.
function boxOf(frame, pad = 0) {
  const reach = frame.size / 2 + pad;
  const southWest = frame.toLatLon(-reach, reach);
  const northEast = frame.toLatLon(reach, -reach);
  return { south: southWest.lat, west: southWest.lon, north: northEast.lat, east: northEast.lon };
}

export function buildQuery(frame, config) {
  const { south, west, north, east } = boxOf(frame);
  const box = [south, west, north, east].map((v) => v.toFixed(6)).join(',');
  const kinds = Object.keys(config.ROAD).join('|');
  return `[out:json][timeout:25];(way["highway"~"^(${kinds})$"](${box});way["building"](${box}););out body geom;`;
}

// Keeps only what level generation reads, so a place is small enough to keep on the device.
export function slim(osm) {
  const elements = [];
  for (const { type, id, nodes, geometry, tags } of osm.elements) {
    const kept = {};
    if (tags?.highway !== undefined) kept.highway = tags.highway;
    if (tags?.building !== undefined) kept.building = tags.building;
    if (type !== 'way' || !geometry || !Object.keys(kept).length) continue;
    elements.push({ type, id, nodes, geometry: geometry.map((p) => p && { lat: p.lat, lon: p.lon }), tags: kept });
  }
  return { elements };
}

// Whether the line from a to b touches the box (Liang-Barsky).
function crosses(a, b, { south, west, north, east }) {
  let t0 = 0;
  let t1 = 1;
  const dLon = b.lon - a.lon;
  const dLat = b.lat - a.lat;
  const edges = [[-dLon, a.lon - west], [dLon, east - a.lon], [-dLat, a.lat - south], [dLat, north - a.lat]];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
    } else if (p < 0) {
      t0 = Math.max(t0, q / p);
    } else {
      t1 = Math.min(t1, q / p);
    }
  }
  return t0 <= t1;
}

// The OpenStreetMap API lists nodes and ways apart and returns every kind of
// way near the area. This reshapes its answer into what an Overpass server
// gives for buildQuery: the streets and buildings that touch the play area,
// each carrying its own points, in id order.
export function fromOsmApi(data, frame, config) {
  const box = boxOf(frame);
  const at = new Map();
  for (const el of data.elements) {
    if (el.type === 'node') at.set(el.id, { lat: el.lat, lon: el.lon });
  }
  const elements = [];
  for (const { type, id, nodes, tags } of data.elements) {
    if (type !== 'way' || !Array.isArray(nodes) || !nodes.length) continue;
    if (!Object.hasOwn(config.ROAD, tags?.highway ?? '') && tags?.building === undefined) continue;
    const geometry = nodes.map((ref) => at.get(ref));
    if (geometry.some((p) => !p)) continue;
    const touches = geometry.length === 1
      ? crosses(geometry[0], geometry[0], box)
      : geometry.some((p, i) => i > 0 && crosses(geometry[i - 1], p, box));
    if (touches) elements.push({ type, id, nodes, geometry, tags });
  }
  elements.sort((a, b) => a.id - b.id);
  return { elements };
}

const abortError = () => Object.assign(new Error('The request was cancelled.'), { name: 'AbortError' });

async function ask(fetch, url, init) {
  const response = await fetch(url, init);
  if (response.status !== 200) throw new Error(`status ${response.status}`);
  const data = JSON.parse(await response.text());
  if (!Array.isArray(data?.elements)) throw new Error('no elements list');
  if (data.remark && !data.elements.length) throw new Error(data.remark);
  return data;
}

// One server, given up on after the timeout or when the caller cancels.
// The race covers a request that does not notice it has been aborted.
async function askWithin(url, request, { fetch, ms, signal, setTimer, clearTimer }) {
  const own = new AbortController();
  let stop;
  const stopped = new Promise((resolve, reject) => {
    stop = (error) => {
      own.abort();
      reject(error);
    };
  });
  const cancel = () => stop(abortError());
  const timer = setTimer(() => stop(new Error('timed out')), ms);
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    return await Promise.race([ask(fetch, url, { ...request, signal: own.signal }), stopped]);
  } finally {
    clearTimer(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

export async function fetchStreets(frame, {
  fetch, config, signal,
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
}) {
  const within = { fetch, ms: config.OVERPASS_TIMEOUT_MS, signal, setTimer, clearTimer };
  const query = {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(buildQuery(frame, config))}`,
  };
  const sources = config.OVERPASS_ENDPOINTS.map((url) => ({ url, request: query, shape: (data) => data }));
  if (config.OSM_API_URL) {
    const { south, west, north, east } = boxOf(frame, config.OSM_API_PAD_M);
    const bbox = [west, south, east, north].map((v) => v.toFixed(6)).join(',');
    sources.push({
      url: `${config.OSM_API_URL}?bbox=${bbox}`,
      request: { method: 'GET' },
      shape: (data) => fromOsmApi(data, frame, config),
    });
  }
  const failures = [];
  for (const { url, request, shape } of sources) {
    if (signal?.aborted) throw abortError();
    try {
      return slim(shape(await askWithin(url, request, within)));
    } catch (error) {
      if (signal?.aborted) throw abortError();
      failures.push(`${url}: ${error.message}`);
    }
  }
  throw Object.assign(new Error(`No map-data server answered. ${failures.join('; ')}`), { code: 'MAP_DATA_UNAVAILABLE' });
}
