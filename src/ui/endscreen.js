// The screen for a finished game: how it went, and what next.
import { clock } from '../play/clock.js';
import { offerLink } from './copylink.js';

const MARKUP = `
  <div class="card">
    <h2></h2>
    <p class="score"></p>
    <p class="best"></p>
    <dl>
      <dt>Waves cleared</dt><dd class="waves"></dd>
      <dt>Kills</dt><dd class="kills"></dd>
      <dt>Base health left</dt><dd class="left"></dd>
      <dt>Game time</dt><dd class="time"></dd>
    </dl>
    <div class="actions">
      <button type="button" class="replay">Play again</button>
      <button type="button" class="newplace">New place</button>
      <button type="button" class="copy">Copy link</button>
    </div>
    <div class="link"></div>
  </div>
`;

// stats: { wavesCleared, waves, kills, baseHealth, seconds }. `best` is null where no scores are kept.
export function showEnd(root, { result, score, best, isBest, stats, link, onReplay, onNewPlace }) {
  const overlay = document.createElement('div');
  overlay.className = 'overlay end';
  overlay.innerHTML = MARKUP;
  const $ = (selector) => overlay.querySelector(selector);
  $('h2').textContent = result === 'won' ? 'You held the line' : 'Overrun';
  $('.score').textContent = `Score ${score}`;
  $('.best').textContent = isBest ? 'New best' : `Best here: ${best}`;
  $('.waves').textContent = `${stats.wavesCleared} of ${stats.waves}`;
  $('.kills').textContent = stats.kills;
  $('.left').textContent = Math.max(0, Math.ceil(stats.baseHealth));
  $('.time').textContent = clock(stats.seconds);
  if (!onNewPlace) $('.newplace').remove();
  if (!link) $('.copy').remove();

  $('.replay').addEventListener('click', () => onReplay());
  $('.newplace')?.addEventListener('click', () => onNewPlace());
  $('.copy')?.addEventListener('click', () => offerLink($('.link'), link, navigator.clipboard));
  root.append(overlay);
  $('.replay').focus();

  return {
    destroy() {
      overlay.remove();
    },
  };
}
