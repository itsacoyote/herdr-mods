export const NOTE_PREFIX = "note:";

export const noteKey = (tabId) => `${NOTE_PREFIX}${tabId}`;

export const tabIdFromKey = (key) =>
  key.startsWith(NOTE_PREFIX) ? key.slice(NOTE_PREFIX.length) : null;

export const activeTab = (spaces) =>
  spaces.find((space) => space.active)?.tabs.find((tab) => tab.active) ?? null;

// Ids are kept exactly as given: remote tabs carry a "machine/" prefix.
export const liveTabIds = (spaces) =>
  new Set(spaces.flatMap((space) => space.tabs.map((tab) => tab.id)));

export const allReady = (machines) =>
  machines.length > 0 && machines.every((machine) => machine.layout === "ready");

const sameMembers = (a, b) => a.size === b.size && [...a].every((id) => b.has(id));

const machineOf = (tabId) => {
  const slash = tabId.indexOf("/");
  return slash === -1 ? null : tabId.slice(0, slash);
};

// Deleting a note is unrecoverable, so prune only when two consecutive
// all-ready passes saw the same non-empty tab set, and only notes whose
// machine is listed: an unlisted machine's tabs may not be loaded yet.
// `next` is returned so callers store exactly the state the next pass checks.
export const notesToPrune = ({ noteTabIds, liveIds, machines, previous }) => {
  const ready = allReady(machines);
  const next = { liveIds, ready };
  if (previous?.ready !== true || !ready) return { prune: [], next };
  if (liveIds.size === 0 || !sameMembers(previous.liveIds, liveIds)) return { prune: [], next };
  const listed = new Set(machines.map((machine) => machine.name));
  const prune = noteTabIds.filter((id) => !liveIds.has(id) && listed.has(machineOf(id)));
  return { prune, next };
};
