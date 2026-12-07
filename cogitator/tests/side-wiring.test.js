import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mount, mock, storage } from "./load.js";

const SIDE = "mods/cogitator-side/main.js";
// theme() is flat at runtime (herdr.d.ts); only themes/*.json nests colors.
const THEME = {
  foreground: "#9fe8a0", chrome: "#0c150e", raised: "#142318", selected: "#1a2e1f", border: "#2a4730",
  accent: "#7ef07a", muted: "#7fbd83", dim: "#70a874", blocked: "#e8a93a",
};

const space = (id, name, extra = {}) => ({ id, name, tabs: [], status: "idle", active: false, machine: null, ...extra });
const agent = (address, spaceId, extra = {}) => ({
  address, space: spaceId, tab: `${spaceId}-tab`, status: "idle", title: "", focused: false, program: { name: "Codex", key: "codex" }, ...extra,
});
const load = ({ spaces, agents }) => {
  mock.spaces = spaces;
  mock.agents = agents;
  mock.terminals = agents.map((a) => ({ address: a.address }));
};
const glyphs = () => mock.svgs.filter((p) => p.includes("/glyph/")).map((p) => p.split("/").pop());

beforeEach(() => {
  mock.reset();
  storage.clear();
  mock.theme = THEME;
  mock.machines = [{ name: null, layout: "ready" }];
});

test("clicking a space row runs space.select with its id", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render, click } = await mount(SIDE);
  render();
  click("space:s1");
  assert.deepEqual(mock.runCalls, [["space.select", { id: "s1" }]]);
});

test("clicking an agent row runs agent.focus with its address", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1")] });
  const { render, click } = await mount(SIDE);
  render();
  click("agent:t1");
  assert.deepEqual(mock.runCalls, [["agent.focus", { terminal: "t1" }]]);
});

test("every row has an accessible label naming the agent and its status", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1", { status: "blocked", title: "refactor" })] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.labels["agent:t1"], "refactor, orders");
  assert.ok(mock.labels["space:s1"]);
});

test("render passes every agent to setAgentOrder in sidebar order", async () => {
  load({
    spaces: [space("s1", "alpha"), space("s2", "beta")],
    agents: [agent("t3", "s2"), agent("t1", "s1"), agent("t2", "s1")],
  });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(mock.orderCalls.at(-1), ["t1", "t2", "t3"]);
});

test("no spaces shows NO SIGNAL", async () => {
  load({ spaces: [], agents: [] });
  const { render, text } = await mount(SIDE);
  render();
  assert.match(text(), /NO SIGNAL/);
});

test("a space with no agents shows — as its count", async () => {
  load({ spaces: [space("s1", "alpha"), space("s2", "beta")], agents: [agent("t1", "s2")] });
  const { render, text } = await mount(SIDE);
  render();
  assert.match(text(), /ALPHA/);
  assert.ok(mock.texts.includes("—"), "no — count");
  assert.ok(mock.texts.includes("01"), "no 01 count");
});

test("icons are saved once and not rewritten on an identical render", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1")] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(storage.writes, 1);
  const saved = JSON.parse(storage.getItem("icons"));
  assert.equal(saved.worlds.s1, 0);
  assert.deepEqual(saved.units.t1, { space: "s1", unit: 0 });
  render();
  render();
  assert.equal(storage.writes, 1);
});

test("nothing is written to storage while checking", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1")] });
  mock.checking = true;
  const { render } = await mount(SIDE);
  render();
  render();
  assert.equal(storage.writes, 0);
});

test("an active space and a focused agent are filled with the raised and selected colors", async () => {
  load({
    spaces: [space("s1", "alpha", { active: true }), space("s2", "beta")],
    agents: [agent("t1", "s1", { focused: true }), agent("t2", "s1"), agent("t3", "s2")],
  });
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.fills.filter((c) => c === THEME.raised).length, 1);
  assert.equal(mock.fills.filter((c) => c === THEME.selected).length, 1);
});

test("space labels count agents in words", async () => {
  load({ spaces: [space("s1", "alpha"), space("s2", "beta"), space("s3", "gamma")], agents: [agent("t1", "s1"), agent("t2", "s3"), agent("t3", "s3")] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.labels["space:s1"], "alpha, 1 agent");
  assert.equal(mock.labels["space:s2"], "beta, no agents");
  assert.equal(mock.labels["space:s3"], "gamma, 2 agents");
});

test("icons saved by another view of the mod are used on the next render", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render } = await mount(SIDE);
  render();
  storage.setItem("icons", JSON.stringify({ worlds: { s1: 0, s9: 1 }, units: {} }));
  load({ spaces: [space("s1", "alpha"), space("s2", "beta")], agents: [] });
  render();
  assert.equal(JSON.parse(storage.getItem("icons")).worlds.s2, 2);
});

test("saved icons from an earlier session are used and not rewritten", async () => {
  storage.setItem("icons", JSON.stringify({ worlds: { s1: 3 }, units: { t1: { space: "s1", unit: 5 } } }));
  storage.writes = 0;
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1")] });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(glyphs(), ["ice.svg", "inquisitor.svg"]);
  assert.equal(storage.writes, 0);
});

test("three agents in one space show three different units", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1"), agent("t2", "s1"), agent("t3", "s1")] });
  const { render } = await mount(SIDE);
  render();
  const units = glyphs().slice(1);
  assert.equal(new Set(units).size, 3);
});

test("closing one space keeps the other rows' world and unit icons", async () => {
  const a = space("s1", "alpha");
  const b = space("s2", "beta");
  load({ spaces: [a, b], agents: [agent("t1", "s1"), agent("t2", "s2"), agent("t3", "s2")] });
  const { render } = await mount(SIDE);
  render();
  const [, , worldB, unitB1, unitB2] = glyphs();
  assert.notEqual(unitB1, unitB2);
  load({ spaces: [b], agents: [agent("t2", "s2"), agent("t3", "s2")] });
  render();
  render();
  assert.deepEqual(glyphs(), [worldB, unitB1, unitB2]);
});

test("the header + button runs space.new", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render, click } = await mount(SIDE);
  render();
  assert.ok(mock.labels["header:new-space"]);
  assert.deepEqual(mock.runCalls, []);
  click("header:new-space");
  assert.deepEqual(mock.runCalls, [["space.new", {}]]);
});

test("a remote space row shows its machine name", async () => {
  load({ spaces: [space("s1", "alpha", { machine: "forge-box" }), space("s2", "beta")], agents: [] });
  const { render } = await mount(SIDE);
  render();
  assert.ok(mock.texts.includes("forge-box"), "no machine name");
  assert.ok(mock.texts.includes("ALPHA"), "machine name is joined to the space name");
  assert.equal(mock.texts.filter((x) => x === "forge-box").length, 1);
});

test("the section row shows the space count as two digits", async () => {
  load({ spaces: [space("s1", "a"), space("s2", "b"), space("s3", "c")], agents: [] });
  const { render } = await mount(SIDE);
  render();
  assert.ok(mock.texts.includes("SPACES"));
  assert.ok(mock.texts.includes("03"));
});
