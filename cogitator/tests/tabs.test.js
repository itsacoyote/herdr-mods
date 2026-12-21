import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mount, mock, byId } from "./load.js";
import { tabView, tabName } from "../mods/cogitator-tabs/tabs.js";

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

test("tabView draws no name and no glyph for a tab without an agent", () => {
  const view = tabView(tab("t1", 3));
  assert.equal(view.glyph, null);
  assert.equal(view.name, null);
  assert.equal(view.tooltip, null);
  assert.equal(view.ariaLabel, "3");
  assert.equal(tabView(tab("t2", 3, { name: " ​ " })).ariaLabel, "3");
});

test("a tab named with only invisible marks is labelled by its number and has no tooltip", () => {
  for (const blank of ["\u034F", "\u2800", "\u{E0100}"]) {
    const view = tabView(tab("t2", 4, { name: blank, named: true }));
    assert.equal(view.ariaLabel, "4");
    assert.equal(view.tooltip, null);
  }
});

test("a tab named with only invisible marks falls back to its agent's name", async () => {
  mock.spaces = [space([tab("t1", 1, { name: "\u2800", named: true })])];
  mock.agents = [{ tab: "t1", title: "fix login", program: { name: "Claude" } }];
  const { render } = await mount(TABS);
  render();
  assert.ok(mock.texts.includes("FIX LOGIN"));
});

test("a blocked tab is amber and its bottom line is amber when active", () => {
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
    assert.equal(byId("tab:t1").calls.text_color[0], AMBER, "no amber text");
  });
});

const lineOf = (id) => byId(id).kids.find((k) => k.calls.absolute && k.calls.h?.[0] === 2);
const markerBoxes = () => mock.svgBoxes.filter((b) => /\/glyph\/marker\d+\.svg$/.test(b.path));
const markerCell = (id) => byId(id).kids.find((k) => k.w === 16 && k.h === 16);
const tabsOf = (n) => Array.from({ length: n }, (_, i) => tab(`t${i + 1}`, i + 1, i === 0 ? { active: true } : {}));

test("the active tab draws a 2 px full-width line at its bottom in accent, amber when blocked; no tab draws a top line", async () => {
  mock.spaces = [space([
    tab("cur", 1, { active: true }),
    tab("idle", 2),
    tab("amber", 3, { status: "blocked" }),
  ])];
  const { render } = await mount(TABS);
  render();
  const line = lineOf("tab:cur");
  assert.deepEqual([line.calls.bottom[0], line.calls.left[0], line.calls.right[0]], [0, 0, 0]);
  assert.equal(line.calls.top, undefined);
  assert.equal(line.calls.bg[0], THEME.accent);
  assert.equal(lineOf("tab:idle"), undefined);
  assert.equal(lineOf("tab:amber"), undefined);

  mock.spaces = [space([tab("cur", 1, { active: true, status: "blocked" }), tab("idle", 2)])];
  render();
  assert.equal(lineOf("tab:cur").calls.bg[0], AMBER);
  assert.equal(lineOf("tab:idle"), undefined);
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

test("a tab's accessible label is its position, its uncut name and its status word", async () => {
  mock.spaces = [space([tab("t1", 1, { name: "build", named: true, status: "working" }), tab("t2", 2)])];
  const { render } = await mount(TABS);
  render();
  assert.equal(mock.labels["tab:t1"], "1, build, working");
  assert.equal(mock.labels["tab:t2"], "2");
  assert.equal(tabView(tab("t3", 3, { status: "working" })).ariaLabel, "3, working");
  assert.equal(tabView(tab("t4", 4, { status: "working" }), "Build").ariaLabel, "4, Build, working");
  assert.equal(tabView(tab("t5", 0), "Build").ariaLabel, "Build");
  assert.equal(tabView(tab("t6", 17), "Build").ariaLabel, "17, Build");
  assert.ok(mock.texts.includes("ALPHA"));
});

test("a named tab draws its name in capitals between its Marker and its glyph", async () => {
  mock.spaces = [space([tab("t1", 1, { name: "build", named: true, status: "done" }), tab("t2", 2)])];
  const { render } = await mount(TABS);
  render();
  const kids = byId("tab:t1").kids;
  const nameEl = kids.find((k) => k.calls.child?.[0] === "BUILD");
  assert.ok(nameEl, "no name drawn");
  assert.equal(nameEl.calls.text_size[0], 11);
  assert.equal(nameEl.calls.text_color, undefined);
  const glyphIdx = kids.findIndex((k) => k.kids.some((c) => /status-done/.test(c.path ?? "")));
  assert.equal(kids.indexOf(markerCell("tab:t1")) < kids.indexOf(nameEl), true);
  assert.equal(kids.indexOf(nameEl) < glyphIdx, true);
  assert.equal("tab:t1" in mock.tooltips, false);
  assert.deepEqual(mock.maxWidths, []);
});

test("each tab draws the Marker of its position and no number text", async () => {
  mock.spaces = [space([tab("t1", 1, { name: "build", named: true }), tab("t2", 2), tab("t3", 3)])];
  const { render } = await mount(TABS);
  render();
  assert.deepEqual(markerBoxes().map((b) => b.path), [1, 2, 3].map((n) => `mods/cogitator-tabs/icons/glyph/marker${n}.svg`));
  assert.equal(mock.texts.includes("2"), false);
});

test("a tab with an agent draws its Marker then its status glyph; a tab with no agent and no terminal pane draws only the Marker", async () => {
  mock.spaces = [space([tab("t1", 1, { status: "done" }), tab("t2", 2)])];
  const { render } = await mount(TABS);
  render();
  const paths = (id) => {
    const walk = (m) => [m.path, ...m.kids.flatMap(walk)].filter(Boolean);
    return walk(byId(id));
  };
  const withAgent = paths("tab:t1").filter((p) => /marker|status-/.test(p));
  assert.deepEqual(withAgent, ["mods/cogitator-tabs/icons/glyph/marker1.svg", "mods/cogitator-tabs/icons/ui/status-done.svg"]);
  assert.deepEqual(paths("tab:t2").filter((p) => /marker|status-/.test(p)), ["mods/cogitator-tabs/icons/glyph/marker2.svg"]);
});

test("a 17th tab shows 17 as text in the Marker cell", async () => {
  mock.spaces = [space(tabsOf(17))];
  const { render } = await mount(TABS);
  render();
  assert.equal(markerBoxes().length, 16);
  const cell = markerCell("tab:t17");
  assert.ok(cell, "no 16 px Marker cell");
  assert.equal(cell.kids.some((k) => k.path), false);
  assert.ok(mock.texts.includes("17"));
  assert.equal(cell.kids.find((k) => k.calls.text_size).calls.text_size[0], 11);
});

test("a 3-digit text numeral is clipped to its Marker cell", async () => {
  mock.spaces = [space(tabsOf(100))];
  const { render } = await mount(TABS);
  render();
  assert.ok(markerCell("tab:t100").calls.overflow_hidden, "marker cell does not clip");
});

test("a tab with no valid position draws an empty Marker cell", async () => {
  mock.spaces = [space([tab("t1", 0), tab("t2", undefined)])];
  const { render } = await mount(TABS);
  render();
  for (const id of ["tab:t1", "tab:t2"]) {
    const cell = markerCell(id);
    assert.ok(cell, "no 16 px Marker cell");
    assert.deepEqual(cell.kids, []);
  }
  assert.equal(markerBoxes().length, 0);
});

test("a tab's Marker sets no colour of its own and inherits the tab's text tone", async () => {
  mock.spaces = [space([tab("t1", 1, { active: true }), tab("t2", 2), tab("t17", 17)])];
  const { render } = await mount(TABS);
  render();
  for (const box of markerBoxes()) assert.equal(box.calls.text_color, undefined);
  const textCell = markerCell("tab:t17");
  assert.equal(textCell.kids.every((k) => k.calls.text_color === undefined), true);
  assert.equal(byId("tab:t1").calls.text_color[0], "#c8f7c4");
  assert.equal(byId("tab:t2").calls.text_color[0], THEME.muted);
});

test("the space name on the right is cleaned like a tab name", async () => {
  mock.spaces = [space([tab("t1", 1)], { name: "ops\u202e\u0007  box" })];
  const { render } = await mount(TABS);
  render();
  assert.ok(mock.texts.includes("OPS BOX"));
});

test("a tab name and a space name keep their leading brackets", async () => {
  const named = tabView(tab("t1", 1, { name: "[wip] api", named: true }), "[wip] api");
  assert.equal(named.name, "[WIP] API");
  assert.equal(named.tooltip, null);
  assert.equal(tabView(tab("t2", 4, { name: "ㅤㅤ" })).ariaLabel, "4");
  mock.spaces = [space([tab("t1", 1, { name: "[wip] api", named: true })], { name: "[wip] api" })];
  const { render } = await mount(TABS);
  render();
  assert.equal(mock.texts.filter((t) => t === "[WIP] API").length, 2);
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

test("a tab name stays within 40 characters after upper-casing", () => {
  const name = tabName(tab("t1", 1, { name: "ﬃ".repeat(40), named: true }), [], []);
  assert.equal(Array.from(tabView(tab("t1", 1), name).tooltip).length <= 40, true);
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

test("the tab row scrolls sideways and tracks a scroll handle; no tab caps a name width", async () => {
  mock.spaces = [space([tab("t1", 1), tab("t2", 2, { active: true })])];
  const { view, render } = await mount(TABS);
  render();
  assert.deepEqual(mock.scrollX, ["tab-scroll"]);
  assert.equal(mock.tracked["tab-scroll"], view.scroll);
  assert.deepEqual(mock.maxWidths, []);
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

test("an active blocked tab keeps amber text and an amber line", () => {
  const view = tabView(tab("t1", 1, { status: "blocked", active: true }));
  assert.equal(view.textTone, "amber");
  assert.equal(view.lineTone, "amber");
  assert.equal(tabView(tab("t2", 2, { active: true })).textTone, "bright");
});

test("a tab puts 9 px between its Marker and glyph; the bar has a 1 px bottom border and 8 px left padding", async () => {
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

const agent = (id, extra = {}) => ({ tab: id, title: "fix login", program: { name: "Claude", key: "claude" }, ...extra });
const nameOn = async (tabs, { agents = [], panes = [] } = {}) => {
  mock.spaces = [space(tabs)];
  mock.agents = agents;
  mock.panes = panes;
  const { render } = await mount(TABS);
  render();
};

test("an unnamed tab with an agent draws that agent's sidebar name", async () => {
  await nameOn([tab("t1", 1)], { agents: [agent("t1", { title: "\u280B refactor auth" })] });
  assert.ok(mock.texts.includes("REFACTOR AUTH"));
  assert.equal(mock.labels["tab:t1"], "1, refactor auth");
});

test("a tab with two agents draws the first agent's name even when the second is focused", async () => {
  await nameOn([tab("t1", 1)], { agents: [agent("t1", { title: "first" }), agent("t1", { title: "second", focused: true })] });
  assert.ok(mock.texts.includes("FIRST"));
  assert.equal(mock.texts.includes("SECOND"), false);
});

test("a tab with no agent draws its first terminal pane's title and skips mod panes", async () => {
  await nameOn([tab("t1", 1)], {
    panes: [
      { tab: "t1", terminal: null, title: "sidebar mod" },
      { tab: "t2", terminal: "x", title: "elsewhere" },
      { tab: "t1", terminal: "p1", title: "vim notes" },
      { tab: "t1", terminal: "p2", title: "later" },
    ],
  });
  assert.ok(mock.texts.includes("VIM NOTES"));
  assert.equal(mock.texts.includes("SIDEBAR MOD"), false);
  assert.equal(mock.texts.includes("LATER"), false);
  assert.equal(mock.labels["tab:t1"], "1, vim notes");
});

test("a named tab with an agent draws its own name, not the agent's", async () => {
  await nameOn([tab("t1", 1, { name: "build", named: true })], { agents: [{ tab: "t1", title: "fix login", program: { name: "Claude" } }] });
  assert.ok(mock.texts.includes("BUILD"));
  assert.equal(mock.texts.includes("FIX LOGIN"), false);
});

test("a named tab's control and bidi marks are cleaned and its name is capped at 40 in the label and tooltip", () => {
  const t = tab("t1", 3, { name: "refactor  auth\u202e\n" + "x".repeat(60), named: true });
  const view = tabView(t, tabName(t, [], []));
  assert.equal(view.ariaLabel, "3, refactor auth " + "x".repeat(26));
  assert.equal(view.tooltip, "REFACTOR AUTH " + "X".repeat(26));
  assert.equal(view.name, "REFACTOR AUTH XXXXX\u2026");
});

test("a pane title's control and bidi marks never reach the drawn name, label or tooltip", async () => {
  await nameOn([tab("t1", 1)], { panes: [{ tab: "t1", terminal: "p1", title: "a\u0007b\u202Ec\nd" + "e".repeat(30) }] });
  const drawn = [...mock.texts, mock.labels["tab:t1"], mock.tooltips["tab:t1"]].filter(Boolean).join("");
  assert.equal(/[\u0000-\u001f\u202a-\u202e]/.test(drawn), false);
  assert.ok(mock.labels["tab:t1"].startsWith("1, abc d"));
});

test("a shell pane whose title is a path draws its program name", async () => {
  await nameOn([tab("t1", 1)], { panes: [{ tab: "t1", terminal: "p1", title: "~/work/app", program: { name: "zsh", key: "zsh" } }] });
  assert.ok(mock.texts.includes("ZSH"));
});

test("a pane with no usable title or program draws no name, never AGENT", async () => {
  await nameOn([tab("t1", 1)], { panes: [{ tab: "t1", terminal: "p1", title: "\u2800", program: null }] });
  assert.equal(mock.texts.includes("AGENT"), false);
  assert.equal(byId("tab:t1").kids.some((k) => k.calls.text_size), false);
  assert.equal(mock.labels["tab:t1"], "1");
});

test("a tab with no usable name draws only its Marker and glyph", async () => {
  await nameOn([tab("t1", 1, { status: "done" })]);
  const kids = byId("tab:t1").kids;
  assert.equal(kids.some((k) => k.calls.text_size), false);
  assert.equal(kids.some((k) => k.kids.some((c) => /status-done/.test(c.path ?? ""))), true);
  assert.equal(mock.labels["tab:t1"], "1, done");
});

test("a name of 20 characters is drawn whole with no tooltip", async () => {
  const name = "a".repeat(20);
  await nameOn([tab("t1", 1, { name, named: true })]);
  assert.ok(mock.texts.includes(name.toUpperCase()));
  assert.equal("tab:t1" in mock.tooltips, false);
});

test("a name of 21 characters is cut to 19 and an ellipsis and its tooltip is the full name", async () => {
  const name = "b".repeat(21);
  await nameOn([tab("t1", 1, { name, named: true })]);
  assert.ok(mock.texts.includes("B".repeat(19) + "\u2026"));
  assert.equal(mock.tooltips["tab:t1"], "B".repeat(21));
  assert.equal(mock.labels["tab:t1"], `1, ${name}`);
});

test("the cut counts code points after upper-casing", () => {
  const fi = tabView(tab("t1", 1), "\uFB03".repeat(8));
  assert.equal(fi.name, "FFI".repeat(6) + "F" + "\u2026");
  assert.equal(fi.tooltip, "FFI".repeat(8));
  const emoji = tabView(tab("t2", 1), "\u{1F600}".repeat(21));
  assert.equal(emoji.name, "\u{1F600}".repeat(19) + "\u2026");
  assert.equal(tabView(tab("t3", 1), "\u{1F600}".repeat(20)).tooltip, null);
});

test("a remote tab matches agents and panes by its prefixed id", async () => {
  await nameOn([tab("m1:t1", 1), tab("m1:t2", 2), tab("t1", 3)], {
    agents: [agent("m1:t1", { title: "remote agent" })],
    panes: [{ tab: "m1:t2", terminal: "p", title: "remote shell" }, { tab: "t1", terminal: "q", title: "local" }],
  });
  assert.deepEqual(mock.texts.filter((t) => /REMOTE|LOCAL/.test(t)), ["REMOTE AGENT", "REMOTE SHELL", "LOCAL"]);
});
