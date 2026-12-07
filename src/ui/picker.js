// Pick a place: a map to search and move around, and a tap to put the base down.
import {
  map as createMap, tileLayer, layerGroup, circleMarker, rectangle,
} from '../../vendor/leaflet-src.esm.js';
import { makeCache } from '../data/cache.js';
import { makeGeocoder } from '../data/geocode.js';
import { makeFrame, pictureTileUrl } from '../geo.js';
import { messageFor } from '../messages.js';

const MARKUP = `
  <div class="picker-map"></div>
  <div class="picker-top">
    <form class="search">
      <input type="search" placeholder="Zip code or address" aria-label="Zip code or address" autocomplete="off" enterkeyhint="search">
      <button type="submit">Go</button>
    </form>
    <div class="switch" role="group" aria-label="Map style">
      <button type="button" data-layer="satellite" aria-pressed="true">Satellite</button>
      <button type="button" data-layer="streets" aria-pressed="false">Streets</button>
    </div>
    <button type="button" class="locate">Use my location</button>
  </div>
  <div class="picker-bottom">
    <p class="message" role="status"></p>
    <p class="prompt">Tap the map to place your base</p>
    <button type="button" class="start" disabled>Start</button>
    <p class="fine">A shared link shows the place it points to.</p>
    <p class="fine">Maps: USGS The National Map · Search: © OpenStreetMap contributors</p>
  </div>
`;

let sessionView = null; // where the map was, even when storage cannot keep it
let geocoder = null; // one per page, so searches stay spaced across visits to the picker

function readView(storage, config) {
  if (sessionView) return sessionView;
  try {
    const view = JSON.parse(storage.getItem(config.STORAGE_KEYS.lastView));
    if ([view?.lat, view?.lon, view?.zoom].every(Number.isFinite)) return view;
  } catch {
    // nothing usable stored
  }
  return null;
}

function pageGeocoder(storage, config) {
  geocoder ??= makeGeocoder({
    fetch: (url) => window.fetch(url, { signal: AbortSignal.timeout(config.SEARCH_TIMEOUT_MS) }),
    cache: makeCache(storage, config.STORAGE_KEYS.searches, config.CACHE_MAX_SEARCHES),
    now: () => Date.now(),
    wait: (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }),
    config,
  });
  return geocoder;
}

export function showPicker(root, { storage, config, initialPlace, message }) {
  const { PICKER, PICKER_MARK } = config;
  const screen = document.createElement('div');
  screen.className = 'screen picker';
  screen.innerHTML = MARKUP;
  root.append(screen);
  const $ = (selector) => screen.querySelector(selector);

  const map = createMap($('.picker-map'), {
    zoomControl: false,
    attributionControl: false,
    maxZoom: PICKER.maxZoom,
    worldCopyJump: true,
  });
  const view = readView(storage, config);
  if (initialPlace) map.setView([initialPlace.lat, initialPlace.lon], PICKER.placeZoom);
  else if (view) map.setView([view.lat, view.lon], view.zoom);
  else map.setView(PICKER.startCenter, PICKER.startZoom);

  const tiles = (url) => tileLayer(url, { maxNativeZoom: PICKER.tileMaxNativeZoom, maxZoom: PICKER.maxZoom });
  // The ready-made satellite tiles stop at tileMaxNativeZoom and blur beyond it,
  // so closer in, sharp squares of the aerial picture are drawn over them as they arrive.
  const sharp = tileLayer('', {
    minZoom: PICKER.tileMaxNativeZoom + 1,
    maxZoom: PICKER.maxZoom,
    tileSize: PICKER.sharpTilePx,
  });
  sharp.getTileUrl = ({ x, y, z }) => pictureTileUrl(x, y, z, PICKER.sharpTilePx);
  const layers = { satellite: layerGroup([tiles(PICKER.satellite), sharp]), streets: tiles(PICKER.streets) };
  layers.satellite.addTo(map);

  const saveView = () => {
    const center = map.getCenter().wrap();
    sessionView = { lat: center.lat, lon: center.lng, zoom: map.getZoom() };
    try {
      storage.setItem(config.STORAGE_KEYS.lastView, JSON.stringify(sessionView));
    } catch {
      // not kept between visits
    }
  };
  map.on('moveend', saveView);

  const say = (text) => { $('.message').textContent = text; };
  say(message ?? '');

  let base = null;
  let marks = [];
  const setBase = (place) => {
    base = place;
    const frame = makeFrame(place, config.AREA_SIZE);
    const half = config.AREA_SIZE / 2;
    const northWest = frame.toLatLon(-half, -half);
    const southEast = frame.toLatLon(half, half);
    marks.forEach((mark) => mark.remove());
    marks = [
      rectangle([[northWest.lat, northWest.lon], [southEast.lat, southEast.lon]],
        { color: PICKER_MARK.color, weight: PICKER_MARK.weight, fill: false, interactive: false }),
      circleMarker([place.lat, place.lon],
        { color: '#000', weight: PICKER_MARK.weight, fillColor: PICKER_MARK.color, fillOpacity: 1, radius: PICKER_MARK.radius, interactive: false }),
    ];
    marks.forEach((mark) => mark.addTo(map));
    $('.prompt').hidden = true;
    $('.start').disabled = false;
  };
  if (initialPlace) setBase({ lat: initialPlace.lat, lon: initialPlace.lon });

  // Leaflet sends no click after a drag or a pinch, so only a still tap lands here.
  map.on('click', (event) => {
    const point = event.latlng.wrap();
    say('');
    setBase({ lat: point.lat, lon: point.lng });
  });

  screen.querySelectorAll('.switch button').forEach((button) => {
    button.addEventListener('click', () => {
      for (const [name, layer] of Object.entries(layers)) {
        if (name === button.dataset.layer) layer.addTo(map);
        else layer.remove();
      }
      screen.querySelectorAll('.switch button').forEach((other) => {
        other.setAttribute('aria-pressed', String(other === button));
      });
    });
  });

  let gone = false;
  const goTo = (lat, lon) => map.setView([lat, lon], PICKER.placeZoom);

  const input = $('.search input');
  const go = $('.search button');
  $('.search').addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value;
    if (go.disabled || !text.trim()) return;
    input.disabled = true;
    go.disabled = true;
    say('');
    try {
      const found = await pageGeocoder(storage, config).search(text);
      if (gone) return;
      if (found) goTo(found.lat, found.lon);
      else say(messageFor('NOT_FOUND'));
    } catch (error) {
      if (!gone) say(messageFor(error.code));
    } finally {
      input.disabled = false;
      go.disabled = false;
    }
  });

  // Location is asked for here and nowhere else.
  $('.locate').addEventListener('click', () => {
    say('');
    const failed = () => { if (!gone) say(messageFor('LOCATION_UNAVAILABLE')); };
    if (!navigator.geolocation) {
      failed();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { if (!gone) goTo(coords.latitude, coords.longitude); },
      failed,
      { timeout: config.LOCATION_TIMEOUT_MS },
    );
  });

  const result = new Promise((resolve) => {
    $('.start').addEventListener('click', () => { if (base) resolve(base); });
  });

  return {
    result,
    destroy() {
      if (gone) return;
      gone = true;
      saveView();
      map.remove();
      screen.remove();
    },
  };
}
