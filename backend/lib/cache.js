// Tiny in-memory TTL cache. Good enough for a single server process; swap for Redis if you ever scale out.
function createCache(maxEntries = 500) {
  const store = new Map();

  return {
    get(key) {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (hit.expires < Date.now()) {
        store.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key, value, ttlMs) {
      if (store.size >= maxEntries) store.delete(store.keys().next().value); // evict oldest
      store.set(key, { value, expires: Date.now() + ttlMs });
    },
    clear: () => store.clear(),
  };
}

module.exports = { createCache };
