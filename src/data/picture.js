// The aerial picture of a play area: load it, and tell a real one from "no coverage".
import { CONFIG } from '../config.js';

export function isBlank(rgba, config) {
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i] > config.BLANK_MAX || rgba[i + 1] > config.BLANK_MAX || rgba[i + 2] > config.BLANK_MAX) return false;
  }
  return true;
}

const abortError = () => Object.assign(new Error('The request was cancelled.'), { name: 'AbortError' });

// Browser only. Resolves with the image, or null if it did not load.
function loadImage(url, signal) {
  return new Promise((resolve) => {
    const image = new Image();
    const done = (result) => {
      signal?.removeEventListener('abort', cancel);
      image.onload = null;
      image.onerror = null;
      resolve(result);
    };
    const cancel = () => {
      done(null);
      image.src = ''; // stops the download
    };
    signal?.addEventListener('abort', cancel, { once: true });
    image.crossOrigin = 'anonymous';
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = url;
  });
}

// Browser only. The picture shrunk to a few pixels, as RGBA bytes.
function samplePixels(image) {
  const size = CONFIG.PICTURE_SAMPLE_PX;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, size, size);
  return context.getImageData(0, 0, size, size).data;
}

// Browser only (`load` and `sample` stand in for the browser in tests).
// One retry. Rejects with an AbortError if `signal` aborts.
export async function loadPicture(url, { signal, load = loadImage, sample = samplePixels } = {}) {
  const check = () => {
    if (signal?.aborted) throw abortError();
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    check();
    const image = await load(url, signal);
    check();
    if (!image) continue;
    if (isBlank(sample(image), CONFIG)) return { image: null, reason: 'NO_COVERAGE' };
    return { image, reason: null };
  }
  return { image: null, reason: 'PICTURE_FAILED' };
}
