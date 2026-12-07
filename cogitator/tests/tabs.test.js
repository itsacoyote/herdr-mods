import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mount, mock, byId } from "./load.js";
import { tabView } from "../mods/cogitator-tabs/tabs.js";

const TABS = "mods/cogitator-tabs/main.js";
const THEME = {
  foreground: "#9fe8a0", chrome: "#0c150e", raised: "#142318", selected: "#1a2e1f", border: "#2a4730",
  accent: "#7ef07a", muted: "#7fbd83", dim: "#70a874", blocked: "#e8a93a",
};
const AMBER = THEME.blocked;

const tab = (id, index, extra = {}) => ({ id, index, name: String(index), named: false, active: false, status: null, ...extra });
const space = (tabs, extra = {}) => ({ id: "s1", name: "alpha", tabs, active: true, ...extra });

beforeEach(() => {
  mock.reset();
  mock.theme = THEME;
});

test("tabView caps the label and shows no glyph for a tab without an agent", () => {
  const view = tabView(tab("t1", 3, { name: "refactor  auth‮\n" + "x".repeat(60) }));
  assert.equal(view.glyph, null);
  assert.equal(view.label, "REFACTOR AUTH " + "X".repeat(26));
  assert.equal(Array.from(view.label).length, 40);
  assert.equal(tabView(tab("t2", 3, { name: " ​ " })).label, "3");
});

test("a tab named with only invisible marks shows its number", () => {
  for (const blank of ["\u034F", "\u2800", "\u{E0100}"]) assert.equal(tabView(tab("t2", 4, { name: blank })).label, "4");
});

test("a blocked tab is amber and its top line is amber when active", () => {
  const inactive = tabView(tab("t1", 1, { status: "blocked" }));
  assert.equal(inactive.textTone, "amber");
  assert.equal(inactive.fill, null);
  const active = tabView(tab("t1", 1, { status: "blocked", active: true }));
  assert.equal(active.lineTone, "amber");
  assert.equal(active.fill, "selected");
  assert.equal(tabView(tab("t2", 2, { active: true })).lineTone, "accent");
  assert.equal(tabView(tab("t2", 2)).textTone, "muted");

  mock.spaces = [space([tab("t1", 1, { status: "blocked" })])];
  return mount(TABS).then(({ render }) => {
    render();
    assert.equal(byId("tab:t1").calls.text_color[0], AMBER, "no amber label");
  });
});

const topLine = (id) => byId(id).kids.find((k) => k.calls.absolute && k.calls.h?.[0] === 2);

test("the active tab draws a 2 px top line in accent, amber when blocked; inactive tabs draw none", async () => {
  mock.spaces = [space([
    tab("cur", 1, { active: true }),
    tab("idle", 2),
    tab("amber", 3, { status: "blocked" }),
  ])];
  const { render } = await mount(TABS);
  render();
  assert.equal(topLine("tab:cur").calls.bg[0], THEME.accent);
  assert.equal(topLine("tab:idle"), undefined);
  assert.equal(topLine("tab:amber"), undefined);

  mock.spaces = [space([tab("cur", 1, { active: true, status: "blocked" }), tab("idle", 2)])];
  render();
  assert.equal(topLine("tab:cur").calls.bg[0], AMBER);
  assert.equal(topLine("tab:idle"), undefined);
});

test("a blocked tab's own text colour is amber, active or not", async () => {
  mock.spaces = [space([tab("a", 1, { status: "blocked" }), tab("b", 2, { status: "blocked", active: true }), tab("c", 3)])];
  const { render } = await mount(TABS);
  render();
  assert.equal(byId("tab:a").calls.text_color[0], AMBER);
  assert.equal(byId("tab:b").calls.text_color[0], AMBER);
  assert.notEqual(byId("tab:c").calls.text_color[0], AMBER);
});

test("clicking a tab runs tab.select with its id", async () => {
  mock.spaces = [space([tab("t1", 1, { active: true }), tab("t2", 2)])];
  const { render, click } = await mount(TABS);
  render();
  click("tab:t2");
  assert.deepEqual(mock.runCalls, [["tab.select", { id: "t2" }]]);
});

test("the + button runs tab.new", async () => {
  mock.spaces = [space([tab("t1", 1)])];
  const { render, click } = await mount(TABS);
  render();
  click("tabs:new");
  assert.deepEqual(mock.runCalls, [["tab.new", {}]]);
  assert.equal(mock.labels["tabs:new"], "New tab");
});

test("no active space renders only the + button", async () => {
  mock.spaces = [space([tab("t1", 1)], { active: false })];
  const { render } = await mount(TABS);
  render();
  assert.deepEqual(Object.keys(mock.clicks), ["tabs:new"]);
});

test("a tab label includes its status word and the space name is a separate element", async () => {
  mock.spaces = [space([tab("t1", 1, { name: "build", status: "working" })])];
  const { render } = await mount(TABS);
  render();
  assert.equal(mock.labels["tab:t1"], "BUILD, working");
  assert.ok(mock.texts.includes("BUILD"));
  assert.ok(mock.texts.includes("ALPHA"));
});

test("the space name on the right is cleaned like a tab name", async () => {
  mock.spaces = [space([tab("t1", 1)], { name: "ops\u202e\u0007  box" })];
  const { render } = await mount(TABS);
  render();
  assert.ok(mock.texts.includes("OPS BOX"));
});

test("a tab name and a space name keep their leading brackets", async () => {
  assert.equal(tabView(tab("t1", 1, { name: "[wip] api" })).label, "[WIP] API");
  assert.equal(tabView(tab("t2", 4, { name: "ㅤㅤ" })).label, "4");
  mock.spaces = [space([tab("t1", 1)], { name: "[wip] api" })];
  const { render } = await mount(TABS);
  render();
  assert.ok(mock.texts.includes("[WIP] API"));
});

test("only an inactive, unblocked tab turns its text to the foreground color on hover", async () => {
  mock.spaces = [space([
    tab("idle", 1),
    tab("amber", 2, { status: "blocked" }),
    tab("current", 3, { active: true }),
  ])];
  const { render } = await mount(TABS);
  render();
  assert.deepEqual(mock.hovers["tab:idle"], [["bg", THEME.raised], ["text_color", THEME.foreground]]);
  assert.deepEqual(mock.hovers["tab:amber"], [["bg", THEME.raised]]);
  assert.equal(mock.hovers["tab:current"], undefined);
});

test("a tab label stays within 40 characters after upper-casing", () => {
  assert.equal(Array.from(tabView(tab("t1", 1, { name: "ﬃ".repeat(40) })).label).length <= 40, true);
});

test("tabs are tab roles with a position and a selected state inside a tab list", async () => {
  mock.spaces = [space([tab("t1", 1, { active: true }), tab("t2", 2), tab("t3", 3)])];
  const { render } = await mount(TABS);
  render();
  assert.deepEqual(["t1", "t2", "t3"].map((id) => mock.roles[`tab:${id}`]), ["tab", "tab", "tab"]);
  assert.deepEqual(["t1", "t2", "t3"].map((id) => mock.selected[`tab:${id}`]), [true, false, false]);
  assert.deepEqual(["t1", "t2", "t3"].map((id) => mock.positions[`tab:${id}`]), [[1, 3], [2, 3], [3, 3]]);
  assert.equal(mock.roles["tab-scroll"], "tab_list");
  assert.equal(mock.labels["tab-scroll"], "Tabs");
  assert.equal(mock.roles["tabs:new"], "button");
});

test("a tab's status glyph is drawn at its own size", async () => {
  mock.spaces = [space([tab("t1", 1, { status: "done" }), tab("t2", 2, { status: "blocked" })])];
  const { render } = await mount(TABS);
  render();
  const box = (file) => mock.svgBoxes.find((b) => b.path.endsWith(file));
  assert.deepEqual([box("status-done.svg").w, box("status-done.svg").h], [10, 12]);
  assert.deepEqual([box("status-orders.svg").w, box("status-orders.svg").h], [8, 13]);
});

test("the tab chamfer is drawn in the bar's chrome color", async () => {
  mock.spaces = [space([tab("t1", 1, { active: true })])];
  const { render } = await mount(TABS);
  render();
  assert.equal(mock.svgBoxes.find((b) => b.path.endsWith("chamfer.svg")).calls.text_color[0], THEME.chrome);
});

test("the tab row scrolls sideways, tracks a scroll handle and caps each label at 170 px", async () => {
  mock.spaces = [space([tab("t1", 1), tab("t2", 2, { active: true })])];
  const { view, render } = await mount(TABS);
  render();
  assert.deepEqual(mock.scrollX, ["tab-scroll"]);
  assert.equal(mock.tracked["tab-scroll"], view.scroll);
  assert.deepEqual(mock.maxWidths, [170, 170]);
});

test("the active tab is scrolled into view when it changes, not on every render", async () => {
  mock.spaces = [space([tab("t1", 1), tab("t2", 2, { active: true }), tab("t3", 3)])];
  const { render } = await mount(TABS);
  render();
  render();
  assert.deepEqual(mock.scrollTo, [1]);
  mock.spaces = [space([tab("t1", 1), tab("t2", 2), tab("t3", 3, { active: true })])];
  render();
  assert.deepEqual(mock.scrollTo, [1, 2]);
});

test("a size change of the tab row scrolls the active tab into view again", async () => {
  mock.spaces = [space([tab("t1", 1), tab("t2", 2, { active: true })])];
  const { render, cx } = await mount(TABS);
  render();
  mock.onSize({ width: 100 }, cx);
  assert.deepEqual(mock.scrollTo, [1, 1]);
  assert.equal(cx.notified, 1);
});

test("a space with no active tab scrolls nothing", async () => {
  mock.spaces = [space([tab("t1", 1)])];
  const { render } = await mount(TABS);
  render();
  assert.deepEqual(mock.scrollTo, []);
});

test("an active blocked tab keeps amber text and an amber top line", () => {
  const view = tabView(tab("t1", 1, { status: "blocked", active: true }));
  assert.equal(view.textTone, "amber");
  assert.equal(view.lineTone, "amber");
  assert.equal(tabView(tab("t2", 2, { active: true })).textTone, "bright");
});

test("a tab puts 9 px between its name and glyph; the bar has a 1 px bottom border and 8 px left padding", async () => {
  mock.spaces = [space([tab("t1", 1, { status: "done" })])];
  const { render } = await mount(TABS);
  render();
  assert.equal(byId("tab:t1").calls.gap[0], 9);
  const bar = mock.els.find((e) => e.calls.border_b_1);
  assert.ok(bar, "no bottom border");
  assert.equal(bar.calls.border_color[0], THEME.border);
  assert.equal(bar.calls.pl[0], 8);
});

test("the + button has a tooltip and turns raised on hover", async () => {
  mock.spaces = [space([tab("t1", 1)])];
  const { render } = await mount(TABS);
  render();
  assert.equal(mock.tooltips["tabs:new"], "New tab");
  assert.deepEqual(mock.hovers["tabs:new"], [["bg", THEME.raised]]);
});
