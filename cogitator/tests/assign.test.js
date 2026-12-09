import { test } from "node:test";
import assert from "node:assert/strict";
import { ROSTER, machineOf, parseSaved, assignIcons, pruneIcons } from "../mods/cogitator-side/assign.js";

const empty = () => ({ worlds: {} });
const space = (id, machine = null) => ({ id, name: id, machine, active: false, status: null });
const entry = (sp) => ({ space: space(sp) });
const live = ({ spaces = [] } = {}) => ({ spaces: new Set(spaces) });
const ready = (...names) => names.map((name) => ({ name, layout: "ready" }));

test("the world roster is the 16 Class icons in the approved order", () => {
  assert.deepEqual(ROSTER.worlds, [
    "forgeworld", "sororitas", "hiveworld", "warworld", "deathworld", "feral", "civilised", "hubfortress",
    "feudal", "cardinal", "research", "admechknight", "shrine", "imperialknight", "necrontombworld", "hellforge",
  ]);
  assert.equal(Object.hasOwn(ROSTER, "units"), false);
});

test("a new space takes the first world no saved space uses", () => {
  const first = assignIcons(empty(), [entry("s1")]);
  assert.equal(first.saved.worlds.s1, 0);
  assert.equal(first.changed, true);
  const second = assignIcons(first.saved, [entry("s1"), entry("s2")]);
  assert.equal(second.saved.worlds.s1, 0);
  assert.equal(second.saved.worlds.s2, 1);
});

test("closing a space keeps every other space's world", () => {
  const start = assignIcons(empty(), [entry("s1"), entry("s2"), entry("s3")]).saved;
  const after = assignIcons(start, [entry("s1"), entry("s3")]);
  assert.equal(after.changed, false);
  assert.deepEqual(after.saved, start);
  const grown = assignIcons(start, [entry("s1"), entry("s3")]).saved;
  assert.equal(grown.worlds.s1, start.worlds.s1);
  assert.equal(grown.worlds.s3, start.worlds.s3);
});

test("the 17th space wraps to the least-used world", () => {
  const spaces = Array.from({ length: 17 }, (_, i) => entry(`s${i}`));
  const worlds = assignIcons(empty(), spaces).saved.worlds;
  assert.deepEqual(Object.values(worlds), [...Array.from({ length: 16 }, (_, i) => i), 0]);
});

test("assigned and pruned values carry no units key", () => {
  const assigned = assignIcons(empty(), [entry("s1")]);
  assert.deepEqual(Object.keys(assigned.saved), ["worlds"]);
  const l = live({ spaces: ["s1"] });
  const prev = pruneIcons(assigned.saved, l, null, ready(null)).next;
  const pruned = pruneIcons(assigned.saved, l, prev, ready(null));
  assert.deepEqual(Object.keys(pruned.saved), ["worlds"]);
});

test("unparseable or wrongly shaped saved data is ignored", () => {
  const bad = [
    "", "not json", "null", "[]", "3", '"x"', "{}", '{"units":{}}',
    '{"worlds":[]}', '{"worlds":{"s1":"0"}}', '{"worlds":{"s1":16}}',
    '{"worlds":{"s1":-1}}', '{"worlds":{"s1":1.5}}',
  ];
  for (const text of bad) assert.deepEqual(parseSaved(text), empty(), text);
  for (const notText of [undefined, null, 5, {}]) assert.deepEqual(parseSaved(notText), empty());
  assert.deepEqual(parseSaved(JSON.stringify({ worlds: { s1: 15 } })), { worlds: { s1: 15 } });
});

test("a value without units loads", () => {
  assert.deepEqual(parseSaved('{"worlds":{"s1":3}}'), { worlds: { s1: 3 } });
});

test("old stored data with a units block still loads its world assignments", () => {
  const old = { worlds: { s1: 3, s2: 5 }, units: { a: { space: "s1", unit: 7 } } };
  const parsed = parseSaved(JSON.stringify(old));
  assert.deepEqual(parsed, { worlds: { s1: 3, s2: 5 } });
  const next = assignIcons(parsed, [entry("s1"), entry("s2")]);
  assert.equal(Object.hasOwn(next.saved, "units"), false);
});

test("a malformed units block does not blank the world assignments", () => {
  for (const units of [3, "x", [], null, { a: 3 }, { a: { space: 1, unit: 99 } }]) {
    assert.deepEqual(parseSaved(JSON.stringify({ worlds: { s1: 2 }, units })), { worlds: { s1: 2 } });
  }
});

test("machineOf reads the machine prefix of an id", () => {
  assert.equal(machineOf("t1"), null);
  assert.equal(machineOf("vps/t7"), "vps");
});

const saved2 = () => ({ worlds: { s1: 0, s2: 1 } });

test("pruning drops entries for gone spaces after two agreeing passes", () => {
  const l = live({ spaces: ["s1"] });
  const first = pruneIcons(saved2(), l, null, ready(null));
  assert.equal(first.changed, false);
  const second = pruneIcons(saved2(), l, first.next, ready(null));
  assert.equal(second.changed, true);
  assert.deepEqual(second.saved, { worlds: { s1: 0 } });
});

test("pruning does nothing on an empty live list or on a first pass", () => {
  const l = live({ spaces: ["s1"] });
  assert.equal(pruneIcons(saved2(), l, null, ready(null)).changed, false);
  const e = live();
  const prev = pruneIcons(saved2(), e, null, ready(null)).next;
  const r = pruneIcons(saved2(), e, prev, ready(null));
  assert.equal(r.changed, false);
  assert.deepEqual(r.saved, saved2());
  const lastReady = pruneIcons(saved2(), l, { live: l, ready: new Set() }, ready(null));
  assert.equal(lastReady.changed, false);
});

test("a second pass only prunes entries that were also missing in the first", () => {
  const first = live({ spaces: ["s1", "s2"] });
  const second = live({ spaces: ["s1"] });
  const p1 = pruneIcons(saved2(), first, null, ready(null));
  const p2 = pruneIcons(saved2(), second, p1.next, ready(null));
  assert.equal(p2.changed, false);
  const p3 = pruneIcons(saved2(), second, p2.next, ready(null));
  assert.equal(p3.changed, true);
});

test("pruning keeps entries of a machine that is loading, unavailable or not listed", () => {
  const l = live({ spaces: ["s1"] });
  for (const machines of [[{ name: null, layout: "loading" }], [{ name: null, layout: "unavailable" }], [], ready("vps")]) {
    const prev = pruneIcons(saved2(), l, null, ready(null)).next;
    const r = pruneIcons(saved2(), l, prev, machines);
    assert.equal(r.changed, false, JSON.stringify(machines));
    assert.deepEqual(r.saved, saved2());
  }
  const prevLoading = pruneIcons(saved2(), l, null, [{ name: null, layout: "loading" }]).next;
  assert.equal(pruneIcons(saved2(), l, prevLoading, ready(null)).changed, false);
});

test("a machine/ prefixed space is pruned only when that machine is listed and ready", () => {
  const saved = { worlds: { "vps/s1": 2 } };
  const l = live({ spaces: ["vps/s2"] });
  const run = (machines) => {
    const prev = pruneIcons(saved, l, null, machines).next;
    return pruneIcons(saved, l, prev, machines);
  };
  assert.equal(run(ready(null)).changed, false);
  assert.equal(run([{ name: "vps", layout: "loading" }]).changed, false);
  const r = run(ready("vps"));
  assert.equal(r.changed, true);
  assert.deepEqual(r.saved, empty());
});

test("a ready machine with no live spaces keeps its worlds while another machine has spaces", () => {
  const saved = { worlds: { "vps/s1": 0, s2: 1 } };
  const l = live({ spaces: ["s2"] });
  const prev = pruneIcons(saved, l, null, ready(null, "vps")).next;
  const r = pruneIcons(saved, live({ spaces: ["s2"] }), prev, ready(null, "vps"));
  assert.equal(r.changed, false);
  assert.equal(r.saved.worlds["vps/s1"], 0);
});

test("sixteen stale entries and one open space still give a new space an unused world", () => {
  const worlds = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`old${i}`, i]));
  const { saved } = assignIcons({ worlds }, [entry("open")]);
  assert.equal(saved.worlds.open, 15);
  const more = assignIcons(saved, [entry("open"), entry("next")]).saved;
  assert.equal(more.worlds.next, 0);
});

test("changed is false when assignment and pruning change nothing", () => {
  const tree = [entry("s1")];
  const { saved } = assignIcons(empty(), tree);
  assert.equal(assignIcons(saved, tree).changed, false);
  const l = live({ spaces: ["s1"] });
  const prev = pruneIcons(saved, l, null, ready(null)).next;
  const r = pruneIcons(saved, l, prev, ready(null));
  assert.equal(r.changed, false);
  assert.deepEqual(r.saved, saved);
  assert.equal(r.next.live, l);
});

test("assignIcons does not modify the saved value it is given", () => {
  const start = empty();
  assignIcons(start, [entry("s1")]);
  assert.deepEqual(start, empty());
});

test("a new space skips worlds held by other live spaces even when saved offline spaces fill the rest", () => {
  const offline = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`vps/o${i}`, i + 1]));
  const saved = { worlds: { s1: 0, ...offline } };
  const { saved: out } = assignIcons(saved, [entry("s1"), entry("s2")]);
  assert.equal(out.worlds.s1, 0);
  assert.notEqual(out.worlds.s2, 0);
});
