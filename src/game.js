// One game on the page: build the level, run the loop, handle input.
import { CONFIG } from './config.js';
import { makeFrame } from './geo.js';
import { generateLevel } from './levelgen/index.js';
import { buildNetwork } from './levelgen/network.js';
import { buildingOutlines } from './levelgen/positions.js';
import { createSim } from './sim/sim.js';
import { makeRng } from './sim/rng.js';
import { makeCamera, makeStepper, makeFrameMeter } from './render/camera.js';
import { createRenderer } from './render/renderer.js';
import { messageFor } from './messages.js';
import { createHud } from './ui/hud.js';
import { createBuildMenu } from './ui/buildmenu.js';
import { createHordeMarks } from './ui/hordemarks.js';
import { findHordes } from './play/hordes.js';
import { showPauseMenu } from './ui/pausemenu.js';
import { showEnd } from './ui/endscreen.js';
import { scoreOf, recordScore } from './play/score.js';
import { makeCache } from './data/cache.js';
import { placeKey } from './share.js';
import { menuFor } from './play/menu.js';

const STRESS_ARMS = ['rifle', 'mg', 'molotov']; // in turn, over the positions

const $ = (id) => document.getElementById(id);

function plainMapData(osm, frame, config) {
  const network = buildNetwork(osm, frame, config);
  return {
    streets: network.segs.map((s) => ({ a: network.nodes.get(s.a), b: network.nodes.get(s.b), kind: s.kind })),
    outlines: buildingOutlines(osm, frame),
  };
}

// Puts a defense on every position and returns a function that keeps `count` zombies alive.
function stressTest(sim, level, config, count) {
  level.positions.forEach((position, i) => sim.build(position.id, STRESS_ARMS[i % STRESS_ARMS.length]));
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
function listen(canvas, camera, onTap, signal) {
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
  }, { signal });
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
  }, { signal });
  const lift = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && !pointers.size && !pinched && travelled < CONFIG.TAP_SLOP_PX) onTap(at(event));
  };
  canvas.addEventListener('pointerup', lift, { signal });
  canvas.addEventListener('pointercancel', lift, { signal });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const p = at(event);
    const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    camera.zoomAt(Math.exp(-pixels * CONFIG.WHEEL_ZOOM), p.x, p.y);
  }, { passive: false, signal });
}

// picture: the address of the aerial picture, or null for the plain map.
// `link` is the full address of this place, or null. Without `onNewPlace` there is no way to another.
// Resolves to { destroy, hasPicture } or, with the page untouched, to { error } when the place makes no level.
export async function startGame({
  osm, center, picture, config, stress = null, notice = '', storage, link = null, onReplay, onNewPlace,
}) {
  const level = generateLevel(osm, center, { x: 0, y: 0 }, config);
  if (level.error) return { error: level.error };
  const stressed = Boolean(stress?.on);

  const canvas = $('game');
  const host = canvas.parentElement;
  const map = plainMapData(osm, makeFrame(center, config.AREA_SIZE), config);
  const renderer = await createRenderer(canvas, level, picture, { map, config });
  const sim = createSim(stressed ? { ...level, startMoney: Number.MAX_SAFE_INTEGER } : level, config);
  const refill = stressed ? stressTest(sim, level, config, stress.count) : () => {};
  refill();
  const camera = makeCamera(host.clientWidth, host.clientHeight, level.size);
  camera.cover(level.base.x, level.base.y);
  const stepper = makeStepper(config);
  const controls = new AbortController(); // aborting it removes every listener added here
  const { signal } = controls;
  let speed = config.SPEEDS[0];
  let pauseMenu = null; // the game stands still while it is open
  let endScreen = null;
  const resume = () => {
    pauseMenu?.destroy();
    pauseMenu = null;
    $('hud').inert = false;
  };
  const pause = () => {
    if (pauseMenu || endScreen) return;
    select(null);
    $('hud').inert = true; // the bars behind the menu take no key or tap
    pauseMenu = showPauseMenu($('ui'), {
      inGame: !sim.state.result,
      link,
      onResume: resume,
      onRestart: onReplay,
      onNewPlace,
    });
  };
  const hud = createHud($('hud'), {
    onNextWave: () => sim.startNextWave(),
    onSpeed: () => { speed = config.SPEEDS[(config.SPEEDS.indexOf(speed) + 1) % config.SPEEDS.length]; },
    onPause: pause,
  });

  // Once, when the game is decided. The stress test is never decided on screen.
  const finish = () => {
    if (endScreen || stressed || !sim.state.result) return;
    const { result, baseHealth, money, step, wavesCleared, kills } = sim.state;
    select(null);
    resume();
    const score = scoreOf({ result, baseHealth, money, steps: step, wavesCleared }, config);
    const scores = makeCache(storage, config.STORAGE_KEYS.scores, config.CACHE_MAX_SCORES);
    const { best, isBest } = recordScore(scores, placeKey(level.center, config), score);
    endScreen = showEnd($('ui'), {
      result,
      score,
      best,
      isBest,
      stats: { wavesCleared, waves: level.waves.length, kills, baseHealth, seconds: step * config.STEP },
      link,
      onReplay,
      onNewPlace,
    });
  };

  const marks = createHordeMarks($('ui'));
  let hordes = [];
  let hordesAt = -Infinity;

  // The build menu follows the selected position; the renderer marks it.
  let selected = null;
  let mark = null;
  let asked = ''; // what the menu was last worked out from
  let shown = ''; // what it shows
  const refreshMenu = () => {
    if (!selected) return;
    const defense = sim.state.defenses.find((d) => d.positionId === selected.id) ?? null;
    const from = `${selected.id}|${sim.state.money}|${defense?.type}|${defense?.level}`;
    if (from === asked) return;
    asked = from;
    const model = menuFor(defense, sim.state.money, config);
    mark = { x: selected.x, y: selected.y, range: model.range ?? 0 };
    const answer = JSON.stringify(model);
    if (answer === shown) return;
    shown = answer;
    menu.show(model);
  };
  const select = (position) => {
    selected = position;
    asked = '';
    shown = '';
    if (selected) {
      refreshMenu();
    } else {
      mark = null;
      menu.hide();
    }
  };
  const command = (done) => {
    if (!done) hud.toast('Not enough money');
    refreshMenu();
  };
  const menu = createBuildMenu($('ui'), {
    onBuild: (type) => command(sim.build(selected.id, type)),
    onUpgrade: () => command(sim.upgrade(selected.id)),
    onSell: () => {
      sim.sell(selected.id);
      refreshMenu();
    },
    onClose: () => select(null),
  });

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
    select(best);
  }, signal);

  const observer = new ResizeObserver(() => {
    renderer.resize();
    camera.resize(host.clientWidth, host.clientHeight);
  });
  observer.observe(host);

  $('message').hidden = true;
  $('credit').textContent = renderer.hasPicture
    ? 'Imagery: USGS, USDA (The National Map) · © OpenStreetMap contributors'
    : '© OpenStreetMap contributors';
  const opening = picture && !renderer.hasPicture ? messageFor('PICTURE_FAILED') : notice;
  if (opening) hud.toast(opening, config.NOTICE_MS);

  const view = () => {
    const s = sim.state;
    return {
      baseHealth: s.baseHealth,
      baseMax: level.baseHealth,
      money: stressed ? 'stress test' : s.money,
      wave: s.wave,
      waves: level.waves.length,
      alive: s.aliveCount,
      canStartWave: sim.canStartNextWave(),
      speed,
    };
  };

  const showReadout = stressed || new URLSearchParams(location.search).get('fps') === '1';
  const meter = makeFrameMeter(config.FRAME_WINDOW_MS);
  document.addEventListener('visibilitychange', () => meter.reset(), { signal });
  let readoutAt = 0;
  const readout = () => {
    const { fps, low } = meter.stats();
    $('readout').textContent = `${fps.toFixed(0)} fps · slowest 1% ${low.toFixed(0)} fps`
      + ` · ${sim.state.aliveCount} zombies · ${canvas.width}×${canvas.height}`;
  };

  let last = performance.now();
  let request = 0;
  const frame = (now) => {
    const elapsed = now - last;
    last = now;
    if (elapsed > 0) meter.add(elapsed);
    if (!pauseMenu) {
      for (let steps = stepper.advance(elapsed, speed); steps > 0; steps--) {
        sim.step();
        refill();
      }
    }
    if (showReadout && now - readoutAt >= config.READOUT_EVERY_MS) {
      readoutAt = now;
      readout();
    }
    const events = sim.drainEvents();
    for (const event of events) {
      if (event.kind === 'waveCleared') {
        hud.toast(`Wave ${event.wave} ${event.early ? 'bonus' : 'cleared'}  +$${config.WAVE_BONUS}`);
      }
    }
    refreshMenu();
    renderer.draw(sim, camera, events, mark);
    hud.update(view());
    if (now - hordesAt >= config.HORDE_EVERY_MS) {
      hordesAt = now;
      hordes = findHordes(sim.state, level.lanes, config);
    }
    // Counts sit on the hordes only while the zombies are too small to be seen for themselves.
    const small = config.ZOMBIE.walker.radius * config.ZOMBIE_SCALE * camera.ppm < config.HORDE_MARK_BELOW_PX;
    marks.update(hordes, camera, hud.box(), small);
    finish();
    request = requestAnimationFrame(frame);
  };
  request = requestAnimationFrame(frame);

  return {
    hasPicture: renderer.hasPicture,
    destroy() {
      if (signal.aborted) return;
      controls.abort();
      cancelAnimationFrame(request);
      observer.disconnect();
      renderer.destroy();
      hud.destroy();
      menu.destroy();
      marks.destroy();
      resume();
      endScreen?.destroy();
      // Destroying the renderer loses the canvas's WebGL context for good: the next game gets a new one.
      canvas.replaceWith(canvas.cloneNode(false));
      $('readout').textContent = '';
    },
  };
}
