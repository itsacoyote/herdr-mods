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

const LOCAL = [{ name: null, layout: "ready" }];
const readyPass = (ids) => ({ liveIds: new Set(ids), ready: true });
const prune = (over) =>
  notesToPrune({
    noteTabIds: ["gone"],
    liveIds: new Set(["a"]),
    machines: LOCAL,
    previous: readyPass(["a"]),
    ...over,
  }).prune;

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
  const result = prune({
    noteTabIds: ["a", "gone"],
    liveIds: new Set(["a", "b"]),
    previous: readyPass(["a", "b"]),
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
  assert.deepEqual(prune({ machines: [{ name: null, layout: "loading" }] }), []);
});

test("notesToPrune returns nothing on the first all-ready pass after a loading pass, even if the tab set is unchanged", () => {
  assert.deepEqual(prune({ previous: { liveIds: new Set(["a"]), ready: false } }), []);
});

test("notesToPrune ignores a previous state whose ready flag is not exactly true", () => {
  assert.deepEqual(prune({ previous: { liveIds: new Set(["a"]), ready: allReady } }), []);
});

test("notesToPrune returns nothing when there are no live tabs", () => {
  assert.deepEqual(prune({ liveIds: new Set(), previous: readyPass([]) }), []);
});

test("notesToPrune returns nothing on the first pass (no previous tab set)", () => {
  assert.deepEqual(prune({ previous: null }), []);
});

test("notesToPrune returns nothing when the tab set changed since the previous pass", () => {
  assert.deepEqual(prune({ liveIds: new Set(["a", "b"]) }), []);
  assert.deepEqual(
    prune({ liveIds: new Set(["a", "c"]), previous: readyPass(["a", "b"]) }),
    [],
  );
});

test("notesToPrune keeps notes of a machine missing from machines()", () => {
  assert.deepEqual(prune({ noteTabIds: ["box/t9"] }), []);
});

test("notesToPrune prunes a remote note when its machine is listed and ready", () => {
  const machines = [...LOCAL, { name: "box", layout: "ready" }];
  assert.deepEqual(prune({ noteTabIds: ["box/t9"], machines }), ["box/t9"]);
});

test("notesToPrune returns the pass state the next call must receive as previous", () => {
  const liveIds = new Set(["a"]);
  const { next } = notesToPrune({ noteTabIds: [], liveIds, machines: LOCAL, previous: null });
  assert.deepEqual(next, { liveIds, ready: true });
});

test("notesToPrune blocks the pass after a loading pass when callers chain next into previous", () => {
  const liveIds = new Set(["a"]);
  const loading = notesToPrune({
    noteTabIds: ["gone"],
    liveIds,
    machines: [{ name: null, layout: "loading" }],
    previous: null,
  });
  const after = notesToPrune({ noteTabIds: ["gone"], liveIds, machines: LOCAL, previous: loading.next });
  assert.deepEqual(after.prune, []);
});
