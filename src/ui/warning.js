// The first screen: this game is for adults. Shown until the player has once continued.

const MARKUP = `
  <h1>Hometown Defense</h1>
  <p>This game contains blood and gore and is intended for adults.</p>
  <button type="button">Continue</button>
`;

export function showWarning(root, { storage, config }) {
  const key = config.STORAGE_KEYS.adult;
  try {
    if (storage.getItem(key)) return Promise.resolve();
  } catch {
    // storage is forbidden: ask again
  }
  return new Promise((resolve) => {
    const screen = document.createElement('div');
    screen.className = 'screen centered';
    screen.innerHTML = MARKUP;
    screen.querySelector('button').addEventListener('click', () => {
      try {
        storage.setItem(key, '1');
      } catch {
        // not kept: the warning will show again next time
      }
      screen.remove();
      resolve();
    });
    root.append(screen);
  });
}
