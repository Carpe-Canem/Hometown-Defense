// The pause menu. Leaving an unfinished game asks first.
import { offerLink } from './copylink.js';

const MARKUP = `
  <div class="card">
    <div class="main">
      <h2>Paused</h2>
      <div class="actions">
        <button type="button" class="resume">Resume</button>
        <button type="button" class="restart">Restart</button>
        <button type="button" class="newplace">New place</button>
        <button type="button" class="copy">Copy link</button>
      </div>
      <div class="link"></div>
    </div>
    <div class="confirm" hidden>
      <p>This game will be lost.</p>
      <div class="actions">
        <button type="button" class="leave">Leave</button>
        <button type="button" class="stay">Stay</button>
      </div>
    </div>
  </div>
`;

// `inGame`: there is an unfinished game to lose. Without `onNewPlace` or `link`, their buttons are absent.
export function showPauseMenu(root, { inGame, link, onResume, onRestart, onNewPlace }) {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = MARKUP;
  const $ = (selector) => overlay.querySelector(selector);
  if (!onNewPlace) $('.newplace').remove();
  if (!link) $('.copy').remove();

  let leaving = null;
  const confirming = (on) => {
    $('.main').hidden = on;
    $('.confirm').hidden = !on;
  };
  const leave = (action) => {
    if (!inGame) {
      action();
      return;
    }
    leaving = action;
    confirming(true);
    $('.stay').focus();
  };

  $('.resume').addEventListener('click', () => onResume());
  $('.restart').addEventListener('click', () => leave(onRestart));
  $('.newplace')?.addEventListener('click', () => leave(onNewPlace));
  $('.copy')?.addEventListener('click', () => offerLink($('.link'), link, navigator.clipboard));
  $('.leave').addEventListener('click', () => leaving());
  $('.stay').addEventListener('click', () => {
    confirming(false);
    $('.resume').focus();
  });
  root.append(overlay);
  $('.resume').focus(); // so Enter does not press whatever lies underneath

  return {
    destroy() {
      overlay.remove();
    },
  };
}
