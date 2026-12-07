import { test } from "node:test";
import assert from "node:assert/strict";
import { ROSTER, machineOf, parseSaved, assignIcons, pruneIcons } from "../mods/cogitator-side/assign.js";

const empty = () => ({ worlds: {}, units: {} });
const space = (id, machine = null) => ({ id, name: id, machine, active: false, status: null });
const entry = (sp, ...addresses) => ({ space: space(sp), agents: addresses.map((address) => ({ address })) });
const live = ({ spaces = [], terminals = [], agents = [] } = {}) => ({ spaces: new Set(spaces), terminals: new Set(terminals), agents: new Set(agents) });
const ready = (...names) => names.map((name) => ({ name, layout: "ready" }));
const unitsOf = (saved, ...addresses) => addresses.map((a) => saved.units[a]?.unit);

test("a new space takes the first world no saved space uses", () => {
  const first = assignIcons(empty(), [entry("s1")]);
  assert.equal(first.saved.worlds.s1, 0);
  assert.equal(first.changed, true);
  const second = assignIcons(first.saved, [entry("s1"), entry("s2")]);
  assert.equal(second.saved.worlds.s1, 0);
  assert.equal(second.saved.worlds.s2, 1);
  assert.equal(ROSTER.worlds.length, 8);
  assert.equal(ROSTER.units.length, 8);
});

test("three agents in one space get three different units", () => {
  const { saved } = assignIcons(empty(), [entry("s1", "a", "b", "c")]);
  assert.deepEqual(unitsOf(saved, "a", "b", "c"), [0, 1, 2]);
  assert.equal(saved.units.a.space, "s1");
});

test("closing a space keeps every other space's world and every remaining agent's unit", () => {
  const start = assignIcons(empty(), [entry("s1", "a", "b"), entry("s2", "c", "d"), entry("s3", "e")]).saved;
  const after = assignIcons(start, [entry("s1", "a", "b"), entry("s3", "e")]);
  assert.equal(after.changed, false);
  assert.deepEqual(after.saved, start);
  const grown = assignIcons(start, [entry("s1", "a", "b", "f"), entry("s3", "e")]).saved;
  assert.deepEqual(unitsOf(grown, "a", "b", "e"), unitsOf(start, "a", "b", "e"));
  assert.equal(grown.worlds.s1, start.worlds.s1);
  assert.equal(grown.worlds.s3, start.worlds.s3);
});

test("an agent missing from agents() for a pass keeps its unit and a newcomer in the same space gets a different one", () => {
  const start = assignIcons(empty(), [entry("s1", "a", "b")]).saved;
  const gone = assignIcons(start, [entry("s1", "b", "n")]).saved;
  assert.equal(gone.units.a.unit, 0);
  assert.equal(gone.units.n.unit, 2);
  const back = assignIcons(gone, [entry("s1", "a", "b", "n")]);
  assert.equal(back.changed, false);
  assert.equal(back.saved.units.a.unit, 0);
});

test("the ninth space and the ninth agent in a space wrap to the start of the roster", () => {
  const spaces = Array.from({ length: 9 }, (_, i) => entry(`s${i}`));
  const worlds = assignIcons(empty(), spaces).saved.worlds;
  assert.deepEqual(Object.values(worlds), [0, 1, 2, 3, 4, 5, 6, 7, 0]);
  const addresses = Array.from({ length: 9 }, (_, i) => `a${i}`);
  const saved = assignIcons(empty(), [entry("s1", ...addresses)]).saved;
  assert.deepEqual(unitsOf(saved, ...addresses), [0, 1, 2, 3, 4, 5, 6, 7, 0]);
});

test("unparseable or wrongly shaped saved data is ignored", () => {
  const bad = [
    "", "not json", "null", "[]", "3", '"x"', "{}", '{"worlds":{}}', '{"units":{}}',
    '{"worlds":[],"units":{}}', '{"worlds":{"s1":"0"},"units":{}}', '{"worlds":{"s1":8},"units":{}}',
    '{"worlds":{"s1":-1},"units":{}}', '{"worlds":{"s1":1.5},"units":{}}',
    '{"worlds":{},"units":{"a":3}}', '{"worlds":{},"units":{"a":{"space":"s1"}}}',
    '{"worlds":{},"units":{"a":{"space":1,"unit":0}}}', '{"worlds":{},"units":{"a":{"space":"s1","unit":9}}}',
  ];
  for (const text of bad) assert.deepEqual(parseSaved(text), empty(), text);
  for (const notText of [undefined, null, 5, {}]) assert.deepEqual(parseSaved(notText), empty());
  const good = { worlds: { s1: 3 }, units: { a: { space: "s1", unit: 7 } } };
  assert.deepEqual(parseSaved(JSON.stringify(good)), good);
});

test("machineOf reads the machine prefix of an id", () => {
  assert.equal(machineOf("t1"), null);
  assert.equal(machineOf("vps/t7"), "vps");
});

const saved2 = () => ({
  worlds: { s1: 0, s2: 1 },
  units: { a: { space: "s1", unit: 0 }, b: { space: "s2", unit: 0 } },
});

test("pruning drops entries for gone spaces and terminals after two agreeing passes", () => {
  const l = live({ spaces: ["s1"], terminals: ["a"], agents: ["a"] });
  const first = pruneIcons(saved2(), l, null, ready(null));
  assert.equal(first.changed, false);
  const second = pruneIcons(saved2(), l, first.next, ready(null));
  assert.equal(second.changed, true);
  assert.deepEqual(second.saved, { worlds: { s1: 0 }, units: { a: { space: "s1", unit: 0 } } });
});

test("pruning does nothing on an empty live list or on a first pass", () => {
  const l = live({ spaces: ["s1"], terminals: ["a"] });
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
  const first = live({ spaces: ["s1", "s2"], terminals: ["a", "b"] });
  const second = live({ spaces: ["s1"], terminals: ["a"] });
  const p1 = pruneIcons(saved2(), first, null, ready(null));
  const p2 = pruneIcons(saved2(), second, p1.next, ready(null));
  assert.equal(p2.changed, false);
  const p3 = pruneIcons(saved2(), second, p2.next, ready(null));
  assert.equal(p3.changed, true);
});

test("pruning keeps entries of a machine that is loading, unavailable or not listed", () => {
  const l = live({ spaces: ["s1"], terminals: ["a"] });
  for (const machines of [[{ name: null, layout: "loading" }], [{ name: null, layout: "unavailable" }], [], ready("vps")]) {
    const prev = pruneIcons(saved2(), l, null, ready(null)).next;
    const r = pruneIcons(saved2(), l, prev, machines);
    assert.equal(r.changed, false, JSON.stringify(machines));
    assert.deepEqual(r.saved, saved2());
  }
  const prevLoading = pruneIcons(saved2(), l, null, [{ name: null, layout: "loading" }]).next;
  assert.equal(pruneIcons(saved2(), l, prevLoading, ready(null)).changed, false);
});

test("a ready machine with no listed terminals keeps its units while another machine has terminals", () => {
  const saved = { worlds: {}, units: { "vps/x": { space: "vps/s1", unit: 0 }, a: { space: "s1", unit: 0 } } };
  const l = live({ terminals: ["a"] });
  const machines = ready(null, "vps");
  const prev = pruneIcons(saved, l, null, machines).next;
  const r = pruneIcons(saved, l, prev, machines);
  assert.deepEqual(r.saved.units["vps/x"], { space: "vps/s1", unit: 0 });
  assert.equal(r.changed, false);
});

test("a machine/ prefixed address is pruned only when that machine is listed and ready", () => {
  const saved = { worlds: { "vps/s1": 2 }, units: { "vps/x": { space: "vps/s1", unit: 1 } } };
  const l = live({ spaces: ["vps/s2"], terminals: ["vps/t9"] });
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

test("an address in agents() but not yet in terminals() is kept", () => {
  const saved = { worlds: { s1: 0 }, units: { a: { space: "s1", unit: 0 }, n: { space: "s1", unit: 1 } } };
  const l = live({ spaces: ["s1"], terminals: ["a"], agents: ["a", "n"] });
  const prev = pruneIcons(saved, l, null, ready(null)).next;
  const r = pruneIcons(saved, l, prev, ready(null));
  assert.equal(r.changed, false);
  assert.ok(r.saved.units.n);
});

test("an agents()-only address does not count as that machine's terminals being loaded", () => {
  const saved = { worlds: {}, units: { "vps/x": { space: "vps/s1", unit: 0 } } };
  const l = live({ agents: ["vps/y"], terminals: [] });
  const prev = pruneIcons(saved, l, null, ready("vps")).next;
  const r = pruneIcons(saved, l, prev, ready("vps"));
  assert.equal(r.changed, false);
  assert.ok(r.saved.units["vps/x"]);
});

test("seven stale entries and one open space still give a new space an unused world", () => {
  const worlds = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`old${i}`, i]));
  const { saved } = assignIcons({ worlds, units: {} }, [entry("open")]);
  assert.equal(saved.worlds.open, 7);
  const more = assignIcons(saved, [entry("open"), entry("next")]).saved;
  assert.equal(more.worlds.next, 0);
});

test("an agent kept into another space gets a free unit there", () => {
  const start = {
    worlds: { s1: 0, s2: 1 },
    units: { a: { space: "s1", unit: 0 }, b: { space: "s2", unit: 0 }, c: { space: "s2", unit: 1 } },
  };
  const r = assignIcons(start, [entry("s1"), entry("s2", "a", "b", "c")]);
  assert.deepEqual(r.saved.units.a, { space: "s2", unit: 2 });
  assert.deepEqual(r.saved.units.b, { space: "s2", unit: 0 });
  assert.equal(r.changed, true);
});

test("changed is false when assignment and pruning change nothing", () => {
  const tree = [entry("s1", "a", "b")];
  const { saved } = assignIcons(empty(), tree);
  assert.equal(assignIcons(saved, tree).changed, false);
  const l = live({ spaces: ["s1"], terminals: ["a", "b"], agents: ["a", "b"] });
  const prev = pruneIcons(saved, l, null, ready(null)).next;
  const r = pruneIcons(saved, l, prev, ready(null));
  assert.equal(r.changed, false);
  assert.deepEqual(r.saved, saved);
  assert.equal(r.next.live, l);
});

test("assignIcons does not modify the saved value it is given", () => {
  const start = empty();
  assignIcons(start, [entry("s1", "a")]);
  assert.deepEqual(start, empty());
});

test("a newcomer avoids units held by live agents in its space even when every unit has a saved use", () => {
  const units = { t1: 0, t2: 1, t3: 2, t4: 3, t5: 4, t6: 5, t7: 6, t8: 7, t9: 0 };
  const saved = { worlds: { s1: 0 }, units: Object.fromEntries(Object.entries(units).map(([a, unit]) => [a, { space: "s1", unit }])) };
  const { saved: out } = assignIcons(saved, [entry("s1", "t9", "t2", "new")]);
  assert.equal(out.units.new.unit, 2);
});

test("a ready machine with no live spaces keeps its worlds while another machine has spaces", () => {
  const saved = { worlds: { "vps/s1": 0, s2: 1 }, units: {} };
  const l = live({ spaces: ["s2"], terminals: ["t1"] });
  const prev = pruneIcons(saved, l, null, ready(null, "vps")).next;
  const r = pruneIcons(saved, live({ spaces: ["s2"], terminals: ["t1"] }), prev, ready(null, "vps"));
  assert.equal(r.changed, false);
  assert.equal(r.saved.worlds["vps/s1"], 0);
});

test("a new space skips worlds held by other live spaces even when saved offline spaces fill the rest", () => {
  const saved = { worlds: { s1: 0, "vps/o1": 1, "vps/o2": 2, "vps/o3": 3, "vps/o4": 4, "vps/o5": 5, "vps/o6": 6, "vps/o7": 7 }, units: {} };
  const { saved: out } = assignIcons(saved, [entry("s1"), entry("s2")]);
  assert.equal(out.worlds.s1, 0);
  assert.notEqual(out.worlds.s2, 0);
});
