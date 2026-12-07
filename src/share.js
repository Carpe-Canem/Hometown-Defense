// A place to the part of the address after '#', and back. Pure.

const FRAGMENT = /^#p=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/;

export function placeKey(place, config) {
  return `${place.lat.toFixed(config.SHARE_DECIMALS)},${place.lon.toFixed(config.SHARE_DECIMALS)}`;
}

export function encodePlace(place, config) {
  return `#p=${placeKey(place, config)}`;
}

export function decodePlace(hash, config) {
  const match = FRAGMENT.exec(hash ?? '');
  if (!match) return null;
  const round = (text) => Number(Number(text).toFixed(config.SHARE_DECIMALS));
  const lat = round(match[1]);
  const lon = round(match[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}
