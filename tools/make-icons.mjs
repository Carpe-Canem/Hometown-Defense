// Draws the placeholder home-screen icons: the green base diamond on the dark background.
//   node tools/make-icons.mjs
// Node's built-in modules only.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { CONFIG } from '../src/config.js';

const REACH = 0.32; // from the middle to a point of the diamond, as a share of the side
const SAMPLES = 4; // per pixel in each direction, to smooth the edges

const rgb = (color) => [(color >> 16) & 255, (color >> 8) & 255, color & 255];

// One PNG chunk: length, name, data, checksum of the name and data.
function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

// An opaque 8-bit RGB picture, `size` pixels square.
function icon(size) {
  const ground = rgb(CONFIG.RENDER.background);
  const diamond = rgb(CONFIG.RENDER.base);
  const rows = Buffer.alloc((size * 3 + 1) * size); // each row starts with filter type 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let inside = 0;
      for (let j = 0; j < SAMPLES; j++) {
        for (let i = 0; i < SAMPLES; i++) {
          const dx = Math.abs(x + (i + 0.5) / SAMPLES - size / 2);
          const dy = Math.abs(y + (j + 0.5) / SAMPLES - size / 2);
          if (dx + dy <= size * REACH) inside++;
        }
      }
      const share = inside / (SAMPLES * SAMPLES);
      const at = y * (size * 3 + 1) + 1 + x * 3;
      for (let c = 0; c < 3; c++) rows[at + c] = Math.round(ground[c] + (diamond[c] - ground[c]) * share);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB, deflate, adaptive filtering, no interlace
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [180, 192, 512]) {
  const path = fileURLToPath(new URL(`../assets/icon-${size}.png`, import.meta.url));
  writeFileSync(path, icon(size));
  console.log(path);
}
