// Streets and buildings of a play area from the public Overpass servers.

export function buildQuery(frame, config) {
  const half = frame.size / 2;
  const southWest = frame.toLatLon(-half, half);
  const northEast = frame.toLatLon(half, -half);
  const box = [southWest.lat, southWest.lon, northEast.lat, northEast.lon].map((v) => v.toFixed(6)).join(',');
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
async function askWithin(url, body, { fetch, ms, signal, setTimer, clearTimer }) {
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
    const init = {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: own.signal,
    };
    return await Promise.race([ask(fetch, url, init), stopped]);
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
  const body = `data=${encodeURIComponent(buildQuery(frame, config))}`;
  const failures = [];
  for (const url of config.OVERPASS_ENDPOINTS) {
    if (signal?.aborted) throw abortError();
    try {
      const data = await askWithin(url, body, {
        fetch, ms: config.OVERPASS_TIMEOUT_MS, signal, setTimer, clearTimer,
      });
      return slim(data);
    } catch (error) {
      if (signal?.aborted) throw abortError();
      failures.push(`${url}: ${error.message}`);
    }
  }
  throw Object.assign(new Error(`No map-data server answered. ${failures.join('; ')}`), { code: 'MAP_DATA_UNAVAILABLE' });
}
