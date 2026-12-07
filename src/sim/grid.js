// Cell grid over the play area for nearby lookups. Positions beyond the edge go in the border cells.
export function makeGrid(size, cell) {
  const cols = Math.ceil(size / cell);
  const half = size / 2;
  const head = new Int32Array(cols * cols).fill(-1); // latest entry in each cell
  let capacity = 2048;
  let count = 0;
  let item = new Int32Array(capacity);
  let next = new Int32Array(capacity);
  let px = new Float32Array(capacity);
  let py = new Float32Array(capacity);

  const col = (v) => Math.max(0, Math.min(cols - 1, Math.floor((v + half) / cell)));
  const grown = (array) => {
    const bigger = new array.constructor(capacity);
    bigger.set(array);
    return bigger;
  };

  return {
    clear() {
      head.fill(-1);
      count = 0;
    },
    insert(i, x, y) {
      if (count === capacity) {
        capacity *= 2;
        item = grown(item);
        next = grown(next);
        px = grown(px);
        py = grown(py);
      }
      const c = col(y) * cols + col(x);
      item[count] = i;
      px[count] = x;
      py[count] = y;
      next[count] = head[c];
      head[c] = count++;
    },
    // Writes the items within r of (x, y) into out[0..n-1] and returns n. Later slots of out are stale.
    query(x, y, r, out) {
      let n = 0;
      const r2 = r * r;
      const x1 = col(x + r);
      const y1 = col(y + r);
      for (let cy = col(y - r); cy <= y1; cy++) {
        for (let cx = col(x - r); cx <= x1; cx++) {
          for (let e = head[cy * cols + cx]; e >= 0; e = next[e]) {
            const dx = px[e] - x;
            const dy = py[e] - y;
            if (dx * dx + dy * dy <= r2) out[n++] = item[e];
          }
        }
      }
      return n;
    },
  };
}
