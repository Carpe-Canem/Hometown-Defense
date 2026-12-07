// Browser only (the options stand in for the browser in tests). Resolves with the image, or with
// null if it failed or had not arrived after `ms`: the level is then drawn as the plain map.
export function loadImageWithin(url, ms, {
  createImage = () => new Image(),
  setTimer = (fn, wait) => setTimeout(fn, wait),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  return new Promise((resolve) => {
    const image = createImage();
    let timer = null;
    const done = (result) => {
      clearTimer(timer);
      image.onload = null;
      image.onerror = null;
      resolve(result);
    };
    timer = setTimer(() => {
      done(null);
      image.src = ''; // stops the download
    }, ms);
    image.crossOrigin = 'anonymous';
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = url;
  });
}
