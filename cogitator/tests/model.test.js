import { test } from "node:test";
import assert from "node:assert/strict";
import { STATUS, TONES, BLINK_RAIL, amber, blink, statusOf, tone } from "../mods/cogitator-side/status.js";
import { cleanName, shout } from "../mods/cogitator-side/text.js";
import { agentName, cleanTitle } from "../mods/cogitator-side/name.js";
import { agentOrder, alerts, counts, homeIcon, isNarrow, pad2, sidebarTree, tabRef, treeStems } from "../mods/cogitator-side/model.js";

const theme = { foreground: "#9fe8a0", accent: "#7ef07a", muted: "#7fbd83", dim: "#70a874", blocked: "#e8a93a" };

const tab = (over = {}) => ({ id: "t1", name: "2", named: false, ...over });
const agent = (over = {}) => ({
  address: "a1", space: "s1", tab: "t1", tab_name: "2", status: "idle", focused: false,
  title: "", program: { key: "claude", name: "Claude Code" }, ...over,
});
const space = (over = {}) => ({ id: "s1", name: "alpha", machine: null, active: false, status: null, tabs: [tab()], ...over });

test("statusOf maps the four herdr states and treats anything else as idle", () => {
  for (const s of ["working", "blocked", "done", "idle"]) assert.equal(statusOf(s), s);
  for (const s of ["bogus", null, undefined, 3, "constructor", "__proto__"]) assert.equal(statusOf(s), "idle");
  assert.equal(amber(theme), "#e8a93a");
  assert.equal(TONES.bright, "#c8f7c4");
  assert.equal(TONES.leader, "#3f6d46");
  assert.equal(tone("bright", theme), "#c8f7c4");
  assert.equal(tone("text", theme), "#9fe8a0");
  assert.equal(tone("amber", theme), "#e8a93a");
  assert.equal(STATUS.blocked.word, "ORDERS");
  assert.equal(STATUS.idle.word, "STANDBY");
});

test("each status has a three-letter short word for the wide rows", () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(STATUS).map(([name, entry]) => [name, entry.short])),
    { working: "WKG", blocked: "BLK", done: "DNE", idle: "SBY" },
  );
});

test("STATUS icons are bare file names", () => {
  for (const [name, entry] of Object.entries(STATUS)) {
    assert.match(entry.icon, /^[\w-]+\.svg$/, name);
    assert.doesNotMatch(entry.icon, /\//);
  }
});

test("a named tab gives the agent its tab name", () => {
  assert.equal(agentName(agent({ title: "something" }), tab({ name: "build", named: true })), "build");
});

test("an unnamed tab falls back to the cleaned terminal title", () => {
  assert.equal(agentName(agent({ title: "Fix the login bug" }), tab()), "Fix the login bug");
  assert.equal(agentName(agent({ title: "Fix it" }), undefined), "Fix it");
});

test("spinner frames and status glyphs do not change the cleaned name", () => {
  const names = ["⠋ Fix bug", "⠙ Fix bug", "✳ Fix bug", "[ ! ] Fix bug", "Fix bug ⠹", "Fix bug"];
  for (const title of names) assert.equal(agentName(agent({ title }), tab()), "Fix bug", title);
});

test("control, format, bidi and private-use characters are removed and long titles clip by code point", () => {
  assert.equal(cleanTitle("a\u0007b‮c​de", 20), "abcde");
  assert.equal(cleanTitle("one \n\t two   three", 20), "one two three");
  assert.equal(cleanTitle("ab😀😀😀", 3), "ab😀");
  assert.equal(cleanTitle("\u0007‮", 5), null);
  assert.equal(cleanTitle(42, 5), null);
});

test("a title equal to the program name, a path or user@host falls back to the program name", () => {
  for (const title of ["claude code", "Claude Code", "~/code/herdr-mods", "/usr/local/bin", "me@laptop", "me@laptop: ~/code", "~"]) {
    assert.equal(agentName(agent({ title }), tab()), "Claude Code", title);
  }
  assert.equal(agentName(agent({ title: "", program: { key: "x", name: "" } }), tab()), "agent");
});

test("sidebarTree keeps spaces() order and puts each agent under its space with name, status and tab name", () => {
  const spaces = [
    space({ id: "s2", name: "beta", active: true, status: "working", tabs: [tab({ id: "t9", name: "deploy", named: true })] }),
    space({ id: "s1", name: "alpha" }),
  ];
  const agents = [
    agent({ address: "a1", space: "s1", status: "idle", title: "⠋ one" }),
    agent({ address: "a2", space: "s2", tab: "t9", status: "working", focused: true, title: "two" }),
    agent({ address: "a3", space: "s2", tab: "t9", status: "weird", title: "three" }),
    agent({ address: "a4", space: "gone", title: "lost" }),
  ];
  const tree = sidebarTree(spaces, agents);
  assert.deepEqual(tree, [
    {
      space: { id: "s2", name: "beta", machine: null, active: true, status: "working" },
      agents: [
        { address: "a2", name: "deploy", status: "working", focused: true, tab: "t9", tabName: "deploy", tabNamed: true, numeral: null, position: null, helper: null, listed: true },
        { address: "a3", name: "deploy", status: "idle", focused: false, tab: "t9", tabName: "deploy", tabNamed: true, numeral: null, position: null, helper: null, listed: true },
      ],
    },
    {
      space: { id: "s1", name: "alpha", machine: null, active: false, status: "idle" },
      agents: [{ address: "a1", name: "one", status: "idle", focused: false, tab: "t1", tabName: "2", tabNamed: false, numeral: null, position: null, helper: null, listed: true }],
    },
  ]);
  assert.deepEqual(sidebarTree([], agents), []);
});

test("sidebarTree carries the machine name of a remote space", () => {
  const tree = sidebarTree([space({ machine: "box" }), space({ id: "s2" })], []);
  assert.equal(tree[0].space.machine, "box");
  assert.equal(tree[1].space.machine, null);
  assert.deepEqual(tree[0].agents, []);
});

test("agentOrder lists every agent in sidebar order", () => {
  const tree = sidebarTree(
    [space({ id: "s2" }), space({ id: "s1" })],
    [agent({ address: "x", space: "s1" }), agent({ address: "y", space: "s2" }), agent({ address: "z", space: "s1" })],
  );
  assert.deepEqual(agentOrder(tree), ["y", "x", "z"]);
});

test("an agent's numeral follows its tab's index over the agent's own tab_index", () => {
  const [node] = sidebarTree([space({ tabs: [tab({ id: "t1", index: 2 })] })], [agent({ tab: "t1", tab_index: 1 })]);
  assert.deepEqual(node.agents[0].numeral, { file: "marker2" });
  assert.equal(node.agents[0].position, 2);
});

test("counts and alerts report working and blocked agents with their space and tab", () => {
  const tree = sidebarTree(
    [space({ tabs: [tab({ id: "t1", name: "main-tab", named: true }), tab({ id: "t2", name: "2" })] })],
    [
      agent({ address: "a", status: "working", title: "w" }),
      agent({ address: "b", status: "blocked", tab: "t2", title: "needs you" }),
      agent({ address: "c", status: "blocked", title: "also" }),
      agent({ address: "d", status: "done", title: "d" }),
    ],
  );
  assert.deepEqual(counts(tree), { working: 1, orders: 2 });
  assert.deepEqual(alerts(tree), [
    { name: "needs you", space: "alpha", tab: "2", named: false, position: null },
    { name: "main-tab", space: "alpha", tab: "main-tab", named: true, position: null },
  ]);
  assert.deepEqual(counts([]), { working: 0, orders: 0 });
  assert.deepEqual(alerts([]), []);
});

test("isNarrow is true below 160 px and false at 160", () => {
  assert.equal(isNarrow(159), true);
  assert.equal(isNarrow(160), false);
  assert.equal(isNarrow(44), true);
  assert.equal(pad2(3), "03");
  assert.equal(pad2(12), "12");
});

test("blank filler letters and variation selectors do not count as a name", () => {
  assert.equal(cleanTitle("ㅤㅤﾠᅟᅠ", 40), null);
  assert.equal(agentName(agent({ title: "ㅤㅤㅤ" }), tab()), "Claude Code");
  assert.equal(cleanTitle("ok️", 40), "ok");
});

test("stacked combining marks are capped at two per letter", () => {
  assert.equal(cleanTitle("a" + "́".repeat(200), 40), "á́");
});

test("a very long title is cut before cleaning and still clips to the name length", () => {
  const name = cleanTitle("x".repeat(5_000_000), 40);
  assert.equal(name, "x".repeat(40));
});

test("a space without a tab list does not crash the tree", () => {
  const tree = sidebarTree([{ id: "s1", name: "web", active: true, status: null }], [agent()]);
  assert.equal(tree[0].agents.length, 1);
});

test("user-chosen names keep their leading brackets and symbols", () => {
  assert.equal(cleanName("[wip] api", 40), "[wip] api");
  assert.equal(cleanName("⠋ spin", 40), "⠋ spin");
  assert.equal(cleanName("ㅤㅤ", 40), null);
  assert.equal(cleanName(42, 40), null);
  assert.equal(cleanName("x".repeat(5_000_000), 40), "x".repeat(40));
  const tree = sidebarTree([space({ name: "[wip] api", tabs: [tab({ name: "[wip] api", named: true })] })], [agent({ title: "something" })]);
  assert.equal(tree[0].space.name, "[wip] api");
  assert.equal(tree[0].agents[0].name, "[wip] api");
  assert.equal(tree[0].agents[0].tabName, "[wip] api");
});

test("STATUS entries carry no railText; the rail blinks for the working status itself", () => {
  for (const entry of Object.values(STATUS)) assert.equal("railText" in entry, false);
});

test("names that draw nothing are treated as no name", () => {
  for (const blank of ["͏", "́", "⠀", "\u{E0100}", "᠋", "឴", " ͏ ́ "]) {
    assert.equal(cleanName(blank, 40), null, JSON.stringify(blank));
  }
  assert.equal(cleanName("⠀a", 40), "a");
  const tree = sidebarTree([space({ name: "͏", tabs: [tab({ name: "⠀", named: true })] })], [agent({ title: "something" })]);
  assert.equal(tree[0].space.name, "");
  assert.equal(tree[0].agents[0].tabName, "");
});

test("shout upper-cases without growing past the length or mark limits", () => {
  assert.equal(shout("ab", 40), "AB");
  assert.equal(shout(null, 40), "");
  assert.equal(Array.from(shout("\uFB03".repeat(40), 40)).length <= 40, true);
  const marks = Array.from(shout("\u0390\u0301\u0301", 40)).filter((ch) => /\p{M}/u.test(ch));
  assert.equal(marks.length <= 2, true);
});

test("a machine name is cleaned and capped like other names", () => {
  const [node] = sidebarTree([space({ machine: "‮box" + "m".repeat(100) })], []);
  assert.equal(node.space.machine, "box" + "m".repeat(37));
  assert.equal(sidebarTree([space({})], [])[0].space.machine, null);
});

test("blink pins a 6x12 box by default and takes a size for the rail's 3x7 mark", () => {
  const calls = [];
  const el = () => new Proxy({}, { get: (_t, key) => (...args) => { calls.push([key, ...args]); return el(); } });
  blink(el(), el());
  assert.deepEqual(calls.filter(([k]) => k === "w" || k === "h"), [["w", 6], ["h", 12]]);
  calls.length = 0;
  blink(el(), el(), BLINK_RAIL);
  assert.deepEqual(calls.filter(([k]) => k === "w" || k === "h"), [["w", 3], ["h", 7]]);
  assert.deepEqual(BLINK_RAIL, [3, 7]);
});

test("blink swaps ▌ and a space every 530 ms in JetBrains Mono", () => {
  const recorder = () => {
    const calls = {};
    const proxy = new Proxy({}, { get: (_t, key) => (...args) => { calls[key] = args; return proxy; } });
    return { proxy, calls };
  };
  const box = recorder();
  const cursor = recorder();
  blink(box.proxy, cursor.proxy);
  assert.equal(box.calls.font_family[0], "JetBrains Mono");
  assert.deepEqual(cursor.calls.frames, [["▌", " "], 530]);
});

const pane = (over = {}) => ({ pane: "p1", terminal: "term1", tab: "t1", cwd: "/Users/me", ...over });
const HOME = "/Users/me";

test("a local space whose first terminal is at home shows Holy Terra", () => {
  assert.equal(homeIcon(space(), [pane()], HOME), "holyterra");
  assert.equal(homeIcon(space(), [pane({ cwd: "/Users/me/" })], HOME), "holyterra");
  assert.equal(homeIcon(space(), [pane({ cwd: "/" })], "/"), "holyterra");
});

test("a local space whose first terminal is at home/github shows Sacred Mars, with or without a trailing slash", () => {
  assert.equal(homeIcon(space(), [pane({ cwd: "/Users/me/github" })], HOME), "sacredmars");
  assert.equal(homeIcon(space(), [pane({ cwd: "/Users/me/github/" })], HOME), "sacredmars");
  assert.equal(homeIcon(space(), [pane({ cwd: "/Users/me/github" })], "/Users/me/"), "sacredmars");
  assert.equal(homeIcon(space(), [pane({ cwd: "/github" })], "/"), "sacredmars");
  assert.equal(homeIcon(space(), [pane({ cwd: "//github" })], "/"), null);
});

test("a subfolder of home/github, a remote space, a null cwd and a mod pane show no home icon", () => {
  assert.equal(homeIcon(space(), [pane({ cwd: "/Users/me/github/foo" })], HOME), null);
  assert.equal(homeIcon(space(), [pane({ cwd: "/Users/me/githubx" })], HOME), null);
  assert.equal(homeIcon(space(), [pane({ cwd: "/Users/me/other" })], HOME), null);
  assert.equal(homeIcon(space({ machine: "box" }), [pane()], HOME), null);
  assert.equal(homeIcon(space(), [pane({ cwd: null })], HOME), null);
  assert.equal(homeIcon(space(), [pane({ cwd: "" })], HOME), null);
  assert.equal(homeIcon(space(), [pane({ terminal: null, mod: "pane" })], HOME), null);
  assert.equal(homeIcon(space(), [], HOME), null);
  assert.equal(homeIcon(space(), [pane()], ""), null);
  assert.equal(homeIcon(space(), [pane()], null), null);
});

test("the live folder comes from the lowest-index tab's first terminal pane", () => {
  const s = space({ tabs: [tab({ id: "t2", index: 2 }), tab({ id: "t1", index: 1 })] });
  const panes = [
    pane({ pane: "p3", tab: "t2", cwd: "/Users/me" }),
    pane({ pane: "p1", tab: "t1", terminal: null, mod: "pane", cwd: null }),
    pane({ pane: "p2", tab: "t1", cwd: "/Users/me/github" }),
    pane({ pane: "p4", tab: "t1", cwd: "/Users/me" }),
    pane({ pane: "p5", tab: "other", cwd: "/Users/me" }),
  ];
  assert.equal(homeIcon(s, panes, HOME), "sacredmars");
  assert.equal(homeIcon(s, panes.filter((p) => p.tab !== "t1"), HOME), null);
});

test("an agent's numeral follows its tab's index and changes when the tab moves", () => {
  const agents = [agent({ tab: "t2" })];
  const before = sidebarTree([space({ tabs: [tab({ id: "t1", index: 1 }), tab({ id: "t2", index: 2 })] })], agents);
  assert.deepEqual(before[0].agents[0].numeral, { file: "marker2" });
  const after = sidebarTree([space({ tabs: [tab({ id: "t2", index: 1 }), tab({ id: "t1", index: 2 })] })], agents);
  assert.deepEqual(after[0].agents[0].numeral, { file: "marker1" });
  const far = sidebarTree([space({ tabs: [tab({ id: "t2", index: 20 })] })], agents);
  assert.deepEqual(far[0].agents[0].numeral, { text: "20" });
});

test("an agent's position is its tab index, or null when unknown", () => {
  const pos = (spaces, over) => sidebarTree(spaces, [agent({ tab: "t1", ...over })])[0].agents[0].position;
  assert.equal(pos([space({ tabs: [tab({ id: "t1", index: 17 })] })], {}), 17);
  assert.equal(pos([space({ tabs: [] })], { tab_index: 4 }), 4);
  assert.equal(pos([space({ tabs: [] })], { tab_index: 0 }), null);
  assert.equal(pos([space({ tabs: [] })], {}), null);
});

test("two agents in one tab share its numeral", () => {
  const tree = sidebarTree([space({ tabs: [tab({ id: "t1", index: 3 })] })], [agent({ address: "a" }), agent({ address: "b" })]);
  assert.deepEqual(tree[0].agents.map((a) => a.numeral), [{ file: "marker3" }, { file: "marker3" }]);
});

test("an agent with no known tab and no valid tab_index has no numeral", () => {
  const lone = (over) => sidebarTree([space({ tabs: [] })], [agent({ tab: "gone", ...over })])[0].agents[0].numeral;
  assert.equal(lone({}), null);
  assert.equal(lone({ tab_index: 0 }), null);
  assert.equal(lone({ tab_index: "2" }), null);
  assert.deepEqual(lone({ tab_index: 4 }), { file: "marker4" });
});

test("tabRef keeps the name and the position for a named tab", () => {
  assert.deepEqual(tabRef(2, "build"), { position: 2, name: "build" });
  assert.deepEqual(tabRef(null, "build"), { position: null, name: "build" });
});

test("tabRef follows TabInfo.named when Herdr reports it", () => {
  assert.deepEqual(tabRef(2, "2", true), { position: 2, name: "2" });
  assert.deepEqual(tabRef(2, "build", false), { position: 2, name: null });
});

test("tabRef drops a name that only repeats the position", () => {
  assert.deepEqual(tabRef(2, "2"), { position: 2, name: null });
  assert.deepEqual(tabRef(2, ""), { position: 2, name: null });
  assert.deepEqual(tabRef(null, ""), { position: null, name: null });
});

test("alert entries carry their tab's position", () => {
  const tree = sidebarTree(
    [space({ tabs: [tab({ id: "t1", index: 2, name: "build", named: true })] })],
    [agent({ status: "blocked", tab: "t1", title: "x" })],
  );
  assert.equal(alerts(tree)[0].position, 2);
  assert.equal(alerts(tree)[0].tab, "build");
});

test("agentName returns the given fallback when there is no usable title or program", () => {
  const bare = agent({ title: "", program: { key: "x", name: "" } });
  assert.equal(agentName(bare, tab(), null), null);
  assert.equal(agentName(bare, tab(), "tab"), "tab");
  assert.equal(agentName(bare, tab()), "agent");
});

const term = (address, parent = null, over = {}) => ({
  address, parent, state: "live", status: "working", name: address, template: null, program: { key: "claude", name: "Claude Code", agent: true }, ...over,
});
const build = (address, parent) => term(address, parent, { status: null, program: { key: "program", name: "make", agent: false } });
const tree1 = (agents, terminals, panes = [], spaces = [space()]) => sidebarTree(spaces, agents, terminals, panes)[0].agents;
const shape = (rows) => rows.map((r) => [r.address, r.helper?.depth ?? 0]);
const twoSpaces = [space(), space({ id: "s2", tabs: [tab({ id: "t2" })] })];

test("a pane-less helper is placed directly under its parent, before the next agent", () => {
  const rows = tree1([agent({ title: "lead" }), agent({ address: "a2" })], [term("a1"), term("h1", "a1"), term("a2")]);
  assert.deepEqual(shape(rows), [["a1", 0], ["h1", 1], ["a2", 0]]);
  assert.deepEqual(rows[1].helper, { depth: 1, parent: "lead", pane: false });
  assert.equal(rows[1].listed, false);
  assert.equal(rows[1].status, "working");
  assert.equal(rows[0].helper, null);
});

test("a build or server child gets no row", () => {
  assert.deepEqual(shape(tree1([agent()], [term("a1"), build("b", "a1")])), [["a1", 0]]);
});

test("an agent started by a build attaches to the nearest agent above it", () => {
  const rows = tree1([agent()], [term("a1"), build("b", "a1"), term("h", "b")]);
  assert.deepEqual(shape(rows), [["a1", 0], ["h", 1]]);
});

test("an agent that has not reported a status yet is a helper when its program is an agent", () => {
  const rows = tree1([agent()], [term("a1"), term("h", "a1", { status: undefined })]);
  assert.deepEqual(shape(rows), [["a1", 0], ["h", 1]]);
  assert.equal(rows[1].status, "idle");
});

test("a child that reports any agent status is a helper, whatever its program", () => {
  const program = { key: "program", name: "node", agent: false };
  for (const status of ["working", "blocked", "idle", "done", "error"]) {
    assert.deepEqual(shape(tree1([agent()], [term("a1"), term("h", "a1", { status, program })])), [["a1", 0], ["h", 1]], status);
  }
});

test("a finished helper gets no row", () => {
  assert.deepEqual(shape(tree1([agent()], [term("a1"), term("h", "a1", { state: "exited" })])), [["a1", 0]]);
});

test("a helper whose parent has no row is not shown", () => {
  const terminals = [build("b"), term("h", "b"), term("o", "gone"), term("x", "y"), term("y", "x")];
  assert.deepEqual(shape(tree1([agent()], terminals)), [["a1", 0]]);
});

test("a finished middle terminal still links a helper to the agent above it", () => {
  const rows = tree1([agent()], [term("a1"), term("m", "a1", { state: "exited" }), term("h", "m")]);
  assert.deepEqual(shape(rows), [["a1", 0], ["h", 1]]);
});

test("a kept helper in its parent's space is listed once, under its parent", () => {
  const rows = tree1(
    [agent({ address: "h" }), agent({ title: "lead" })],
    [term("a1"), term("h", "a1")],
    [pane({ terminal: "h" })],
  );
  assert.deepEqual(shape(rows), [["a1", 0], ["h", 1]]);
  assert.deepEqual(rows[1].helper, { depth: 1, parent: "lead", pane: true });
  assert.equal(rows[1].listed, true);
});

test("a kept helper in another space is a normal row there", () => {
  const tree = sidebarTree(
    twoSpaces,
    [agent(), agent({ address: "h", space: "s2", tab: "t2" }), agent({ address: "z", space: "s2", tab: "t2" })],
    [term("a1"), term("h", "a1"), term("sub", "h")],
    [pane({ terminal: "h", tab: "t2" })],
  );
  assert.deepEqual(shape(tree[0].agents), [["a1", 0]]);
  assert.deepEqual(shape(tree[1].agents), [["h", 0], ["sub", 1], ["z", 0]]);
  assert.equal(tree[1].agents[0].helper, null);
});

test("an unreported kept helper in another space is not shown and its helpers attach above it", () => {
  const tree = sidebarTree(twoSpaces, [agent()], [term("a1"), term("k", "a1"), term("sub", "k")], [pane({ terminal: "k", tab: "t2" })]);
  assert.deepEqual(shape(tree[0].agents), [["a1", 0], ["sub", 1]]);
  assert.deepEqual(tree[1].agents, []);
});

test("a terminal that is its own parent, and two agents that are each other's parent, all keep their rows and their pane-less helpers", () => {
  const rows = tree1(
    [agent({ address: "self" }), agent({ address: "x" }), agent({ address: "y" })],
    [term("self", "self"), term("x", "y"), term("y", "x"), term("hs", "self"), term("hx", "x"), term("hy", "y")],
  );
  assert.deepEqual(rows.map((r) => r.address).sort(), ["hs", "hx", "hy", "self", "x", "y"]);
  assert.deepEqual(shape(rows), [["self", 0], ["hs", 1], ["x", 0], ["y", 1], ["hy", 2], ["hx", 1]]);
});

test("a kept helper that has not reported a status uses its own tab, is marked as having a pane, and is left out of agentOrder", () => {
  const spaces = [space({ tabs: [tab({ id: "t1", index: 1 }), tab({ id: "t2", index: 2, name: "probe", named: true })] })];
  const tree = sidebarTree(spaces, [agent()], [term("a1"), term("k", "a1")], [pane({ terminal: "k", tab: "t2", focused: true })]);
  const row = tree[0].agents[1];
  assert.deepEqual(
    [row.tab, row.tabName, row.tabNamed, row.position, row.focused, row.listed, row.helper.pane],
    ["t2", "probe", true, 2, true, false, true],
  );
  assert.deepEqual(agentOrder(tree), ["a1"]);
});

test("a kept helper that only panes() lists takes its status from terminals()", () => {
  const status = (raw) => tree1([agent()], [term("a1"), term("k", "a1", { status: raw })], [pane({ terminal: "k" })])[1].status;
  assert.deepEqual(["error", "blocked", "working"].map(status), ["blocked", "blocked", "working"]);
});

test("siblings follow terminals() order, kept and pane-less mixed", () => {
  const rows = tree1(
    [agent(), agent({ address: "k" })],
    [term("a1"), term("p1", "a1"), term("k", "a1"), term("p2", "a1")],
    [pane({ terminal: "k" })],
  );
  assert.deepEqual(rows.map((r) => r.address), ["a1", "p1", "k", "p2"]);
});

test("a kept helper is named like its tab, also when only panes() lists it", () => {
  const spaces = [space({ tabs: [tab({ id: "t1", name: "build", named: true })] })];
  const panes = [pane({ terminal: "k" }), pane({ terminal: "u" })];
  const rows = tree1([agent(), agent({ address: "k" })], [term("a1"), term("k", "a1"), term("u", "a1")], panes, spaces);
  assert.deepEqual(rows.slice(1).map((r) => r.name), ["build", "build"]);
  const unnamed = tree1([agent()], [term("a1"), term("u", "a1")], [pane({ terminal: "u", title: "Probe it" })]);
  assert.equal(unnamed[1].name, "Probe it");
});

test("a helper's error is blocked and its done is idle; a kept helper keeps done", () => {
  const rows = tree1(
    [agent(), agent({ address: "k", status: "done" })],
    [term("a1"), term("e", "a1", { status: "error" }), term("d", "a1", { status: "done" }), term("k", "a1", { status: "error" })],
    [pane({ terminal: "k" })],
  );
  assert.deepEqual(rows.map((r) => r.status), ["idle", "blocked", "idle", "done"]);
});

test("a helper is named by name, then template, then program, and an invisible name falls through", () => {
  const name = (over) => tree1([agent()], [term("a1"), term("h", "a1", over)])[1].name;
  assert.equal(name({ name: "probe", template: "reviewer" }), "probe");
  assert.equal(name({ name: "\u200B", template: "reviewer" }), "reviewer");
  assert.equal(name({ name: 7, template: "\u3164" }), "Claude Code");
  assert.equal(name({ name: undefined, program: undefined }), "agent");
  assert.equal(name({ name: undefined, program: { key: "x", name: "my\u202Etool" } }), "mytool");
  assert.equal(name({ name: "a\u202Eb" + "x".repeat(100) }), "ab" + "x".repeat(38));
});

test("a helper inherits its parent's tab, name and position", () => {
  const spaces = [space({ tabs: [tab({ id: "t1", index: 3, name: "work", named: true })] })];
  const [parent, helper] = tree1([agent({ focused: true })], [term("a1"), term("h", "a1")], [], spaces);
  for (const key of ["tab", "tabName", "tabNamed", "numeral", "position"]) assert.deepEqual(helper[key], parent[key], key);
  assert.equal(helper.focused, false);
});

test("helpers deeper than two levels are stored as depth 2", () => {
  const rows = tree1([agent()], [term("a1"), term("h1", "a1"), term("h2", "h1"), term("h3", "h2")]);
  assert.deepEqual(shape(rows), [["a1", 0], ["h1", 1], ["h2", 2], ["h3", 2]]);
  assert.equal(rows[3].helper.parent, "h2");
});

test("a remote helper matches its parent by the exact prefixed address", () => {
  const spaces = [space({ machine: "box" })];
  const rows = tree1([agent({ address: "box/a1" })], [term("box/h", "box/a1"), term("box/o", "a1")], [], spaces);
  assert.deepEqual(rows.map((r) => r.address), ["box/a1", "box/h"]);
});

test("missing or malformed terminal entries are ignored", () => {
  const rows = tree1([agent()], [null, 3, {}, { address: 5 }, term(5, "a1"), term("h", 7), term("h2", "a1")]);
  assert.deepEqual(shape(rows), [["a1", 0], ["h2", 1]]);
});

test("agentOrder lists only addresses that agents() reports", () => {
  const tree = sidebarTree([space()], [agent(), agent({ address: "a2" })], [term("a1"), term("h", "a1")]);
  assert.deepEqual(agentOrder(tree), ["a1", "a2"]);
});

test("counts and alerts include helpers", () => {
  const tree = sidebarTree([space()], [agent()], [term("a1"), term("w", "a1"), term("b", "a1", { status: "blocked" })]);
  assert.deepEqual(counts(tree), { working: 1, orders: 1 });
  assert.deepEqual(alerts(tree).map((a) => a.name), ["b"]);
});

test("treeStems continues a parent's line past its helpers only when another agent follows", () => {
  const row = (depth) => ({ helper: depth ? { depth } : null });
  assert.deepEqual(treeStems([0, 1, 1, 0].map(row)), [[true], [true, true], [true, false], [false]]);
  assert.deepEqual(treeStems([0, 1].map(row)), [[false], [false, false]]);
  assert.deepEqual(treeStems([0, 1, 0, 1].map(row)), [[true], [true, false], [false], [false, false]]);
  assert.deepEqual(treeStems([0, 1, 2, 2, 1].map(row)), [
    [false], [false, true], [false, true, true], [false, true, false], [false, false],
  ]);
  assert.deepEqual(treeStems([]), []);
});
