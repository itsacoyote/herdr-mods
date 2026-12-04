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

// Deleting a note is unrecoverable, so prune only when two consecutive
// all-ready passes saw the same non-empty tab set.
export const notesToPrune = ({ noteTabIds, liveIds, ready, previous }) => {
  if (!previous || !previous.allReady || !ready) return [];
  if (liveIds.size === 0 || !sameMembers(previous.liveIds, liveIds)) return [];
  return noteTabIds.filter((id) => !liveIds.has(id));
};
