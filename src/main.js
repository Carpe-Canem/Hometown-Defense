// Development page: load a saved sample, run the loop, handle input.
import { CONFIG } from './config.js';
import { makeFrame } from './geo.js';
import { generateLevel } from './levelgen/index.js';
import { buildNetwork } from './levelgen/network.js';
import { buildingOutlines } from './levelgen/positions.js';
import { createSim } from './sim/sim.js';
import { makeRng } from './sim/rng.js';
import { makeCamera, makeStepper, makeFrameMeter } from './render/camera.js';
import { createRenderer } from './render/renderer.js';

const PICTURES = { 'grid-portland': 'assets/dev/grid-portland.jpg', 'suburb-plano': null };
const CYCLE = [null, 'rifle', 'mg', 'molotov'];
const NAMES = { rifle: 'Rifle', mg: 'Machine gun', molotov: 'Molotov' };

const $ = (id) => document.getElementById(id);

function plainMapData(osm, frame, config) {
  const network = buildNetwork(osm, frame, config);
  return {
    streets: network.segs.map((s) => ({ a: network.nodes.get(s.a), b: network.nodes.get(s.b), kind: s.kind })),
    outlines: buildingOutlines(osm, frame),
  };
}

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

// Puts a defense on every position and returns a function that keeps `count` zombies alive.
function stressTest(sim, level, config, count) {
  level.positions.forEach((position, i) => sim.build(position.id, CYCLE[1 + (i % (CYCLE.length - 1))]));
  const rng = makeRng(config.STRESS_SEED);
  return () => {
    while (sim.state.aliveCount < count) {
      const lane = level.lanes[rng.int(level.lanes.length)];
      const roll = rng.next();
      let type = 'walker';
      if (roll < config.STRESS_BRUTE_SHARE) type = 'brute';
      else if (roll < config.STRESS_BRUTE_SHARE + config.RUNNER_SHARE) type = 'runner';
      if (sim.spawn(type, lane.id, rng.next() * lane.length) < 0) return;
    }
  };
}

// Drag pans, two fingers or the wheel zoom, a still press is a tap.
function listen(canvas, camera, onTap) {
  const pointers = new Map();
  let travelled = 0;
  let pinched = false;

  const at = (event) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const pair = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    if (!pointers.size) {
      travelled = 0;
      pinched = false;
    }
    pointers.set(event.pointerId, at(event));
    if (pointers.size > 1) pinched = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    const old = pointers.get(event.pointerId);
    if (!old) return;
    const now = at(event);
    if (pointers.size === 1) {
      travelled += Math.hypot(now.x - old.x, now.y - old.y);
      camera.panBy(now.x - old.x, now.y - old.y);
      pointers.set(event.pointerId, now);
      return;
    }
    const before = pair();
    pointers.set(event.pointerId, now);
    const after = pair();
    if (before.d > 0 && after.d > 0) camera.zoomAt(after.d / before.d, before.x, before.y);
    camera.panBy(after.x - before.x, after.y - before.y);
  });
  const lift = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && !pointers.size && !pinched && travelled < CONFIG.TAP_SLOP_PX) onTap(at(event));
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const p = at(event);
    const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    camera.zoomAt(Math.exp(-pixels * CONFIG.WHEEL_ZOOM), p.x, p.y);
  }, { passive: false });
}

async function start() {
  const params = new URLSearchParams(location.search);
  const name = Object.hasOwn(PICTURES, params.get('fixture') ?? '') ? params.get('fixture') : 'grid-portland';
  const stress = readStress(params);
  const config = pageConfig(stress);

  const response = await fetch(`tests/fixtures/${name}.json`);
  if (!response.ok) throw new Error(`Could not load the sample (${response.status}).`);
  const sample = await response.json();
  const level = generateLevel(sample.osm, sample.center, { x: 0, y: 0 }, config);
  if (level.error) throw new Error(`This sample does not make a level: ${level.error}`);

  const canvas = $('game');
  const host = canvas.parentElement;
  const map = plainMapData(sample.osm, makeFrame(sample.center, config.AREA_SIZE), config);
  const renderer = await createRenderer(canvas, level, PICTURES[name], { map, config });
  const sim = createSim(stress.on ? { ...level, startMoney: Number.MAX_SAFE_INTEGER } : level, config);
  const refill = stress.on ? stressTest(sim, level, config, stress.count) : () => {};
  refill();
  const camera = makeCamera(host.clientWidth, host.clientHeight, level.size);
  const stepper = makeStepper(config);
  let speed = 1;
  let paused = false;
  let message = '';

  const cycleDefense = (position) => {
    const defense = sim.state.defenses.find((d) => d.positionId === position.id);
    const next = CYCLE[(CYCLE.indexOf(defense?.type ?? null) + 1) % CYCLE.length];
    if (defense && !sim.sell(position.id)) return;
    if (!next) message = 'Sold';
    else if (sim.build(position.id, next)) message = `Built: ${NAMES[next]}`;
    else message = `Cannot build ${NAMES[next]} ($${config.DEFENSE[next].cost})`;
  };

  listen(canvas, camera, (point) => {
    let best = null;
    let reach = Math.max(config.TAP_REACH_PX, config.RENDER.ringRadius * camera.ppm);
    for (const position of level.positions) {
      const screen = camera.worldToScreen(position.x, position.y);
      const d = Math.hypot(screen.sx - point.x, screen.sy - point.y);
      if (d <= reach) {
        best = position;
        reach = d;
      }
    }
    if (best) cycleDefense(best);
  });

  $('wave').addEventListener('click', () => { message = sim.startNextWave() ? '' : 'Not now'; });
  $('speed').addEventListener('click', () => {
    speed = speed === 1 ? 2 : 1;
    $('speed').textContent = `${speed}x`;
  });
  $('pause').addEventListener('click', () => {
    paused = !paused;
    $('pause').textContent = paused ? 'Resume' : 'Pause';
  });

  new ResizeObserver(() => {
    renderer.resize();
    camera.resize(host.clientWidth, host.clientHeight);
  }).observe(host);

  const status = () => {
    const s = sim.state;
    const end = s.result ? ` · ${s.result === 'won' ? 'YOU WON' : 'OVERRUN'}` : '';
    const money = stress.on ? 'stress test' : `$${s.money}`;
    return `Base ${Math.max(0, s.baseHealth)} · ${money} · Wave ${s.wave}/${level.waves.length}`
      + ` · Zombies ${s.aliveCount}${end}${message ? ` · ${message}` : ''}`;
  };

  const meter = makeFrameMeter(config.FRAME_WINDOW_MS);
  document.addEventListener('visibilitychange', () => meter.reset());
  let readoutAt = 0;
  const readout = () => {
    const { fps, low } = meter.stats();
    $('readout').textContent = `${fps.toFixed(0)} fps · slowest 1% ${low.toFixed(0)} fps`
      + ` · ${sim.state.aliveCount} zombies · ${canvas.width}×${canvas.height}`;
  };

  let last = performance.now();
  let shown = '';
  const frame = (now) => {
    const elapsed = now - last;
    last = now;
    if (elapsed > 0) meter.add(elapsed);
    if (!paused) {
      for (let steps = stepper.advance(elapsed, speed); steps > 0; steps--) {
        sim.step();
        refill();
      }
    }
    if (now - readoutAt >= config.READOUT_EVERY_MS) {
      readoutAt = now;
      readout();
    }
    renderer.draw(sim, camera);
    const text = status();
    if (text !== shown) {
      shown = text;
      $('status').textContent = text;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((error) => {
  $('status').textContent = error.message;
  console.error(error);
});
