// Address and zip search with OpenStreetMap's Nominatim: spaced out, and remembered on the device.

const unavailable = (cause) => Object.assign(new Error('Search is not available.', { cause }), { code: 'SEARCH_UNAVAILABLE' });

export function makeGeocoder({ fetch, cache, now, wait, config }) {
  let nextAt = -Infinity; // earliest time the next request may be sent

  async function ask(text) {
    const time = now();
    const at = Math.max(time, nextAt);
    nextAt = at + config.NOMINATIM_MIN_INTERVAL_MS;
    if (at > time) await wait(at - time);
    const query = new URLSearchParams({ q: text, format: 'jsonv2', limit: '1', countrycodes: 'us' });
    const response = await fetch(`${config.NOMINATIM_URL}?${query}`);
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    const list = await response.json();
    if (!Array.isArray(list)) throw new Error('not a list');
    if (!list.length) return null;
    const lat = Number.parseFloat(list[0].lat);
    const lon = Number.parseFloat(list[0].lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error('no position');
    return { lat, lon, label: String(list[0].display_name ?? '') };
  }

  return {
    async search(text) {
      const query = text.trim();
      if (!query) return null;
      const id = query.toLowerCase();
      const kept = cache.get(id);
      if (kept) return kept.result;
      let result;
      try {
        result = await ask(query);
      } catch (error) {
        throw unavailable(error);
      }
      cache.put(id, { result }); // wrapped, so "nothing found" differs from "not kept"
      return result;
    },
  };
}
