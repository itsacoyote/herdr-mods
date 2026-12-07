// In-memory localStorage for mods; `writes` counts setItem and removeItem calls.
const data = new Map();
export const storage = {
  writes: 0,
  flushes: 0,
  getItem: (k) => (data.has(k) ? data.get(k) : null),
  setItem(k, v) { data.set(k, String(v)); storage.writes++; },
  removeItem(k) { data.delete(k); storage.writes++; },
  flush() { storage.flushes++; },
  clear() { data.clear(); storage.writes = 0; storage.flushes = 0; },
};
globalThis.localStorage = storage;
