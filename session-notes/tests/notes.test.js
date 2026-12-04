import { test } from "node:test";
import assert from "node:assert/strict";
import {
  noteKey,
  tabIdFromKey,
  activeTab,
  liveTabIds,
  allReady,
  notesToPrune,
} from "../mods/session-notes/notes.js";

const stable = (ids) => ({ liveIds: new Set(ids), allReady: true });

test('noteKey prefixes the tab id with "note:"', () => {
  assert.equal(noteKey("t1"), "note:t1");
});

test("tabIdFromKey returns the tab id for a note key and null for other keys", () => {
  assert.equal(tabIdFromKey("note:t1"), "t1");
  assert.equal(tabIdFromKey("panels"), null);
  assert.equal(tabIdFromKey("notes:t1"), null);
});

test('tabIdFromKey keeps a remote "machine/" prefix intact', () => {
  assert.equal(tabIdFromKey("note:box/t9"), "box/t9");
});

test("activeTab returns the active tab of the active space", () => {
  const spaces = [
    { id: "s1", active: false, tabs: [{ id: "a", active: true }] },
    {
      id: "s2",
      active: true,
      tabs: [
        { id: "b", active: false },
        { id: "c", active: true },
      ],
    },
  ];
  assert.equal(activeTab(spaces).id, "c");
});

test("activeTab returns null when no space is active", () => {
  assert.equal(activeTab([{ id: "s1", active: false, tabs: [{ id: "a", active: true }] }]), null);
  assert.equal(activeTab([]), null);
});

test("liveTabIds collects tab ids from every space", () => {
  const spaces = [
    { tabs: [{ id: "a" }, { id: "b" }] },
    { tabs: [{ id: "box/c" }] },
  ];
  assert.deepEqual(liveTabIds(spaces), new Set(["a", "b", "box/c"]));
});

test("notesToPrune returns ids of notes whose tab is gone when the tab set is stable and all machines are ready", () => {
  const result = notesToPrune({
    noteTabIds: ["a", "gone"],
    liveIds: new Set(["a", "b"]),
    ready: true,
    previous: stable(["a", "b"]),
  });
  assert.deepEqual(result, ["gone"]);
});

test("allReady returns false for an empty machines list", () => {
  assert.equal(allReady([]), false);
});

test("allReady returns false while any machine is loading or unavailable", () => {
  assert.equal(allReady([{ layout: "ready" }, { layout: "loading" }]), false);
  assert.equal(allReady([{ layout: "ready" }, { layout: "unavailable" }]), false);
  assert.equal(allReady([{ layout: "ready" }, { layout: "ready" }]), true);
});

test("notesToPrune returns nothing when the current pass is not all-ready", () => {
  const result = notesToPrune({
    noteTabIds: ["gone"],
    liveIds: new Set(["a"]),
    ready: false,
    previous: stable(["a"]),
  });
  assert.deepEqual(result, []);
});

test("notesToPrune returns nothing on the first all-ready pass after a loading pass, even if the tab set is unchanged", () => {
  const result = notesToPrune({
    noteTabIds: ["gone"],
    liveIds: new Set(["a"]),
    ready: true,
    previous: { liveIds: new Set(["a"]), allReady: false },
  });
  assert.deepEqual(result, []);
});

test("notesToPrune returns nothing when there are no live tabs", () => {
  const result = notesToPrune({
    noteTabIds: ["gone"],
    liveIds: new Set(),
    ready: true,
    previous: stable([]),
  });
  assert.deepEqual(result, []);
});

test("notesToPrune returns nothing on the first pass (no previous tab set)", () => {
  const result = notesToPrune({
    noteTabIds: ["gone"],
    liveIds: new Set(["a"]),
    ready: true,
    previous: null,
  });
  assert.deepEqual(result, []);
});

test("notesToPrune returns nothing when the tab set changed since the previous pass", () => {
  const result = notesToPrune({
    noteTabIds: ["gone"],
    liveIds: new Set(["a", "b"]),
    ready: true,
    previous: stable(["a"]),
  });
  assert.deepEqual(result, []);
});
