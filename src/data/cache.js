// A small least-recently-used store: one JSON list under one key, most recent first.
// Storage that is full, forbidden or holding rubbish never throws out of here.

export function makeCache(storage, key, max) {
  const read = () => {
    try {
      const list = JSON.parse(storage.getItem(key));
      return Array.isArray(list) ? list.filter((item) => typeof item?.id === 'string') : [];
    } catch {
      return [];
    }
  };

  // Drops the oldest items until the write fits; the first item is never dropped.
  const write = (list) => {
    for (let n = list.length; n > 0; n--) {
      try {
        storage.setItem(key, JSON.stringify(list.slice(0, n)));
        return true;
      } catch {
        // try again with one item fewer
      }
    }
    return false;
  };

  return {
    get(id) {
      const list = read();
      const at = list.findIndex((item) => item.id === id);
      if (at < 0) return null;
      const [item] = list.splice(at, 1);
      if (at > 0) write([item, ...list]);
      return item.value;
    },
    put(id, value) {
      return write([{ id, value }, ...read().filter((item) => item.id !== id)].slice(0, max));
    },
  };
}
