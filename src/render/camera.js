// Pan and zoom maths and frame stepping. Pure.
import { CONFIG } from '../config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function makeCamera(viewW, viewH, areaSize) {
  let w = viewW;
  let h = viewH;
  const half = areaSize / 2;
  const minPpm = () => Math.min(w, h) / areaSize;

  const camera = {
    x: 0, // world point at the middle of the view
    y: 0,
    ppm: 0, // screen pixels per metre
    fit() {
      camera.ppm = minPpm();
      camera.x = 0;
      camera.y = 0;
    },
    // The closest zoom at which the area still fills the view both ways, as near `x, y` as the edges allow.
    cover(x, y) {
      camera.ppm = limitPpm(Math.max(w, h) / areaSize);
      camera.x = x;
      camera.y = y;
      limit();
    },
    panBy(dxPx, dyPx) {
      camera.x -= dxPx / camera.ppm;
      camera.y -= dyPx / camera.ppm;
      limit();
    },
    zoomAt(factor, sx, sy) {
      const at = camera.screenToWorld(sx, sy);
      camera.ppm = limitPpm(camera.ppm * factor);
      camera.x = at.x - (sx - w / 2) / camera.ppm;
      camera.y = at.y - (sy - h / 2) / camera.ppm;
      limit();
    },
    worldToScreen(x, y) {
      return { sx: (x - camera.x) * camera.ppm + w / 2, sy: (y - camera.y) * camera.ppm + h / 2 };
    },
    screenToWorld(sx, sy) {
      return { x: (sx - w / 2) / camera.ppm + camera.x, y: (sy - h / 2) / camera.ppm + camera.y };
    },
    resize(newW, newH) {
      w = newW;
      h = newH;
      camera.ppm = limitPpm(camera.ppm);
      limit();
    },
  };

  const limitPpm = (ppm) => clamp(ppm, minPpm(), Math.max(minPpm(), CONFIG.MAX_ZOOM_PPM));
  // Center an axis the area does not fill; otherwise keep the view inside the area.
  const limitAxis = (center, view) => {
    const room = half - view / camera.ppm / 2;
    return room <= 0 ? 0 : clamp(center, -room, room);
  };
  const limit = () => {
    camera.x = limitAxis(camera.x, w);
    camera.y = limitAxis(camera.y, h);
  };

  camera.fit();
  return camera;
}

export function makeStepper(config) {
  let owed = 0; // seconds of game time not yet simulated
  return {
    advance(elapsedMs, speed) {
      owed += (Math.max(0, elapsedMs) / 1000) * speed;
      const steps = Math.floor(owed / config.STEP + 1e-9);
      const most = config.MAX_STEPS_PER_FRAME * speed;
      if (steps >= most) {
        owed = 0; // drop the backlog
        return most;
      }
      owed = Math.max(0, owed - steps * config.STEP);
      return steps;
    },
  };
}

// Frame rate over the most recent `windowMs` of frames.
export function makeFrameMeter(windowMs) {
  const times = [];
  let total = 0;
  return {
    add(ms) {
      times.push(ms);
      total += ms;
      while (times.length > 1 && total - times[0] >= windowMs) total -= times.shift();
    },
    reset() {
      times.length = 0;
      total = 0;
    },
    // fps: average. low: the frame rate of the slowest 1% of frames.
    stats() {
      if (!times.length) return { fps: 0, low: 0, frames: 0 };
      const worst = [...times].sort((a, b) => b - a).slice(0, Math.ceil(times.length / 100));
      const mean = worst.reduce((sum, ms) => sum + ms, 0) / worst.length;
      return { fps: (times.length * 1000) / total, low: 1000 / mean, frames: times.length };
    },
  };
}
