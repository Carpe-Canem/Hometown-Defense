// PixiJS drawing of a level and a running simulation. Placeholder art: plain shapes only.
import {
  Application, Container, Graphics, Particle, ParticleContainer, RenderTexture, Sprite, Texture,
} from '../../vendor/pixi.min.mjs';
import { CONFIG } from '../config.js';
import { ZOMBIE_TYPES } from '../sim/sim.js';

const STYLE = CONFIG.RENDER;

let kept = null; // the last picture that loaded, so playing a place again asks no map service for it

function loadImage(url) {
  if (kept?.url === url) return Promise.resolve(kept.image);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      kept = { url, image };
      resolve(image);
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function discTexture(px) {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2);
  ctx.fill();
  return Texture.from(canvas);
}

const flat = (points) => points.flatMap((p) => [p.x, p.y]);

const segment = (g, a, b) => g.moveTo(a.x, a.y).lineTo(b.x, b.y);

// Lanes share streets: draw each stretch once, so the tint stays even.
function tintLanes(g, lanes) {
  const drawn = new Set();
  for (const lane of lanes) {
    for (let i = 0; i < lane.kinds.length; i++) {
      const a = lane.points[i];
      const b = lane.points[i + 1];
      const key = [`${a.x},${a.y}`, `${b.x},${b.y}`].sort().join(' ');
      if (drawn.has(key)) continue;
      drawn.add(key);
      segment(g, a, b);
    }
  }
  g.stroke({ width: STYLE.laneWidth, color: STYLE.lane, alpha: STYLE.laneAlpha });
}

// Dark ground, streets at their width and building outlines, for when there is no picture.
function plainMap(level, map) {
  const g = new Graphics();
  const half = level.size / 2;
  g.rect(-half, -half, level.size, level.size).fill(STYLE.ground);
  const streets = map?.streets ?? level.lanes.flatMap((lane) => lane.kinds.map((kind, i) => (
    { a: lane.points[i], b: lane.points[i + 1], kind })));
  for (const s of streets) {
    segment(g, s.a, s.b).stroke({ width: CONFIG.ROAD[s.kind].halfWidth * 2, color: STYLE.street, cap: 'round' });
  }
  for (const b of map?.outlines ?? level.buildings) {
    if (b.outline) g.poly(flat(b.outline)).stroke({ width: STYLE.outlineWidth, color: STYLE.outline });
  }
  return g;
}

function markers(level) {
  const g = new Graphics();
  tintLanes(g, level.lanes);
  for (const p of level.positions) { // dark edge under the ring so it reads on pale roofs
    g.circle(p.x, p.y, STYLE.ringRadius).stroke({ width: STYLE.ringWidth * 2, color: STYLE.ringEdge })
      .circle(p.x, p.y, STYLE.ringRadius).stroke({ width: STYLE.ringWidth, color: STYLE.ring, alpha: STYLE.ringAlpha });
  }
  segment(g, level.base, level.baseRoadPoint).stroke({ width: STYLE.baseConnectorWidth, color: STYLE.base });
  const { x, y } = level.base;
  const r = STYLE.baseRadius;
  g.poly([x, y - r, x + r, y, x, y + r, x - r, y]).fill(STYLE.base);
  return g;
}

// options.map: { streets: [{a, b, kind}], outlines: [{outline}] } for the plain map.
// options.config: a config copy, e.g. with a different ZOMBIE_SCALE.
export async function createRenderer(canvas, level, pictureUrl, { map, config = CONFIG } = {}) {
  const host = canvas.parentElement;
  const app = new Application();
  await app.init({
    canvas,
    width: host.clientWidth,
    height: host.clientHeight,
    resolution: Math.min(window.devicePixelRatio || 1, CONFIG.MAX_PIXEL_RATIO),
    autoDensity: true,
    antialias: true,
    background: STYLE.background,
    preference: 'webgl',
    autoStart: false,
  });

  const half = level.size / 2;
  const world = new Container(); // everything inside is in world metres
  app.stage.addChild(world);

  const picture = pictureUrl ? await loadImage(pictureUrl) : null;
  const pictureTexture = picture ? Texture.from(picture) : null;
  if (pictureTexture) {
    const sprite = new Sprite(pictureTexture);
    sprite.position.set(-half, -half);
    sprite.setSize(level.size, level.size);
    world.addChild(sprite);
  } else {
    world.addChild(plainMap(level, map));
  }

  // Blood is painted once into one texture covering the play area.
  const blood = RenderTexture.create({ width: CONFIG.BLOOD_TEXTURE_PX, height: CONFIG.BLOOD_TEXTURE_PX });
  app.renderer.render({ container: new Container(), target: blood, clear: true, clearColor: [0, 0, 0, 0] });
  const bloodSprite = new Sprite(blood);
  bloodSprite.position.set(-half, -half);
  bloodSprite.setSize(level.size, level.size);
  const brush = new Graphics();
  const bloodScale = CONFIG.BLOOD_TEXTURE_PX / level.size;

  const stages = [STYLE.damaged, STYLE.burning, STYLE.burnt].map(() => new Graphics());
  const defenses = new Graphics();
  const fires = new Graphics();
  const dot = discTexture(STYLE.zombieTexturePx);
  const zombies = new ParticleContainer({
    texture: dot,
    dynamicProperties: { position: true, vertex: true, color: true, rotation: false, uvs: false },
  });
  const shots = new Graphics();
  const selection = new Graphics();
  world.addChild(bloodSprite, ...stages, markers(level), defenses, fires, zombies, shots, selection);
  // Nothing is drawn outside the play-area square.
  const edge = new Graphics().rect(-half, -half, level.size, level.size).fill(0xffffff);
  world.addChild(edge);
  world.mask = edge;

  const particles = []; // one per zombie slot
  const typeColors = ZOMBIE_TYPES.map((type) => STYLE.zombie[type]);
  let tracers = [];
  let stageKey = null;
  let defenseKey = null;
  let fireKey = null;
  let markKey = null;
  let lastSim = null;

  function splat(x, y) {
    const cx = (x + half) * bloodScale;
    const cy = (y + half) * bloodScale;
    const r = STYLE.bloodRadius * bloodScale;
    brush.circle(cx, cy, r * (0.7 + Math.random() * 0.6));
    for (let k = 0; k < 3; k++) {
      const angle = Math.random() * Math.PI * 2;
      const d = r * (0.8 + Math.random());
      brush.circle(cx + Math.cos(angle) * d, cy + Math.sin(angle) * d, r * (0.2 + Math.random() * 0.3));
    }
  }

  function readEvents(events, now) {
    let painted = false;
    for (const event of events) {
      if (event.kind === 'kill') {
        splat(event.x, event.y);
        painted = true;
      } else if (event.kind === 'shot') {
        tracers.push({ ...event, until: now + STYLE.shotMs });
      }
    }
    if (painted) {
      brush.fill({ color: STYLE.blood, alpha: STYLE.bloodAlpha });
      app.renderer.render({ container: brush, target: blood, clear: false });
      brush.clear();
    }
  }

  function drawBuildings(state) {
    const key = state.buildingStage.join('');
    if (key === stageKey) return;
    stageKey = key;
    const looks = [STYLE.damaged, STYLE.burning, STYLE.burnt];
    stages.forEach((g, stage) => {
      g.clear();
      level.buildings.forEach((b, i) => {
        if (state.buildingStage[i] === stage + 1 && b.outline) g.poly(flat(b.outline)).fill(looks[stage]);
      });
    });
  }

  function drawDefenses(state) {
    const key = state.defenses.map((d) => `${d.positionId}${d.type}${d.level}`).join();
    if (key === defenseKey) return;
    defenseKey = key;
    defenses.clear();
    for (const d of state.defenses) {
      defenses.circle(d.x, d.y, STYLE.defenseRadius).fill(STYLE.defense[d.type]);
      for (let k = 0; k < d.level - 1; k++) {
        defenses.circle(d.x - 1.5 + k * 3, d.y - STYLE.ringRadius - 1.5, STYLE.levelPipRadius).fill(STYLE.ring);
      }
    }
  }

  function drawFires(state, now) {
    const key = state.fires.map((f) => `${f.x},${f.y}`).join();
    if (key !== fireKey) {
      fireKey = key;
      fires.clear();
      for (const f of state.fires) fires.circle(f.x, f.y, f.radius).fill(STYLE.fire);
    }
    const flicker = Math.sin(now / 47) * Math.sin(now / 113) * STYLE.fireFlicker;
    fires.alpha = STYLE.fireAlpha + flicker;
    stages[1].alpha = 1 - STYLE.fireFlicker + flicker;
  }

  function drawZombies(state, ppm) {
    const { z } = state;
    while (particles.length < z.n) {
      const particle = new Particle({ texture: dot, anchorX: 0.5, anchorY: 0.5, scaleX: 0, scaleY: 0 });
      particles.push(particle);
      zombies.addParticle(particle);
    }
    const scales = ZOMBIE_TYPES.map((type) => {
      const radius = Math.max(config.ZOMBIE[type].radius * config.ZOMBIE_SCALE, config.MIN_DRAWN_PX / ppm);
      return (radius * 2) / STYLE.zombieTexturePx;
    });
    for (let i = 0; i < particles.length; i++) {
      const particle = particles[i];
      if (i >= z.n || !z.alive[i]) {
        particle.scaleX = 0;
        particle.scaleY = 0;
        continue;
      }
      particle.x = z.x[i];
      particle.y = z.y[i];
      particle.scaleX = scales[z.type[i]];
      particle.scaleY = scales[z.type[i]];
      particle.tint = typeColors[z.type[i]];
    }
  }

  function drawShots(now, ppm) {
    shots.clear();
    tracers = tracers.filter((t) => t.until > now);
    if (!tracers.length) return;
    for (const t of tracers) shots.moveTo(t.x1, t.y1).lineTo(t.x2, t.y2);
    shots.stroke({ width: STYLE.shotWidthPx / ppm, color: STYLE.shot });
  }

  // A ring around the marked position and, with a range, how far it reaches. Lines keep their screen width.
  function drawMark(mark, ppm) {
    const key = mark ? `${mark.x},${mark.y},${mark.range},${ppm}` : '';
    if (key === markKey) return;
    markKey = key;
    selection.clear();
    if (!mark) return;
    const { selected, rangeRing } = STYLE;
    selection.circle(mark.x, mark.y, STYLE.ringRadius + selected.widthPx / ppm)
      .stroke({ width: selected.widthPx / ppm, color: selected.color });
    if (mark.range > 0) {
      selection.circle(mark.x, mark.y, mark.range)
        .stroke({ width: rangeRing.widthPx / ppm, color: rangeRing.color, alpha: rangeRing.alpha });
    }
  }

  return {
    hasPicture: Boolean(pictureTexture),
    // `events` is what the caller drained from the simulation; `mark` is null or { x, y, range } in metres.
    draw(sim, camera, events, mark) {
      const now = performance.now();
      const { state } = sim;
      if (sim !== lastSim) {
        lastSim = sim;
        stageKey = null;
        defenseKey = null;
        fireKey = null;
      }
      const origin = camera.worldToScreen(0, 0);
      world.position.set(origin.sx, origin.sy);
      world.scale.set(camera.ppm);
      readEvents(events, now);
      drawBuildings(state);
      drawDefenses(state);
      drawFires(state, now);
      drawZombies(state, camera.ppm);
      drawShots(now, camera.ppm);
      drawMark(mark, camera.ppm);
      app.render();
    },
    resize() {
      app.renderer.resize(host.clientWidth, host.clientHeight);
    },
    destroy() {
      // The shared pools are released too, and every drawing's shapes, so a new game starts clean.
      app.destroy({ removeView: false, releaseGlobalResources: true }, { children: true, context: true });
      pictureTexture?.destroy(true);
      blood.destroy(true);
      dot.destroy(true);
      brush.destroy();
    },
  };
}
