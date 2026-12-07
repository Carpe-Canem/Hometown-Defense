// The flow between screens: warning, picker, loading, game. And the development addresses.
import { CONFIG } from './config.js';
import { startGame } from './game.js';
import { messageFor } from './messages.js';
import { encodePlace, decodePlace, placeKey } from './share.js';
import { showLoading, loadPlace } from './ui/loading.js';
import { showPicker } from './ui/picker.js';
import { showWarning } from './ui/warning.js';

const PICTURES = { 'grid-portland': 'assets/dev/grid-portland.jpg', 'suburb-plano': null };

const $ = (id) => document.getElementById(id);

// ?stress=1[&n=500][&scale=3]
function readStress(params) {
  const scale = Number(params.get('scale'));
  const n = Number.parseInt(params.get('n'), 10);
  return {
    on: params.get('stress') === '1',
    count: Math.min(n >= 0 ? n : CONFIG.MAX_ZOMBIES, CONFIG.ZOMBIE_CAPACITY),
    scale: scale > 0 ? scale : CONFIG.ZOMBIE_SCALE,
  };
}

// The settings for this page load. In the stress test nothing can hurt the base.
function pageConfig(stress) {
  const config = { ...CONFIG, ZOMBIE_SCALE: stress.scale };
  if (stress.on) {
    config.ZOMBIE = Object.fromEntries(
      Object.entries(CONFIG.ZOMBIE).map(([type, stats]) => [type, { ...stats, baseDamage: 0 }]),
    );
  }
  return config;
}

// ?fixture=... or ?stress=...: a saved sample straight into the game, with none of the screens.
async function playSample(params) {
  const name = Object.hasOwn(PICTURES, params.get('fixture') ?? '') ? params.get('fixture') : 'grid-portland';
  const stress = readStress(params);
  const config = pageConfig(stress);

  const response = await fetch(`tests/fixtures/${name}.json`);
  if (!response.ok) throw new Error(`Could not load the sample (${response.status}).`);
  const sample = await response.json();
  const storage = deviceStorage();
  let game = null;
  const play = async () => {
    game = await startGame({
      osm: sample.osm,
      center: sample.center,
      picture: PICTURES[name],
      config,
      stress,
      storage,
      onReplay: () => {
        game.destroy();
        play().catch(report);
      },
    });
    if (game.error) throw new Error(`This sample does not make a level: ${game.error}`);
  };
  await play();
}

// A failure with no screen to go back to: say it on the page.
function report(error) {
  $('message').textContent = error.message;
  $('message').hidden = false;
  document.body.classList.remove('menu');
  console.error(error);
}

// The device's storage, or nothing kept where the browser forbids it.
function deviceStorage() {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}

async function playPlaces() {
  const storage = deviceStorage();
  const root = $('screen');
  const setHash = (hash) => history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
  // The game and its readouts are hidden, but keep their size, while a screen is up.
  const menu = (on) => document.body.classList.toggle('menu', on);
  let building = Promise.resolve(); // one game is built at a time on the one canvas
  let onScreen = null; // the key of the place being shown, loaded or played
  const showing = (place) => { onScreen = place ? placeKey(place, CONFIG) : null; };

  // A link pasted into the open page: start over, so the picker opens there.
  // The page's own address updates go through replaceState, which sends no such event.
  window.addEventListener('hashchange', () => {
    const place = decodePlace(location.hash, CONFIG);
    if (place && placeKey(place, CONFIG) !== onScreen) location.reload();
  });

  function pick(options = {}) {
    menu(true);
    showing(options.initialPlace);
    if (!options.initialPlace) setHash(''); // no place to show: no old one left in the address
    const picker = showPicker(root, { storage, config: CONFIG, ...options });
    picker.result.then((picked) => {
      picker.destroy();
      // Rounded as in a shared link, so the sender and the receiver get the same level.
      load(decodePlace(encodePlace(picked, CONFIG), CONFIG));
    });
  }

  function load(place) {
    showing(place);
    const abort = new AbortController();
    const { signal } = abort;
    const panel = showLoading(root, {
      onCancel: () => {
        abort.abort();
        panel.destroy();
        pick();
      },
    });
    let game = null;
    let loaded = null; // what the game was built from, to build it again

    const newPlace = () => {
      game.destroy();
      pick();
    };

    // The same place again, from what is already here: no map service is asked.
    const replay = async () => {
      // A picture the game could not draw is not asked for a second time.
      const data = game.hasPicture || !loaded.picture
        ? loaded
        : { ...loaded, picture: null, notice: messageFor('PICTURE_FAILED') };
      game.destroy();
      try {
        game = await build(data);
      } catch (error) {
        console.warn(error);
        pick({ message: messageFor(error.code) });
      }
    };

    // A game for the loaded data, or null if the player went back in the meantime.
    const build = (data) => {
      const turn = building.then(async () => {
        if (signal.aborted) return null;
        const built = await startGame({
          ...data,
          config: CONFIG,
          storage,
          link: `${location.origin}${location.pathname}${encodePlace(place, CONFIG)}`,
          onReplay: replay,
          onNewPlace: newPlace,
        });
        if (!signal.aborted) return built;
        built.destroy?.();
        return null;
      });
      building = turn.catch(() => null);
      return turn;
    };

    const attempt = async () => {
      try {
        const data = await loadPlace(place, {
          fetch: (url, init) => window.fetch(url, init),
          storage,
          config: CONFIG,
          signal,
          onProgress: panel.set,
        });
        panel.set('Building the level…');
        loaded = data;
        game = await build(data);
        if (!game) return;
        panel.destroy();
        if (game.error) {
          pick({ message: messageFor(game.error) });
          return;
        }
        menu(false);
        setHash(encodePlace(place, CONFIG));
      } catch (error) {
        if (signal.aborted) return;
        console.warn(error);
        if (error.code === 'MAP_DATA_UNAVAILABLE') {
          panel.fail(messageFor(error.code), attempt);
        } else {
          panel.destroy();
          pick({ message: messageFor(error.code) });
        }
      }
    };
    attempt();
  }

  menu(true);
  await showWarning(root, { storage, config: CONFIG });
  pick({ initialPlace: decodePlace(location.hash, CONFIG) ?? undefined });
}

const params = new URLSearchParams(location.search);
const start = params.has('fixture') || params.has('stress') ? playSample(params) : playPlaces();

start.catch(report);
