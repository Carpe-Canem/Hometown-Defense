// A count beside each horde, or an arrow on the screen's edge toward one that is off it.
import { edgeMark } from '../play/hordes.js';

const BESIDE_PX = 18; // how far a count sits from its horde, up and to the right

export function createHordeMarks(root) {
  const layer = document.createElement('div');
  layer.className = 'marks';
  root.prepend(layer); // under the bars and menus
  const marks = []; // reused from frame to frame

  const make = () => {
    const element = document.createElement('div');
    element.className = 'mark';
    element.innerHTML = '<span class="arrow"></span><span class="count"></span>';
    // Hordes come largest first: a larger one is drawn over a smaller one at the same spot.
    element.style.zIndex = -marks.length;
    layer.append(element);
    const [arrow, count] = element.children;
    return { element, arrow, count, written: {} };
  };
  // Writes to the page only when the value differs from what is there.
  const put = (mark, key, value, write) => {
    if (mark.written[key] === value) return;
    mark.written[key] = value;
    write(value);
  };

  const hide = (mark) => put(mark, 'shown', false, () => { mark.element.style.display = 'none'; });

  return {
    update(hordes, camera, box, showOnScreen) {
      let used = 0;
      for (const horde of hordes) {
        const { sx, sy } = camera.worldToScreen(horde.x, horde.y);
        const at = edgeMark(sx, sy, box);
        if (!at.off && !showOnScreen) continue;
        const mark = marks[used] ?? (marks[used] = make());
        used++;
        const x = at.off ? at.x : Math.min(box.right, sx + BESIDE_PX);
        const y = at.off ? at.y : Math.max(box.top, sy - BESIDE_PX);
        put(mark, 'shown', true, () => { mark.element.style.display = ''; });
        put(mark, 'at', `translate(${Math.round(x)}px, ${Math.round(y)}px)`, (v) => { mark.element.style.transform = v; });
        put(mark, 'off', at.off, (v) => { mark.arrow.style.display = v ? '' : 'none'; });
        if (at.off) put(mark, 'angle', at.angle.toFixed(2), (v) => { mark.arrow.style.transform = `rotate(${v}rad)`; });
        put(mark, 'count', horde.count, (v) => { mark.count.textContent = v; });
      }
      for (let i = used; i < marks.length; i++) hide(marks[i]);
    },
    destroy() {
      layer.remove();
    },
  };
}
