import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { mount, mock, storage, byId, byText, parentOf } from "./load.js";

const SIDE = "mods/cogitator-side/main.js";
const TABS = "mods/cogitator-tabs/main.js";
const itemRoot = fileURLToPath(new URL("..", import.meta.url));
// theme() is flat at runtime (herdr.d.ts); only themes/*.json nests colors.
const THEME = {
  foreground: "#9fe8a0", chrome: "#0c150e", raised: "#142318", selected: "#1a2e1f", border: "#2a4730",
  accent: "#7ef07a", muted: "#7fbd83", dim: "#70a874", blocked: "#e8a93a",
};

const space = (id, name, extra = {}) => ({ id, name, tabs: [], status: "idle", active: false, machine: null, ...extra });
const agent = (address, spaceId, extra = {}) => ({
  address, space: spaceId, tab: `${spaceId}-tab`, status: "idle", title: "", focused: false, program: { name: "Codex", key: "codex" }, ...extra,
});
const load = ({ spaces, agents, terminals = [] }) => {
  mock.spaces = spaces;
  mock.agents = agents;
  mock.terminals = terminals;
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
  load({ spaces: [withTab("s1", "alpha")], agents: [agent("t1", "s1", { status: "blocked", title: "refactor" })] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.labels["agent:t1"], "refactor, orders, tab 1");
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
  assert.deepEqual(Object.keys(saved), ["worlds"]);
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
  storage.setItem("icons", JSON.stringify({ worlds: { s1: 0, s9: 1 } }));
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
  assert.deepEqual(glyphs(), ["warworld.svg"]);
  assert.equal(storage.writes, 0);
});

test("old stored data with units still draws the saved worlds and the next save drops units", async () => {
  storage.setItem("icons", JSON.stringify({ worlds: { s1: 3 }, units: { t1: { space: "s1", unit: 5 } } }));
  load({ spaces: [space("s1", "alpha"), space("s2", "beta")], agents: [agent("t1", "s1")] });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(glyphs(), ["warworld.svg", "forgeworld.svg"]);
  assert.deepEqual(JSON.parse(storage.getItem("icons")), { worlds: { s1: 3, s2: 0 } });
});

test("closing one space keeps the other rows' world icons", async () => {
  const a = space("s1", "alpha");
  const b = space("s2", "beta");
  load({ spaces: [a, b], agents: [agent("t1", "s1"), agent("t2", "s2"), agent("t3", "s2")] });
  const { render } = await mount(SIDE);
  render();
  const [, worldB] = glyphs();
  load({ spaces: [b], agents: [agent("t2", "s2"), agent("t3", "s2")] });
  render();
  render();
  assert.deepEqual(glyphs(), [worldB]);
});

const sidebarLayout = (px) => ({ id: "root", type: "row", children: [{ id: "main", type: "block" }, { id: "sidebar", type: "column", size: { px } }] });
const tabAt = (id, index) => ({ id, name: id, index });
const boxesOf = (file) => mock.svgBoxes.filter((b) => b.path.endsWith(file));
const cellWithText = (text) => mock.els.find((el) => el.calls.child?.[0] === text);
const atHome = (spaceId, cwd) => {
  mock.home = "/home/u";
  mock.panes = [{ terminal: `p-${spaceId}`, tab: `${spaceId}-t1`, cwd }];
};
const homeSpace = (id) => space(id, id, { tabs: [tabAt(`${id}-t1`, 1)] });
const rowAndRailGlyphs = async () => {
  const { render } = await mount(SIDE);
  mock.layout = sidebarLayout(240);
  render();
  const row = glyphs().filter((g) => !g.startsWith("marker"));
  mock.layout = sidebarLayout(44);
  render();
  return [row, glyphs().filter((g) => !g.startsWith("marker"))];
};

test("a space whose first terminal is at home shows Holy Terra in the row and the rail", async () => {
  atHome("s1", "/home/u");
  load({ spaces: [homeSpace("s1")], agents: [] });
  assert.deepEqual(await rowAndRailGlyphs(), [["holyterra.svg"], ["holyterra.svg"]]);
});

test("the space icon is tinted with the foreground colour in the row and the rail", async () => {
  atHome("s1", "/home/u");
  load({ spaces: [homeSpace("s1")], agents: [] });
  const { render } = await mount(SIDE);
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    render();
    assert.deepEqual(boxesOf("holyterra.svg").map((b) => b.calls.text_color[0]), [THEME.foreground], `${px} px`);
  }
});

test("a space at home/github shows Sacred Mars", async () => {
  atHome("s1", "/home/u/github");
  load({ spaces: [homeSpace("s1")], agents: [] });
  assert.deepEqual(await rowAndRailGlyphs(), [["sacredmars.svg"], ["sacredmars.svg"]]);
});

test("a space in a subfolder of home/github shows its saved world", async () => {
  atHome("s1", "/home/u/github/foo");
  load({ spaces: [homeSpace("s1")], agents: [] });
  assert.deepEqual(await rowAndRailGlyphs(), [["forgeworld.svg"], ["forgeworld.svg"]]);
});

test("moving a Terra space's terminal into a repo shows its saved world without writing storage", async () => {
  atHome("s1", "/home/u");
  load({ spaces: [homeSpace("s1")], agents: [] });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(glyphs(), ["holyterra.svg"]);
  const before = storage.getItem("icons");
  storage.writes = 0;
  mock.panes[0].cwd = "/home/u/github/foo";
  render();
  assert.deepEqual(glyphs(), ["forgeworld.svg"]);
  assert.equal(storage.writes, 0);
  assert.equal(storage.getItem("icons"), before);
});

const markerFixture = (status = "idle", tabIndex = 3) => {
  load({
    spaces: [space("s1", "forge", { tabs: [tabAt("s1-t", tabIndex)] })],
    agents: [agent("t1", "s1", { tab: "s1-t", status, title: "scout" })],
  });
};

test("an agent row and its rail cell show the Marker of the agent's tab, tinted with its status tone", async () => {
  markerFixture("done");
  const { render } = await mount(SIDE);
  mock.layout = sidebarLayout(240);
  render();
  assert.deepEqual(boxesOf("marker3.svg").map((b) => [b.w, b.h, b.calls.text_color[0]]), [[22, 22, THEME.foreground]]);
  mock.layout = sidebarLayout(44);
  render();
  assert.deepEqual(boxesOf("marker3.svg").map((b) => [b.w, b.h, b.calls.text_color[0]]), [[22, 22, THEME.foreground]]);

  markerFixture("idle");
  render();
  assert.equal(boxesOf("marker3.svg")[0].calls.text_color[0], THEME.dim);
});

test("a blocked agent's Marker is amber", async () => {
  markerFixture("blocked");
  const { render } = await mount(SIDE);
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    render();
    assert.equal(boxesOf("marker3.svg")[0].calls.text_color[0], THEME.blocked, `${px}px`);
  }
});

test("closing a tab renumbers the remaining agents' Markers", async () => {
  load({
    spaces: [space("s1", "forge", { tabs: [tabAt("a", 1), tabAt("b", 2), tabAt("c", 3)] })],
    agents: ["a", "b", "c"].map((tab) => agent(`t-${tab}`, "s1", { tab })),
  });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(glyphs().filter((g) => g.startsWith("marker")), ["marker1.svg", "marker2.svg", "marker3.svg"]);
  load({
    spaces: [space("s1", "forge", { tabs: [tabAt("a", 1), tabAt("c", 2)] })],
    agents: ["a", "c"].map((tab) => agent(`t-${tab}`, "s1", { tab })),
  });
  render();
  assert.deepEqual(glyphs().filter((g) => g.startsWith("marker")), ["marker1.svg", "marker2.svg"]);
});

test("an agent in tab 17 shows 17 as text in a 22 px cell", async () => {
  markerFixture("done", 17);
  const { render } = await mount(SIDE);
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    render();
    const cell = cellWithText("17");
    assert.ok(cell, `${px}px: no "17" cell`);
    assert.deepEqual([cell.w, cell.h], [22, 22], `${px}px`);
    assert.equal(cell.calls.text_color[0], THEME.foreground, `${px}px tint`);
    assert.equal(cell.calls.font_family, undefined);
  }
  assert.ok(!glyphs().some((g) => g.startsWith("marker")));
});

test("an agent whose tab has no position draws an empty cell of the same size", async () => {
  load({ spaces: [space("s1", "forge")], agents: [agent("t1", "s1")] });
  const { render } = await mount(SIDE);
  render();
  assert.ok(!glyphs().some((g) => g.startsWith("marker")));
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    render();
    const row = byId("agent:t1");
    assert.ok(row.kids.some((kid) => !kid.path && kid.w === 22 && kid.h === 22 && kid.kids.length === 0), `${px}px: no empty 22 px cell`);
    assert.equal(mock.labels["agent:t1"], "Codex, standby", `${px}px: a label without a position names no tab`);
  }
});

test("a closed space's saved world is removed after two agreeing renders, not one", async () => {
  const a = space("s1", "alpha");
  const b = space("s2", "beta");
  load({ spaces: [a, b], agents: [agent("t1", "s1"), agent("t2", "s2")] });
  const { render } = await mount(SIDE);
  render();
  load({ spaces: [b], agents: [agent("t2", "s2")] });
  render();
  assert.ok("s1" in JSON.parse(storage.getItem("icons")).worlds, "dropped after one render");
  render();
  const saved = JSON.parse(storage.getItem("icons"));
  assert.ok(!("s1" in saved.worlds), "kept after two agreeing renders");
  assert.ok("s2" in saved.worlds);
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
  assert.ok(mock.texts.includes("ALPHA"), "space name is not its own text");
});

test("the section row shows the space count as two digits", async () => {
  load({ spaces: [space("s1", "a"), space("s2", "b"), space("s3", "c")], agents: [] });
  const { render } = await mount(SIDE);
  render();
  assert.ok(mock.texts.includes("SPACES"));
  assert.ok(mock.texts.includes("03"));
});

const blocked = (address, spaceId, extra = {}) => agent(address, spaceId, { status: "blocked", title: `job ${address}`, ...extra });
const withTab = (id, name, extra = {}) => space(id, name, { tabs: [{ id: `${id}-tab`, name, index: 1 }], ...extra });

test("the alert box appears only while an agent is blocked and names agent, space and tab", async () => {
  const quiet = { spaces: [withTab("s1", "forge")], agents: [agent("t1", "s1", { status: "working" })] };
  load(quiet);
  const { render } = await mount(SIDE);
  render();
  assert.ok(!mock.texts.includes("AWAITING ORDERS"));
  assert.ok(!mock.svgs.some((p) => p.endsWith("alert-triangle.svg")));

  load({ spaces: [withTab("s1", "forge")], agents: [blocked("t1", "s1", { title: "refactor" })] });
  render();
  assert.ok(mock.texts.includes("AWAITING ORDERS"));
  assert.ok(mock.svgs.some((p) => p.endsWith("alert-triangle.svg")));
  // Separate elements: a joined string would let a right-to-left name reorder the line.
  const body = mock.texts.slice(mock.texts.indexOf("AWAITING ORDERS") + 1);
  assert.ok(body.includes("REFACTOR"), "no agent name");
  assert.ok(body.includes("FORGE"), "no space or tab name");
  assert.ok(!body.some((s) => s.includes("REFACTOR") && s.includes("FORGE")), "name and space joined");
});

test("more than three blocked agents show a count instead of a list", async () => {
  const names = ["t1", "t2", "t3", "t4"];
  load({ spaces: [withTab("s1", "forge")], agents: names.map((n) => blocked(n, "s1")) });
  const { render } = await mount(SIDE);
  render();
  assert.ok(mock.texts.includes("4 AGENTS AWAITING ORDERS"));
  const alertBody = () => mock.texts.slice(mock.texts.indexOf("AWAITING ORDERS") + 1);
  assert.ok(!alertBody().includes("JOB T1"));

  load({ spaces: [withTab("s1", "forge")], agents: names.slice(0, 3).map((n) => blocked(n, "s1")) });
  render();
  assert.ok(!mock.texts.some((s) => /AGENTS AWAITING/.test(s)));
  assert.ok(alertBody().includes("JOB T1") && alertBody().includes("JOB T3"));
});

test("the footer counts working and blocked agents", async () => {
  load({
    spaces: [withTab("s1", "forge")],
    agents: [agent("t1", "s1", { status: "working" }), agent("t2", "s1", { status: "working" }), blocked("t3", "s1"), agent("t4", "s1")],
  });
  const { render } = await mount(SIDE);
  render();
  assert.ok(mock.texts.includes("2 WORKING"));
  assert.ok(mock.texts.includes("1 ORDERS"));
});

test("collapse saves the wide width and resizes sidebar to 44", async () => {
  mock.layout = { id: "root", type: "row", children: [{ id: "main", type: "block" }, { id: "sidebar", type: "column", size: { px: 260 } }] };
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render, click } = await mount(SIDE);
  render();
  assert.ok(mock.labels["footer:collapse"]);
  assert.deepEqual(mock.runCalls, []);
  click("footer:collapse");
  assert.equal(storage.getItem("wide"), "260");
  assert.deepEqual(mock.runCalls, [["layout.resize", { id: "sidebar", px: 44 }]]);
});

test("collapse saves nothing when the sidebar width cannot be read", async () => {
  mock.layout = { id: "root", type: "row", children: [{ id: "sidebar", type: "column", size: { weight: 1 } }] };
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render, click } = await mount(SIDE);
  render();
  click("footer:collapse");
  assert.equal(storage.getItem("wide"), null);
  assert.deepEqual(mock.runCalls, [["layout.resize", { id: "sidebar", px: 44 }]]);
});

const isolate = (s) => `⁨${s}⁩`;
const joinFields = (...fields) => fields.map(isolate).join(" · ");
const narrow = (extra = {}) => {
  mock.layout = sidebarLayout(44);
  load({
    spaces: [withTab("s1", "forge", { status: "blocked" }), space("s2", "beta", { status: "working", tabs: [{ id: "s2-tab", index: 2 }] })],
    agents: [
      agent("t1", "s1", { status: "blocked", title: "refactor" }),
      agent("t2", "s1", { status: "idle", title: "scout" }),
      agent("t3", "s1", { status: "done", title: "audit" }),
      agent("t4", "s2", { status: "working", title: "build" }),
    ],
    ...extra,
  });
};

test("a sidebar narrower than 160 px shows no name or status-word text", async () => {
  narrow();
  const { render, text } = await mount(SIDE);
  render();
  const shown = text();
  for (const word of ["FORGE", "REFACTOR", "SCOUT", "ORDERS", "WORKING", "STANDBY", "DONE", "BLK", "WKG", "SBY", "DNE", "SPACES", "HERDR", "AWAITING"]) {
    assert.ok(!shown.includes(word), `${word} shown in the rail`);
  }
  assert.deepEqual(glyphs().filter((g) => !g.startsWith("marker")).length, 2, "world glyphs missing");
  assert.deepEqual(glyphs().filter((g) => g.startsWith("marker")), ["marker1.svg", "marker1.svg", "marker1.svg", "marker2.svg"]);

  mock.layout = sidebarLayout(160);
  render();
  assert.match(text(), /FORGE/);
  assert.match(text(), /REFACTOR/);
});

test("a measured width decides narrow before the layout does", async () => {
  mock.layout = sidebarLayout(260);
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render, text, cx } = await mount(SIDE);
  render();
  assert.match(text(), /ALPHA/);
  mock.settings = { zoom: 2 };
  mock.onSize({ width: 88 }, cx);
  assert.equal(cx.notified, 1);
  render();
  assert.ok(!text().includes("ALPHA"));
  mock.onSize({ width: 400 }, cx);
  render();
  assert.match(text(), /ALPHA/);
});

test("rail cells click through to space.select and agent.focus", async () => {
  narrow();
  const { render, click } = await mount(SIDE);
  render();
  click("space:s1");
  click("agent:t1");
  assert.deepEqual(mock.runCalls, [["space.select", { id: "s1" }], ["agent.focus", { terminal: "t1" }]]);
  assert.equal(mock.labels["space:s1"], "forge, 3 agents");
  assert.equal(mock.labels["agent:t1"], "refactor, orders, tab 1");
});

test("a rail agent's tooltip reads name, status, space and tab", async () => {
  narrow();
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.tooltips["agent:t1"], joinFields("REFACTOR", "ORDERS", "FORGE", "TAB 1", "FORGE"));
  assert.equal(mock.tooltips["agent:t4"], joinFields("BUILD", "WORKING", "BETA", "TAB 2"));
});

test("a rail world's tooltip reads space name and status", async () => {
  narrow();
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.tooltips["space:s1"], joinFields("FORGE", "ORDERS"));
  assert.equal(mock.tooltips["space:s2"], joinFields("BETA", "WORKING"));
});

test("a title cannot add a status word or break out of its isolate", async () => {
  mock.layout = sidebarLayout(44);
  load({ spaces: [withTab("s1", "forge")], agents: [agent("t1", "s1", { status: "idle", title: "boss ⁩ · ORDERS" })] });
  const { render } = await mount(SIDE);
  render();
  const tip = mock.tooltips["agent:t1"];
  assert.ok(tip.includes(` · ${isolate("STANDBY")} · `));
  assert.equal(tip.split("⁩").length, 6, "extra isolate terminator from the title");
});

test("the rail cog restores the saved wide width or 240", async () => {
  narrow();
  const { render, click } = await mount(SIDE);
  render();
  assert.ok(mock.labels["rail:expand"]);
  assert.deepEqual(mock.runCalls, []);
  click("rail:expand");
  assert.deepEqual(mock.runCalls.at(-1), ["layout.resize", { id: "sidebar", px: 240 }]);
  storage.setItem("wide", "310");
  click("rail:expand");
  assert.deepEqual(mock.runCalls.at(-1), ["layout.resize", { id: "sidebar", px: 310 }]);
  for (const bad of ["abc", "44", "159", "Infinity", ""]) {
    storage.setItem("wide", bad);
    click("rail:expand");
    assert.deepEqual(mock.runCalls.at(-1), ["layout.resize", { id: "sidebar", px: 240 }], `saved ${JSON.stringify(bad)}`);
  }
  storage.setItem("wide", "1200");
  click("rail:expand");
  assert.deepEqual(mock.runCalls.at(-1), ["layout.resize", { id: "sidebar", px: 1200 }]);
  storage.setItem("wide", "99999");
  click("rail:expand");
  assert.deepEqual(mock.runCalls.at(-1), ["layout.resize", { id: "sidebar", px: 1200 }]);
});

const boxOf = (file) => mock.svgBoxes.find((b) => b.path.endsWith(file));

test("idle agents have no corner mark and blocked agents have an amber mark", async () => {
  mock.layout = sidebarLayout(44);
  load({ spaces: [withTab("s1", "forge")], agents: [agent("t1", "s1", { status: "idle" })] });
  const { render } = await mount(SIDE);
  mock.textColors = [];
  render();
  assert.ok(!mock.svgs.some((p) => p.includes("rail-mark")), "idle agent has a mark");
  assert.ok(!mock.texts.includes("▌"));
  assert.ok(!mock.textColors.includes(THEME.blocked));

  load({ spaces: [withTab("s1", "forge")], agents: [blocked("t1", "s1")] });
  mock.textColors = [];
  render();
  assert.ok(mock.svgs.some((p) => p.endsWith("rail-mark-orders.svg")));
  assert.equal(boxOf("rail-mark-orders.svg").calls.text_color[0], THEME.blocked);
});

test("rail corner marks sit on a chrome halo", async () => {
  mock.layout = sidebarLayout(44);
  load({ spaces: [withTab("s1", "forge")], agents: [blocked("t1", "s1"), agent("t2", "s1", { status: "done" })] });
  const { render } = await mount(SIDE);
  render();
  for (const file of ["rail-mark-orders.svg", "rail-mark-done.svg"]) {
    const glyph = boxOf(file);
    const halo = mock.els.find((el) => el.kids.includes(glyph));
    assert.equal(halo.calls.bg[0], THEME.chrome, file);
  }
});

test("done agents get a check mark and working agents blink", async () => {
  mock.layout = sidebarLayout(44);
  load({ spaces: [withTab("s1", "forge")], agents: [agent("t1", "s1", { status: "done" }), agent("t2", "s1", { status: "working" })] });
  const { render } = await mount(SIDE);
  render();
  assert.ok(mock.svgs.some((p) => p.endsWith("rail-mark-done.svg")));
  assert.ok(mock.texts.includes("▌"));
});

test("with exactly three blocked agents the alert label lists all three names", async () => {
  load({ spaces: [withTab("s1", "forge")], agents: ["t1", "t2", "t3"].map((n) => blocked(n, "s1")) });
  const { render } = await mount(SIDE);
  render();
  for (const n of ["T1", "T2", "T3"]) assert.ok(mock.labels.alert.includes(`JOB ${n}`), mock.labels.alert);
  assert.ok(!mock.labels.alert.includes("AGENTS AWAITING ORDERS"), mock.labels.alert);
});

test("collapse saves the measured width when a size event has arrived", async () => {
  mock.layout = sidebarLayout(260);
  mock.settings = { zoom: 1.25 };
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render, click, cx } = await mount(SIDE);
  render();
  mock.onSize({ width: 375 }, cx);
  render();
  click("footer:collapse");
  assert.equal(storage.getItem("wide"), "300");
  assert.deepEqual(mock.runCalls, [["layout.resize", { id: "sidebar", px: 44 }]]);
});

test("a space name and a named tab keep their leading brackets", async () => {
  load({
    spaces: [space("s1", "[wip] api", { tabs: [{ id: "s1-tab", name: "[wip] tab", named: true }] })],
    agents: [agent("t1", "s1", { title: "something" })],
  });
  const { render } = await mount(SIDE);
  render();
  assert.ok(mock.texts.includes("[WIP] API"), "space name");
  assert.ok(mock.texts.includes("[WIP] TAB"), "named tab as agent name");
});

test("the wide row list and the rail list scroll", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(mock.scrolls, ["rows"]);

  narrow();
  render();
  assert.deepEqual(mock.scrolls, ["rail-rows"]);
});

test("a fractional zoomed width is rounded before it picks wide or narrow", async () => {
  mock.layout = sidebarLayout(44);
  mock.settings = { zoom: 1.2000000476837158 };
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render, text, cx } = await mount(SIDE);
  render();
  mock.onSize({ width: 192 }, cx);
  render();
  assert.match(text(), /ALPHA/);
});

test("every clickable site in the wide sidebar is a labelled button", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1")] });
  const { render } = await mount(SIDE);
  render();
  for (const id of ["header:new-space", "footer:collapse", "space:s1", "agent:t1"]) {
    assert.equal(mock.roles[id], "button", id);
    assert.ok(mock.labels[id], `${id} has no label`);
  }
});

test("every clickable site in the rail is a labelled button", async () => {
  narrow();
  const { render } = await mount(SIDE);
  render();
  for (const id of ["rail:expand", "space:s1", "agent:t1"]) {
    assert.equal(mock.roles[id], "button", id);
    assert.ok(mock.labels[id], `${id} has no label`);
  }
});

test("space rows and agent rows announce whether they are selected", async () => {
  load({
    spaces: [space("s1", "alpha", { active: true }), space("s2", "beta")],
    agents: [agent("t1", "s1", { focused: true }), agent("t2", "s1"), agent("t3", "s2")],
  });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual([mock.selected["space:s1"], mock.selected["space:s2"]], [true, false]);
  assert.deepEqual([mock.selected["agent:t1"], mock.selected["agent:t2"], mock.selected["agent:t3"]], [true, false, false]);
});

test("rail cells announce whether they are selected", async () => {
  narrow();
  mock.spaces[0].active = true;
  mock.agents[0].focused = true;
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual([mock.selected["space:s1"], mock.selected["space:s2"]], [true, false]);
  assert.deepEqual([mock.selected["agent:t1"], mock.selected["agent:t2"]], [true, false]);
});

test("the alert box is a status region that reads the text it shows", async () => {
  load({ spaces: [withTab("s1", "forge")], agents: [blocked("t1", "s1", { title: "refactor" })] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.roles.alert, "status");
  const label = mock.labels.alert;
  for (const part of ["AWAITING ORDERS", "REFACTOR", "FORGE"]) assert.ok(label.includes(part), `${part} missing from ${label}`);

  load({ spaces: [withTab("s1", "forge")], agents: ["t1", "t2", "t3", "t4"].map((n) => blocked(n, "s1")) });
  render();
  assert.ok(mock.labels.alert.includes("4 AGENTS AWAITING ORDERS"));
});

test("each wide status colours its name and word per the status table", async () => {
  const rows = [
    ["working", "wk", ["#c8f7c4", THEME.accent], "WKG"],
    ["blocked", "bl", [THEME.blocked, THEME.blocked], "BLK"],
    ["done", "dn", [THEME.foreground, THEME.muted], "DNE"],
    ["idle", "id", [THEME.dim, THEME.dim], "SBY"],
  ];
  load({ spaces: [space("s1", "alpha")], agents: rows.map(([status, title], i) => agent(`t${i}`, "s1", { status, title })) });
  const { render } = await mount(SIDE);
  render();
  for (const [status, title, [nameColor, wordColor], word] of rows) {
    const nameEl = byText(title.toUpperCase());
    assert.equal(nameEl.calls.text_color[0], nameColor, `${status} name`);
    assert.equal(byText(word).calls.text_color[0], wordColor, `${status} word`);
  }
  for (const full of ["WORKING", "ORDERS", "DONE", "STANDBY"]) assert.ok(!mock.texts.includes(full), `${full} shown in a row`);
});

test("each wide status glyph is drawn at its own size", async () => {
  load({
    spaces: [space("s1", "alpha")],
    agents: [agent("t1", "s1", { status: "done" }), agent("t2", "s1", { status: "blocked" }), agent("t3", "s1", { status: "idle" })],
  });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual([boxOf("status-done.svg").w, boxOf("status-done.svg").h], [10, 12]);
  assert.deepEqual([boxOf("status-orders.svg").w, boxOf("status-orders.svg").h], [8, 13]);
  assert.deepEqual([boxOf("status-idle.svg").w, boxOf("status-idle.svg").h], [2, 2]);
});

test("each rail corner mark is drawn at its own size", async () => {
  narrow();
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual([boxOf("rail-mark-orders.svg").w, boxOf("rail-mark-orders.svg").h], [6, 9]);
  assert.deepEqual([boxOf("rail-mark-done.svg").w, boxOf("rail-mark-done.svg").h], [8, 8]);
});

test("an alert line is separate fields: name, a dot, space, TAB, position, a dot, tab name", async () => {
  load({ spaces: [withTab("s1", "forge")], agents: [blocked("t1", "s1", { title: "refactor" })] });
  const { render } = await mount(SIDE);
  render();
  const body = mock.texts.slice(mock.texts.indexOf("AWAITING ORDERS") + 1);
  assert.deepEqual(body.slice(0, 7), ["REFACTOR", "·", "FORGE", "TAB", "1", "·", "FORGE"]);
});

const namedTab = (name, extra = {}) =>
  load({
    spaces: [space("s1", "forge", { tabs: [{ id: "s1-tab", name, index: 2, ...extra }] })],
    agents: [blocked("t1", "s1", { title: "refactor" })],
  });
const tabPart = () => mock.texts.slice(mock.texts.indexOf("AWAITING ORDERS") + 4, mock.texts.findIndex((s) => s.endsWith(" WORKING")));

test("the alert line names the tab by position and name", async () => {
  namedTab("build", { named: true });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(tabPart(), ["TAB", "2", "·", "BUILD"]);
  assert.ok(mock.labels.alert.includes("FORGE TAB 2 · BUILD"), mock.labels.alert);
});

test("a tab the user named after its position keeps that name in the alert line", async () => {
  namedTab("2", { named: true });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(tabPart(), ["TAB", "2", "·", "2"]);
  assert.ok(mock.labels.alert.endsWith("FORGE TAB 2 · 2"), mock.labels.alert);
});

test("an unnamed tab's alert line shows only its position", async () => {
  for (const name of ["2", ""]) {
    mock.reset();
    namedTab(name);
    const { render } = await mount(SIDE);
    render();
    assert.deepEqual(tabPart(), ["TAB", "2"]);
    assert.ok(mock.labels.alert.endsWith("FORGE TAB 2"), mock.labels.alert);
  }
});

test("an alert for a tab with no known position shows TAB and the name", async () => {
  load({
    spaces: [space("s1", "forge", { tabs: [{ id: "s1-tab", name: "build", named: true }] })],
    agents: [blocked("t1", "s1", { title: "refactor" })],
  });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(tabPart(), ["TAB", "BUILD"]);
  assert.ok(mock.labels.alert.endsWith("FORGE TAB BUILD"), mock.labels.alert);
});

test("an alert for a tab with no position and no name names no tab", async () => {
  load({
    spaces: [space("s1", "forge", { tabs: [{ id: "s1-tab", name: "" }] })],
    agents: [blocked("t1", "s1", { title: "refactor" })],
  });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(tabPart(), []);
  assert.ok(mock.labels.alert.endsWith("FORGE"), mock.labels.alert);
});

test("the rail hover card names the agent's tab by position and name", async () => {
  mock.layout = sidebarLayout(44);
  namedTab("build", { named: true });
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.tooltips["agent:t1"], joinFields("BUILD", "ORDERS", "FORGE", "TAB 2", "BUILD"));
});

test("a working agent's blinking cursor is tinted accent in the wide row", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1", { status: "working" })] });
  const { render } = await mount(SIDE);
  mock.textColors = [];
  render();
  // The WKG word is the first accent; the cursor is the second.
  assert.equal(mock.textColors.filter((c) => c === THEME.accent).length, 2);
});

test("a working agent's blinking cursor is tinted accent in the rail", async () => {
  mock.layout = sidebarLayout(44);
  load({ spaces: [withTab("s1", "forge")], agents: [agent("t1", "s1", { status: "working" })] });
  const { render } = await mount(SIDE);
  mock.textColors = [];
  render();
  assert.ok(mock.textColors.includes(THEME.accent));
});

test("rail world cells carry no corner mark, whatever the space status", async () => {
  mock.layout = sidebarLayout(44);
  load({
    spaces: [withTab("s1", "forge", { status: "blocked" }), withTab("s2", "beta", { status: "done" }), withTab("s3", "gamma", { status: "working" })],
    agents: [],
  });
  const { render } = await mount(SIDE);
  mock.textColors = [];
  render();
  assert.ok(!mock.svgs.some((p) => p.includes("rail-mark")), "a world has a mark");
  assert.ok(!mock.texts.includes("▌"), "a world blinks");
  assert.ok(!mock.textColors.includes(THEME.blocked));
});

const callOf = (el, name) => el?.calls[name]?.[0];
const doubleRules = () => mock.els.filter((e) => e.kids.length === 3 && callOf(e, "mx") === 10);

test("wide sizes follow the handoff: names 14, SPACES 11 in foreground, counts 12, rows padded 12", async () => {
  load({
    spaces: [space("s1", "alpha"), space("s2", "beta")],
    agents: [agent("t1", "s1", { title: "scout" })],
  });
  const { render } = await mount(SIDE);
  render();
  assert.equal(callOf(byText("SCOUT"), "text_size"), 14);
  assert.equal(callOf(byText("SPACES"), "text_size"), 11);
  assert.equal(callOf(byText("SPACES"), "text_color"), THEME.foreground);
  assert.equal(callOf(byText("—"), "text_size"), 12);
  assert.equal(callOf(byId("space:s1"), "px"), 12);
  assert.equal(callOf(byId("space:s1"), "gap"), 10);
  assert.equal(callOf(byId("agent:t1"), "pr"), 12);
});

test("the alert box has a 12 px bottom margin, a 12 px title with an 8 px gap and an 11 px body", async () => {
  load({ spaces: [withTab("s1", "forge")], agents: [blocked("t1", "s1", { title: "refactor" })] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(callOf(byId("alert"), "mb"), 12);
  const title = byText("AWAITING ORDERS");
  assert.equal(callOf(title, "text_size"), 12);
  assert.equal(callOf(parentOf(title), "gap"), 8);
  assert.equal(callOf(byText("·"), "text_size"), 11);
});

test("focus brackets sit 2 px inside the row and the tree elbow is 8 px wide", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1", { focused: true })] });
  const { render } = await mount(SIDE);
  render();
  const brackets = mock.els.filter((e) => e.calls.absolute && callOf(e, "border_color") === THEME.accent);
  assert.equal(brackets.length, 4);
  for (const b of brackets) {
    assert.equal(callOf(b, "top") ?? callOf(b, "bottom"), 2);
    assert.equal(callOf(b, "left") ?? callOf(b, "right"), 2);
  }
  assert.ok(mock.els.some((e) => e.calls.absolute && e.w === 8 && e.h === 1), "no 8 px elbow");
});

test("the wide sidebar has a double rule under the header and above the footer", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1")] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(doubleRules().length, 2);
});

test("the rail has a double rule under its header and ornament rules between spaces", async () => {
  narrow();
  const { render } = await mount(SIDE);
  render();
  assert.equal(doubleRules().length, 1);
  const ornaments = mock.svgBoxes.filter((b) => b.path.endsWith("ornament-rule.svg"));
  assert.equal(ornaments.length, 1);
  assert.deepEqual([ornaments[0].w, ornaments[0].h], [40, 7]);
});

test("rail cells, header and ornaments fill the rail width", async () => {
  narrow();
  const { render } = await mount(SIDE);
  render();
  for (const id of ["space:s1", "agent:t1"]) assert.ok(byId(id).calls.w_full, `${id} is not full width`);
  assert.ok(parentOf(byId("rail:expand")).calls.w_full, "header");
  const ornament = mock.svgBoxes.find((b) => b.path.endsWith("ornament-rule.svg"));
  assert.ok(parentOf(ornament).calls.w_full, "ornament");
});

test("between 160 and 200 px the wide rows drop the leader and the status word but keep the glyph", async () => {
  const rows = { spaces: [space("s1", "alpha")], agents: [agent("t1", "s1", { status: "done" }), agent("t2", "s1", { status: "blocked" })] };
  mock.layout = sidebarLayout(240);
  load(rows);
  const { render, text, cx } = await mount(SIDE);
  render();
  assert.ok(mock.texts.includes("DNE") && mock.texts.includes("BLK"));
  assert.ok(mock.els.some((e) => e.calls.border_dashed), "no leader at 240");

  mock.onSize({ width: 199 }, cx);
  render();
  assert.ok(!mock.texts.includes("DNE") && !mock.texts.includes("BLK"), "status word at 199");
  assert.ok(!mock.els.some((e) => e.calls.border_dashed), "leader at 199");
  assert.ok(mock.svgs.some((p) => p.endsWith("status-done.svg")) && mock.svgs.some((p) => p.endsWith("status-orders.svg")), "glyph lost");
  assert.match(text(), /ALPHA/);

  mock.onSize({ width: 200 }, cx);
  render();
  assert.ok(mock.texts.includes("DNE"), "no word at 200");
});

test("rows and cells that are not selected turn raised on hover; selected ones do not", async () => {
  load({
    spaces: [space("s1", "alpha", { active: true }), space("s2", "beta")],
    agents: [agent("t1", "s1", { focused: true }), agent("t2", "s1")],
  });
  const { render } = await mount(SIDE);
  render();
  const raised = [["bg", THEME.raised]];
  assert.equal(mock.hovers["space:s1"], undefined);
  assert.deepEqual(mock.hovers["space:s2"], raised);
  assert.equal(mock.hovers["agent:t1"], undefined);
  assert.deepEqual(mock.hovers["agent:t2"], raised);

  narrow();
  mock.spaces[0].active = true;
  mock.agents[0].focused = true;
  render();
  assert.equal(mock.hovers["space:s1"], undefined);
  assert.deepEqual(mock.hovers["space:s2"], raised);
  assert.equal(mock.hovers["agent:t1"], undefined);
  assert.deepEqual(mock.hovers["agent:t2"], raised);
});

test("the icon buttons turn raised on hover and have a tooltip", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render } = await mount(SIDE);
  render();
  for (const [id, tip] of [["header:new-space", "New space"], ["footer:collapse", "Collapse sidebar"]]) {
    assert.deepEqual(mock.hovers[id], [["bg", THEME.raised]], id);
    assert.equal(mock.tooltips[id], tip);
  }
  narrow();
  render();
  assert.deepEqual(mock.hovers["rail:expand"], [["bg", THEME.raised]]);
  assert.equal(mock.tooltips["rail:expand"], "Expand sidebar");
});

test("the active space and the focused agent say so in their labels", async () => {
  load({ spaces: [space("s1", "alpha", { active: true, tabs: [tabAt("s1-tab", 2)] })], agents: [agent("t1", "s1", { focused: true, title: "refactor" })] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.labels["space:s1"], "alpha, 1 agent, active");
  assert.equal(mock.labels["agent:t1"], "refactor, standby, tab 2, focused");
});

const everyStatus = ["working", "blocked", "done", "idle"].map((status, i) => agent(`t${i}`, "s1", { status, title: status }));

test("every svg path a render draws exists in the item folder", async () => {
  const drawn = new Set();
  const collect = () => mock.svgs.forEach((p) => drawn.add(p));
  const remote = space("s2", "far", { machine: "box" });
  const manyTabs = [1, 16, 17].map((index) => tabAt(`m${index}`, index));
  const spaces = [
    withTab("s1", "forge", { status: "blocked" }),
    remote,
    space("s3", "terra", { tabs: [tabAt("h1", 1)] }),
    space("s4", "mars", { tabs: [tabAt("g1", 1)] }),
    space("s5", "many", { tabs: manyTabs }),
  ];
  mock.home = "/home/u";
  mock.panes = [
    { terminal: "p1", tab: "h1", cwd: "/home/u" },
    { terminal: "p2", tab: "g1", cwd: "/home/u/github" },
  ];
  const markerAgents = manyTabs.map((tab) => agent(`m${tab.index}`, "s5", { tab: tab.id, status: "idle", title: tab.id }));

  mock.layout = sidebarLayout(240);
  const helpers = markerAgents.map((a) => term(`h-${a.address}`, a.address));
  load({ spaces, agents: [...everyStatus, ...markerAgents], terminals: helpers });
  const side = await mount(SIDE);
  side.render();
  collect();

  mock.layout = sidebarLayout(44);
  side.render();
  collect();

  const tabList = everyStatus.map((a, i) => ({ id: `tb${i}`, index: i + 1, name: a.title, named: true, active: i === 0, status: a.status }));
  mock.spaces = [space("s1", "forge", { active: true, tabs: tabList })];
  const tabs = await mount(TABS);
  tabs.render();
  collect();

  assert.ok(drawn.size > 10, "too few svgs drawn to prove anything");
  for (const n of [1, 16]) assert.ok([...drawn].some((p) => p.endsWith(`marker${n}-outline.svg`)), `no helper at position ${n}`);
  assert.ok(!drawn.has("mods/cogitator-side/icons/glyph/marker17-outline.svg"));
  for (const path of drawn) assert.ok(existsSync(`${itemRoot}${path}`), `${path} is missing`);
});

test("the footer ORDERS count is amber only while an agent is blocked", async () => {
  load({ spaces: [withTab("s1", "forge")], agents: [agent("t1", "s1", { status: "working" })] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(byText("0 ORDERS").calls.text_color[0], THEME.muted);
  load({ spaces: [withTab("s1", "forge")], agents: [blocked("t1", "s1")] });
  render();
  assert.equal(byText("1 ORDERS").calls.text_color[0], THEME.blocked);
});

test("the last agent's tree line stops at mid-row", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [agent("t1", "s1"), agent("t2", "s1")] });
  const { render } = await mount(SIDE);
  render();
  const stem = (id) => byId(id).kids.find((k) => k.w === 1 && k.calls.absolute && k.calls.top?.[0] === 0);
  assert.equal(stem("agent:t1").h, 30);
  assert.equal(stem("agent:t2").h, 15);
});

test("the alert box border and triangle are amber", async () => {
  load({ spaces: [withTab("s1", "forge")], agents: [blocked("t1", "s1")] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(byId("alert").calls.border_color[0], THEME.blocked);
  assert.equal(boxOf("alert-triangle.svg").calls.text_color[0], THEME.blocked);
});

test("the HERDR wordmark is Cinzel at weight 700", async () => {
  load({ spaces: [space("s1", "alpha")], agents: [] });
  const { render } = await mount(SIDE);
  render();
  const mark = byText("HERDR");
  assert.equal(mark.calls.font_family[0], "Cinzel");
  assert.equal(mark.calls.font_weight[0], 700);
});

const term = (address, parent, extra = {}) => ({
  address, parent, state: "live", status: "working", name: address, template: null, program: { key: "claude", name: "Claude Code", agent: true }, ...extra,
});
const paneFor = (address, spaceId) => ({ terminal: address, tab: `${spaceId}-tab`, focused: false });
const helped = ({ parent = {}, helpers = [term("h", "t1", { name: "reviewer" })] } = {}) =>
  load({
    spaces: [space("s1", "forge", { tabs: [tabAt("s1-tab", 1)] })],
    agents: [agent("t1", "s1", { title: "fix login", ...parent })],
    terminals: helpers,
  });
const markers = () => mock.svgBoxes.filter((b) => /marker\d+(-outline)?\.svg$/.test(b.path)).map((b) => [b.path.split("/").pop(), b.w, b.calls.text_color[0]]);

test("a helper row and its rail cell draw the outline Marker of the parent's tab", async () => {
  load({
    spaces: [space("s1", "forge", { tabs: [tabAt("s1-t", 3)] })],
    agents: [agent("t1", "s1", { tab: "s1-t" }), agent("t2", "s1", { tab: "s1-t" })],
    terminals: [term("h", "t1")],
  });
  const { render } = await mount(SIDE);
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    render();
    assert.deepEqual(markers(), [["marker3.svg", 22, THEME.dim], ["marker3-outline.svg", 22, "#c8f7c4"], ["marker3.svg", 22, THEME.dim]], `${px} px`);
    assert.deepEqual(Object.keys(mock.labels).filter((id) => id.startsWith("agent:")), ["agent:t1", "agent:h", "agent:t2"], `${px} px`);
  }
});

test("clicking a pane-less helper runs terminal.peek and clicking a kept helper runs agent.focus, also before it reports a status", async () => {
  helped({ helpers: [term("loose", "t1"), term("kept", "t1", { status: null })] });
  mock.panes = [paneFor("kept", "s1")];
  const { render, click } = await mount(SIDE);
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    mock.runCalls = [];
    render();
    click("agent:loose");
    click("agent:kept");
    click("agent:t1");
    assert.deepEqual(mock.runCalls, [
      ["terminal.peek", { terminal: "loose" }],
      ["agent.focus", { terminal: "kept" }],
      ["agent.focus", { terminal: "t1" }],
    ], `${px} px`);
  }
});

test("a helper's label, wide-row tooltip and rail tooltip name its parent", async () => {
  helped();
  const { render } = await mount(SIDE);
  const tip = joinFields("REVIEWER", "WORKING", "HELPER OF FIX LOGIN", "FORGE", "TAB 1", "S1-TAB");
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    render();
    assert.equal(mock.labels["agent:h"], "reviewer, working, helper of fix login, tab 1", `${px} px`);
    assert.equal(mock.labels["agent:t1"], "fix login, standby, tab 1", `${px} px`);
    assert.equal(mock.tooltips["agent:h"], tip, `${px} px`);
  }
  assert.equal(mock.tooltips["agent:t1"], joinFields("FIX LOGIN", "STANDBY", "FORGE", "TAB 1", "S1-TAB"));
  mock.layout = sidebarLayout(240);
  render();
  assert.equal(mock.tooltips["agent:t1"], undefined, "a main wide row gained a tooltip");
});

test("a parent's name cannot break out of its isolate in a helper's tooltip", async () => {
  helped({ parent: { title: "boss \u2069 · ORDERS \u202e" } });
  const { render } = await mount(SIDE);
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    render();
    const tip = mock.tooltips["agent:h"];
    assert.equal(tip.split("\u2069").length, 7, "extra isolate terminator from the parent's name");
    assert.ok(!tip.includes("\u202e"), "a direction override survived");
    assert.ok(tip.includes(` · ${isolate("WORKING")} · \u2068HELPER OF BOSS`), tip);
  }
});

test("a blocked helper is amber and is listed in the alert box and the footer", async () => {
  helped({ helpers: [term("h", "t1", { name: "reviewer", status: "blocked" })] });
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(markers()[1], ["marker1-outline.svg", 22, THEME.blocked]);
  assert.ok(mock.labels.alert.includes("REVIEWER · FORGE"), mock.labels.alert);
  assert.ok(mock.texts.includes("1 ORDERS"));
  mock.layout = sidebarLayout(44);
  render();
  assert.deepEqual(markers()[1], ["marker1-outline.svg", 22, THEME.blocked]);
});

test("a space's count includes its helpers", async () => {
  helped({ helpers: [term("h", "t1"), term("g", "h")] });
  const { render } = await mount(SIDE);
  render();
  assert.equal(mock.labels["space:s1"], "forge, 3 agents");
  assert.ok(mock.texts.includes("03"));
});

test("setAgentOrder gets no pane-less helper", async () => {
  helped();
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(mock.orderCalls.at(-1), ["t1"]);
});

test("a helper's row and rail cell disappear when its terminal finishes", async () => {
  const { render } = await mount(SIDE);
  for (const px of [240, 44]) {
    mock.layout = sidebarLayout(px);
    helped();
    render();
    assert.ok(mock.labels["agent:h"], `${px} px: no helper`);
    helped({ helpers: [term("h", "t1", { state: "exited" })] });
    render();
    assert.equal(mock.labels["agent:h"], undefined, `${px} px`);
    assert.ok(!glyphs().some((g) => g.endsWith("-outline.svg")), `${px} px`);
  }
});

const tree = (mains, helpers) =>
  load({
    spaces: [space("s1", "forge", { tabs: [tabAt("s1-tab", 1)] })],
    agents: mains.map((id) => agent(id, "s1")),
    terminals: helpers.map(([id, parent, extra]) => term(id, parent, extra)),
  });
const rowKids = (address) => byId(`agent:${address}`).kids;
const vLines = (address) => rowKids(address).filter((k) => k.w === 1 && k.calls.absolute).map((k) => [k.calls.left[0], k.h]);
const elbows = (address) => rowKids(address).filter((k) => k.w === 8 && k.h === 1).map((k) => [k.calls.left[0], k.calls.top[0]]);

test("a helper row is indented 24 px per level, up to two levels", async () => {
  tree(["t1"], [["h", "t1"], ["g", "h"], ["f", "g"]]);
  const { render } = await mount(SIDE);
  render();
  const geometry = (id) => [byId(`agent:${id}`).calls.pl[0], byId(`agent:${id}`).h, elbows(id)];
  assert.deepEqual(geometry("t1"), [34, 30, [[21, 15]]]);
  assert.deepEqual(geometry("h"), [58, 30, [[45, 15]]]);
  assert.deepEqual(geometry("g"), [82, 30, [[69, 15]]]);
  assert.deepEqual(geometry("f"), [82, 30, [[69, 15]]]);
});

test("a parent's tree line passes its helpers when another agent follows and stops when none does", async () => {
  tree(["t1", "t2"], [["h", "t1"], ["g", "h"]]);
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(vLines("t1"), [[21, 30]]);
  assert.deepEqual(vLines("h"), [[21, 30], [45, 15]]);
  assert.deepEqual(vLines("g"), [[21, 30], [69, 15]]);
  assert.deepEqual(vLines("t2"), [[21, 15]]);

  tree(["t1"], [["h", "t1"], ["g", "h"]]);
  render();
  assert.deepEqual(vLines("t1"), [[21, 15]]);
  assert.deepEqual(vLines("h"), [[45, 15]]);
  assert.deepEqual(vLines("g"), [[69, 15]]);
});

test("the last helper's own line stops at mid-row", async () => {
  tree(["t1"], [["h", "t1"], ["g", "h"], ["j", "t1"]]);
  const { render } = await mount(SIDE);
  render();
  assert.deepEqual(vLines("h"), [[45, 30]]);
  assert.deepEqual(vLines("g"), [[45, 30], [69, 15]]);
  assert.deepEqual(vLines("j"), [[45, 15]]);
});

test("helper rows show the status word from 240 px and main rows from 200 px", async () => {
  tree(["t1"], [["h", "t1", { status: "blocked" }]]);
  const { render, cx } = await mount(SIDE);
  const shown = (id, word) => [rowKids(id).some((k) => k.calls.border_dashed), rowKids(id).some((k) => k.calls.child?.[0] === word)];
  const check = (label, main, helper) => {
    render();
    assert.deepEqual(shown("t1", "SBY"), [main, main], `main at ${label}`);
    assert.deepEqual(shown("h", "BLK"), [helper, helper], `helper at ${label}`);
    assert.ok(mock.svgs.some((p) => p.endsWith("status-idle.svg")) && mock.svgs.some((p) => p.endsWith("status-orders.svg")), `mark lost at ${label}`);
  };
  check("unknown width", true, true);
  for (const [width, main, helper] of [[240, true, true], [239, true, false], [200, true, false], [199, false, false]]) {
    mock.onSize({ width }, cx);
    check(`${width} px`, main, helper);
  }
});
