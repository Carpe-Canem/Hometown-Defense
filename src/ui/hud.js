// The top bar, the bottom bar and the one-line toast over the map. Handed data and callbacks.
import { CONFIG } from '../config.js';

const MARKUP = `
  <div class="bar hud-top">
    <div class="hud-row">
      <span>Base</span>
      <span class="health"><span class="fill"></span></span>
      <span class="health-number"></span>
      <span class="money"></span>
      <button type="button" class="pause" aria-label="Pause">II</button>
    </div>
    <div class="wave-line"></div>
  </div>
  <p class="toast" role="status"></p>
  <div class="bar hud-bottom">
    <button type="button" class="next"></button>
    <button type="button" class="speed"></button>
  </div>
`;

// view: { baseHealth, baseMax, money, wave, waves, alive, canStartWave, speed, paused }
export function createHud(root, { onNextWave, onSpeed, onPause }) {
  const hud = document.createElement('div');
  hud.innerHTML = MARKUP;
  root.append(hud);
  const $ = (selector) => hud.querySelector(selector);
  const top = $('.hud-top');
  const bottom = $('.hud-bottom');
  const toast = $('.toast');

  $('.next').addEventListener('click', () => onNextWave());
  $('.speed').addEventListener('click', () => onSpeed());
  $('.pause').addEventListener('click', () => onPause());

  // Writes to the page only when the value differs from what is there.
  const written = new Map();
  const put = (key, value, write) => {
    if (written.get(key) === value) return;
    written.set(key, value);
    write(value);
  };
  const text = (selector, value) => put(selector, value, (v) => { $(selector).textContent = v; });

  let box = null; // measured when first asked for, and again after the layout changes
  const forget = () => { box = null; };
  const observer = new ResizeObserver(forget);
  observer.observe(top);
  observer.observe(bottom);
  window.addEventListener('resize', forget);
  let timer = 0;

  return {
    update(view) {
      const health = Math.max(0, view.baseHealth);
      const share = health / view.baseMax;
      put('fill', share, (v) => { $('.fill').style.width = `${v * 100}%`; });
      put('low', share < 1 / 3, (v) => { $('.health').classList.toggle('low', v); });
      text('.health-number', String(Math.ceil(health)));
      text('.money', typeof view.money === 'number' ? `$${view.money}` : view.money);
      const left = view.alive > 0 && view.wave > 0 ? ` · ${view.alive} left` : '';
      text('.wave-line', `Wave ${view.wave}/${view.waves}${left}`);
      text('.next', view.wave === 0 ? 'Start wave 1' : 'Next wave');
      put('can', view.canStartWave, (v) => { $('.next').disabled = !v; });
      text('.speed', `${view.speed}x`);
      put('paused', Boolean(view.paused), (v) => {
        $('.pause').textContent = v ? '>' : 'II';
        $('.pause').setAttribute('aria-label', v ? 'Resume' : 'Pause');
      });
    },
    // One at a time: the newest replaces the one showing.
    toast(message, ms = CONFIG.TOAST_MS) {
      clearTimeout(timer);
      toast.textContent = message;
      toast.classList.add('show');
      timer = setTimeout(() => toast.classList.remove('show'), ms);
    },
    // The part of the screen the bars leave free, brought in by MARK_INSET_PX.
    box() {
      if (box) return box;
      const inset = CONFIG.MARK_INSET_PX;
      const style = getComputedStyle(bottom);
      const base = parseFloat(style.getPropertyValue('--pad')); // the bar's own padding, beside the safe area
      const whole = bottom.getBoundingClientRect();
      box = {
        left: whole.left + parseFloat(style.paddingLeft) - base + inset,
        top: top.getBoundingClientRect().bottom + inset,
        right: whole.right - parseFloat(style.paddingRight) + base - inset,
        bottom: whole.top - inset,
      };
      return box;
    },
    destroy() {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener('resize', forget);
      hud.remove();
    },
  };
}
