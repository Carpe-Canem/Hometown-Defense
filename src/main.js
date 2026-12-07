// The flow between screens: warning, picker, loading, game. And the development addresses.
import { CONFIG } from './config.js';
import { startGame } from './game.js';
import { messageFor } from './messages.js';
import { encodePlace, decodePlace } from './share.js';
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
  const game = await startGame({ osm: sample.osm, center: sample.center, picture: PICTURES[name], config, stress });
  if (game.error) throw new Error(`This sample does not make a level: ${game.error}`);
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

  function pick(options = {}) {
    menu(true);
    const picker = showPicker(root, { storage, config: CONFIG, ...options });
    picker.result.then((picked) => {
      picker.destroy();
      // Rounded as in a shared link, so the sender and the receiver get the same level.
      load(decodePlace(encodePlace(picked, CONFIG), CONFIG));
    });
  }

  function load(place) {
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

    const newPlace = () => {
      game.destroy();
      setHash('');
      pick();
    };

    // A game for the loaded data, or null if the player went back in the meantime.
    const build = (data) => {
      const turn = building.then(async () => {
        if (signal.aborted) return null;
        const built = await startGame({ ...data, config: CONFIG, onNewPlace: newPlace });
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

start.catch((error) => {
  $('message').textContent = error.message;
  $('message').hidden = false;
  document.body.classList.remove('menu');
  console.error(error);
});
