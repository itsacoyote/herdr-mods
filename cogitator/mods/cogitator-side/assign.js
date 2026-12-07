export const ROSTER = {
  worlds: ["hive", "forge", "death", "ice", "ocean", "desert", "gasgiant", "tomb"],
  units: ["trooper", "marine", "techpriest", "servoskull", "commissar", "inquisitor", "sister", "brute"],
};

const SIZE = ROSTER.worlds.length;

export const machineOf = (id) => {
  const slash = id.indexOf("/");
  return slash === -1 ? null : id.slice(0, slash);
};

const blank = () => ({ worlds: {}, units: {} });
const isIndex = (n) => Number.isInteger(n) && n >= 0 && n < SIZE;
const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

// defineProperty keeps an id like "__proto__" an ordinary key instead of changing the prototype.
const put = (obj, key, value) => Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });

const copy = (saved) => {
  const out = blank();
  for (const [id, w] of Object.entries(saved.worlds)) put(out.worlds, id, w);
  for (const [address, u] of Object.entries(saved.units)) put(out.units, address, { ...u });
  return out;
};

export function parseSaved(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return blank();
  }
  if (!isRecord(raw) || !isRecord(raw.worlds) || !isRecord(raw.units)) return blank();
  if (!Object.values(raw.worlds).every(isIndex)) return blank();
  const unitsOk = Object.values(raw.units).every((u) => isRecord(u) && typeof u.space === "string" && isIndex(u.unit));
  return unitsOk ? copy(raw) : blank();
}

// Least-used index among saved entries, lowest index on a tie. Counting saved entries
// (not only live ones) is what makes the 9th item and stale entries wrap fairly; indexes held
// by live neighbours are skipped first so saved-but-idle shells cannot force a shared unit.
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
  for (const { space, agents } of tree) {
    if (!Object.hasOwn(out.worlds, space.id)) {
      const held = new Set(tree.filter((n) => n.space.id !== space.id && Object.hasOwn(out.worlds, n.space.id)).map((n) => out.worlds[n.space.id]));
      put(out.worlds, space.id, leastUsed(Object.values(out.worlds), held));
      changed = true;
    }
    for (const { address } of agents) {
      if (Object.hasOwn(out.units, address)) {
        if (out.units[address].space === space.id) continue;
        delete out.units[address];
      }
      const used = Object.values(out.units).filter((u) => u.space === space.id).map((u) => u.unit);
      const held = new Set(
        agents
          .filter((a) => a.address !== address && Object.hasOwn(out.units, a.address) && out.units[a.address].space === space.id)
          .map((a) => out.units[a.address].unit),
      );
      put(out.units, address, { space: space.id, unit: leastUsed(used, held) });
      changed = true;
    }
  }
  return { saved: out, changed };
}

const hasLiveOn = (ids, name) => [...ids].some((id) => machineOf(id) === name);

// A wrong prune wipes saved icons for good, so an entry is dropped only when every check holds:
// the machine is ready now and on the previous pass, its live list is proven loaded (an
// agents()-only address does not prove terminals() loaded), and the entry was missing on both passes.
export function pruneIcons(saved, live, previous, machines) {
  const readyNow = new Set(machines.filter((m) => m.layout === "ready").map((m) => m.name));
  const next = { live, ready: readyNow };
  if (!previous) return { saved, changed: false, next };

  const unitGone = (address, lv, name) =>
    hasLiveOn(lv.terminals, name) && !lv.terminals.has(address) && !lv.agents.has(address);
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
  for (const address of Object.keys(out.units)) {
    if (drop(address, unitGone)) { delete out.units[address]; changed = true; }
  }
  return { saved: out, changed, next };
}
