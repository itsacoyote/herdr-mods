export const ROSTER = {
  worlds: [
    "forgeworld", "sororitas", "hiveworld", "warworld", "deathworld", "feral", "civilised", "hubfortress",
    "feudal", "cardinal", "research", "admechknight", "shrine", "imperialknight", "necrontombworld", "hellforge",
  ],
};

const SIZE = ROSTER.worlds.length;

export const machineOf = (id) => {
  const slash = id.indexOf("/");
  return slash === -1 ? null : id.slice(0, slash);
};

const blank = () => ({ worlds: {} });
const isIndex = (n) => Number.isInteger(n) && n >= 0 && n < SIZE;
const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

// defineProperty keeps an id like "__proto__" an ordinary key instead of changing the prototype.
const put = (obj, key, value) => Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });

const copy = (saved) => {
  const out = blank();
  for (const [id, w] of Object.entries(saved.worlds)) put(out.worlds, id, w);
  return out;
};

export function parseSaved(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return blank();
  }
  if (!isRecord(raw) || !isRecord(raw.worlds)) return blank();
  return Object.values(raw.worlds).every(isIndex) ? copy(raw) : blank();
}

// Least-used index among saved entries, lowest index on a tie. Counting saved entries
// (not only live ones) is what makes the 17th space and stale entries wrap fairly; indexes held
// by live neighbours are skipped first so saved-but-idle spaces cannot force a shared world.
const leastUsed = (used, held = new Set()) => {
  const counts = new Array(SIZE).fill(0);
  for (const i of used) counts[i]++;
  const free = counts.map((_, i) => i).filter((i) => !held.has(i));
  const pool = free.length ? free : counts.map((_, i) => i);
  return pool.reduce((best, i) => (counts[i] < counts[best] ? i : best));
};

export function assignIcons(saved, tree) {
  const out = copy(saved);
  let changed = false;
  for (const { space } of tree) {
    if (!Object.hasOwn(out.worlds, space.id)) {
      const held = new Set(tree.filter((n) => n.space.id !== space.id && Object.hasOwn(out.worlds, n.space.id)).map((n) => out.worlds[n.space.id]));
      put(out.worlds, space.id, leastUsed(Object.values(out.worlds), held));
      changed = true;
    }
  }
  return { saved: out, changed };
}

const hasLiveOn = (ids, name) => [...ids].some((id) => machineOf(id) === name);

// A wrong prune wipes saved icons for good, so an entry is dropped only when every check holds:
// the machine is ready now and on the previous pass, its live space list is proven loaded,
// and the entry was missing on both passes.
export function pruneIcons(saved, live, previous, machines) {
  const readyNow = new Set(machines.filter((m) => m.layout === "ready").map((m) => m.name));
  const next = { live, ready: readyNow };
  if (!previous) return { saved, changed: false, next };

  const spaceGone = (id, lv, name) => hasLiveOn(lv.spaces, name) && !lv.spaces.has(id);
  const drop = (id, gone) => {
    const name = machineOf(id);
    return readyNow.has(name) && previous.ready.has(name) && gone(id, live, name) && gone(id, previous.live, name);
  };

  const out = copy(saved);
  let changed = false;
  for (const id of Object.keys(out.worlds)) {
    if (drop(id, spaceGone)) { delete out.worlds[id]; changed = true; }
  }
  return { saved: out, changed, next };
}
