// Fetching a place (from the device if it is there), and the panel shown meanwhile.
import { makeCache } from '../data/cache.js';
import { fetchStreets } from '../data/overpass.js';
import { loadPicture as browserLoadPicture } from '../data/picture.js';
import { makeFrame } from '../geo.js';
import { messageFor } from '../messages.js';
import { placeKey } from '../share.js';

const abortError = () => Object.assign(new Error('The load was cancelled.'), { name: 'AbortError' });

export async function loadPlace(place, {
  fetch, storage, config, signal, onProgress = () => {}, loadPicture = browserLoadPicture,
}) {
  const check = () => {
    if (signal?.aborted) throw abortError();
  };
  check();

  const cache = makeCache(storage, config.STORAGE_KEYS.places, config.CACHE_MAX_PLACES);
  const id = placeKey(place, config);
  const frame = makeFrame(place, config.AREA_SIZE);
  const url = frame.pictureUrl(config.PICTURE_PX);

  const own = new AbortController(); // stops both requests: on cancel, or when the streets fail
  let cancelled;
  const cancel = new Promise((resolve, reject) => { cancelled = reject; });
  const onAbort = () => {
    own.abort();
    cancelled(abortError());
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  const streets = async () => {
    const kept = cache.get(id);
    if (Array.isArray(kept?.elements)) return kept;
    const osm = await fetchStreets(frame, { fetch, config, signal: own.signal });
    cache.put(id, osm);
    return osm;
  };

  try {
    onProgress('Getting the streets…');
    const picture = loadPicture(url, { signal: own.signal }).catch(() => ({ image: null, reason: 'PICTURE_FAILED' }));
    const osm = await Promise.race([streets(), cancel]);
    check();
    onProgress('Getting the satellite picture…');
    const { reason } = await Promise.race([picture, cancel]);
    check();
    return { osm, center: place, picture: reason ? null : url, notice: reason ? messageFor(reason) : '' };
  } catch (error) {
    own.abort();
    check();
    throw error;
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}

const MARKUP = `
  <p class="step" role="status"></p>
  <div class="row">
    <button type="button" class="retry" hidden>Try again</button>
    <button type="button" class="back">Back</button>
  </div>
`;

// set(text) shows the current step; fail(text, onRetry) shows a message with "Try again".
export function showLoading(root, { onCancel }) {
  const screen = document.createElement('div');
  screen.className = 'screen centered';
  screen.innerHTML = MARKUP;
  const step = screen.querySelector('.step');
  const retry = screen.querySelector('.retry');
  let again = null;
  retry.addEventListener('click', () => {
    retry.hidden = true;
    again?.();
  });
  screen.querySelector('.back').addEventListener('click', () => onCancel());
  root.append(screen);

  return {
    set(text) {
      step.textContent = text;
    },
    fail(text, onRetry) {
      step.textContent = text;
      again = onRetry;
      retry.hidden = false;
    },
    destroy() {
      screen.remove();
    },
  };
}
