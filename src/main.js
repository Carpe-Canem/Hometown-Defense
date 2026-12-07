// Reads the address and starts the game.
import { CONFIG } from './config.js';
import { startGame } from './game.js';

const PICTURES = { 'grid-portland': 'assets/dev/grid-portland.jpg', 'suburb-plano': null };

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

async function start() {
  const params = new URLSearchParams(location.search);
  const name = Object.hasOwn(PICTURES, params.get('fixture') ?? '') ? params.get('fixture') : 'grid-portland';
  const stress = readStress(params);
  const config = pageConfig(stress);

  const response = await fetch(`tests/fixtures/${name}.json`);
  if (!response.ok) throw new Error(`Could not load the sample (${response.status}).`);
  const sample = await response.json();
  const game = await startGame({ osm: sample.osm, center: sample.center, picture: PICTURES[name], config, stress });
  if (game.error) throw new Error(`This sample does not make a level: ${game.error}`);
}

start().catch((error) => {
  document.getElementById('status').textContent = error.message;
  console.error(error);
});
