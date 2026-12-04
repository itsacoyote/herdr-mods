import { test, after } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const STUBS = {
  herdr: new URL("./stubs/herdr.js", import.meta.url).href,
  "gpui-kit": new URL("./stubs/gpui.js", import.meta.url).href,
  "gpui-base": new URL("./stubs/gpui.js", import.meta.url).href,
};
registerHooks({
  resolve: (specifier, context, next) =>
    STUBS[specifier] ? { url: STUBS[specifier], shortCircuit: true } : next(specifier, context),
});
const { mock } = await import("herdr");
const { default: CozyOffice } = await import("../mods/cozy-office/main.js");

// main.js keeps one scan store for every copy, so each test uses its own addresses and moves the
// clock well past the last test's timers.
let clock = 1_000_000;
const realNow = Date.now;
Date.now = () => clock;
after(() => { Date.now = realNow; });

const makeCx = () => {
  const timers = [];
  const task = (ms, fn, every) => {
    const t = { ms, fn, every, cancelled: false, cancel() { t.cancelled = true; } };
    timers.push(t);
    return t;
  };
  const cx = {
    notified: 0,
    timers,
    notify() { cx.notified++; },
    focus_handle: () => ({ is_focused: () => false }),
    timer: { after: (ms, fn) => task(ms, fn, false), every: (ms, fn) => task(ms, fn, true) },
    spawn: (fn) => fn(cx),
  };
  return cx;
};
const make = (props) => {
  mock.props = props;
  const view = new CozyOffice();
  const cx = makeCx();
  view.init(props, cx);
  return { view, cx };
};
const agent = (over = {}) => ({
  address: "t1", status: "working", since: 1, seq: 1, app: "claude-code",
  program: { key: "claude", name: "claude" }, title: "Live title", space_name: "s", pane: "p1", ...over,
});
const runSpawned = async (cx) => {
  for (const t of cx.timers.filter((t) => t.ms === 0 && !t.cancelled && !t.ran)) {
    t.ran = true;
    await t.fn(cx);
  }
};
// One pass past the debounce: the first pump records the change, the second starts the scan.
const settle = async (office) => {
  office.view.pumpQueue(office.cx);
  clock += 450;
  office.view.pumpQueue(office.cx);
  await runSpawned(office.cx);
};
const itemFor = (office, address) => {
  const model = office.view.buildModel(clock);
  return [...model.attention, ...model.working, ...model.done].find((i) => i.terminal === address);
};
const fresh = (agents, terminals = agents.map((a) => ({ address: a.address, cwd: "/w" }))) => {
  clock += 60_000;
  mock.execCalls.length = 0;
  mock.shared = { "cozy-office.pip": false };
  mock.visible = true;
  mock.checking = false;
  mock.overlays = 0;
  mock.agents = agents;
  mock.terminals = terminals;
};
// Herdr's terminals() has no foreground block, so the pid comes from `hc get`.
const liveExec = (scanLine, { hcCode = 0, scanCode = 0, hcOut } = {}) => {
  mock.execImpl = async (cmd, args) => cmd === "hc"
    ? { code: hcCode, stdout: hcOut ?? JSON.stringify({ address: args[1], foreground: { pid: 20737, cwd: "/w" } }), stderr: "" }
    : { code: scanCode, stdout: scanLine, stderr: "" };
};
const scanLine = (lastSentence, waitingFor = null) => JSON.stringify({ ok: true, waitingFor, lastSentence });

test("a blocked claude agent shows ! until the scan, then ? with its last sentence", async () => {
  fresh([agent({ address: "w1", status: "blocked", since: 10 })]);
  liveExec(scanLine("May I run the build?", "permission prompt"));
  const office = make({ role: "office" });
  office.view.pumpQueue(office.cx);
  assert.equal(itemFor(office, "w1").state, "needs");
  assert.equal(itemFor(office, "w1").say, "Live title");
  await settle(office);
  assert.deepEqual(mock.execCalls.map((c) => [c.cmd, ...c.args.slice(c.cmd === "hc" ? 0 : 1)]), [
    ["hc", "get", "w1", "--json"],
    ["sh", "claude", "20737"],
  ]);
  assert.equal(itemFor(office, "w1").state, "approve");
  assert.equal(itemFor(office, "w1").say, "May I run the build?");
});

test("a result that arrives after the status changed is dropped and the new status is scanned", async () => {
  fresh([agent({ address: "w2", status: "blocked", since: 20 })]);
  let release;
  mock.execImpl = async (cmd) => cmd === "hc"
    ? { code: 0, stdout: JSON.stringify({ foreground: { pid: 5, cwd: "/w" } }) }
    : new Promise((resolve) => { release = resolve; });
  const office = make({ role: "office" });
  office.view.pumpQueue(office.cx);
  clock += 450;
  office.view.pumpQueue(office.cx);
  const running = runSpawned(office.cx);
  await new Promise((resolve) => setImmediate(resolve));
  mock.agents = [agent({ address: "w2", status: "done", since: 30 })];
  office.view.pumpQueue(office.cx);
  release({ code: 0, stdout: scanLine("Old blocked text.", "permission prompt") });
  await running;
  assert.equal(itemFor(office, "w2").state, "done");
  assert.equal(itemFor(office, "w2").say, "Live title");
  liveExec(scanLine("New done text."));
  await settle(office);
  assert.equal(itemFor(office, "w2").say, "New done text.");
});

test("no program runs while the window is hidden, and the scan runs once the watcher sees it again", async () => {
  fresh([agent({ address: "w3", status: "done", since: 40 })]);
  liveExec(scanLine("Hidden done."));
  const office = make({ role: "office" });
  mock.visible = false;
  await settle(office);
  assert.equal(mock.execCalls.length, 0);
  const focusTimer = office.cx.timers.find((t) => t.every && t.ms === 100);
  focusTimer.fn(office.cx);
  const watcher = office.cx.timers.find((t) => t.every && t.ms === 2000 && !t.cancelled);
  const before = office.cx.notified;
  watcher.fn(office.cx);
  assert.equal(office.cx.notified, before);
  mock.visible = true;
  watcher.fn(office.cx);
  assert.ok(office.cx.notified > before, "resume must redraw so the queue is pumped");
  office.view.pumpQueue(office.cx);
  await runSpawned(office.cx);
  assert.equal(itemFor(office, "w3").say, "Hidden done.");
});

const FALLBACKS = {
  "hc get exits non-zero": () => liveExec("{}", { hcCode: 1 }),
  "hc get has no foreground": () => liveExec("{}", { hcOut: JSON.stringify({ address: "x" }) }),
  "scan.sh exits non-zero": () => liveExec(scanLine("x.", "permission prompt"), { scanCode: 1 }),
  "scan.sh prints invalid JSON": () => liveExec("not json"),
  "scan.sh reports ok:false": () => liveExec(JSON.stringify({ ok: false, error: "no session record" })),
  "exec rejects": () => { mock.execImpl = async () => { throw new Error("timeout"); }; },
};
for (const [name, arrange] of Object.entries(FALLBACKS)) {
  test(`when ${name}, a blocked agent shows ! with its title and is not scanned again`, async () => {
    const address = `f-${name.replace(/\W+/g, "-")}`;
    fresh([agent({ address, status: "blocked", since: 100 })]);
    arrange();
    const office = make({ role: "office" });
    await settle(office);
    assert.ok(mock.execCalls.length >= 1);
    assert.equal(itemFor(office, address).state, "needs");
    assert.equal(itemFor(office, address).say, "Live title");
    const calls = mock.execCalls.length;
    clock += 60_000;
    await settle(office);
    assert.equal(mock.execCalls.length, calls);
  });
}

test("remote agents and agents without a reader are placed without running any program", async () => {
  fresh([
    agent({ address: "mac2/t9", status: "blocked", since: 200 }),
    agent({ address: "w10", status: "blocked", since: 201, app: "gemini", program: { key: "gemini", name: "gemini" } }),
    agent({ address: "w11", status: "done", since: 202, app: "pi", program: { key: "pi", name: "pi" } }),
  ], []);
  liveExec("{}");
  const office = make({ role: "office" });
  await settle(office);
  assert.equal(mock.execCalls.length, 0);
  assert.equal(itemFor(office, "mac2/t9").state, "needs");
  assert.equal(itemFor(office, "mac2/t9").say, "Live title");
  assert.equal(itemFor(office, "w10").state, "needs");
  assert.equal(itemFor(office, "w11").state, "done");
});

test("an empty agents list places no one and sets no wake timer", async () => {
  fresh([]);
  const office = make({ role: "office" });
  office.view.pumpQueue(office.cx);
  const model = office.view.buildModel(clock);
  assert.deepEqual([model.attention.length, model.working.length, model.done.length], [0, 0, 0]);
  assert.equal(office.view.wake, null);
});

test("while herdr-app check runs, nothing execs, opens a window, waits for commands or sets timers", async () => {
  fresh([agent({ address: "w20", status: "blocked", since: 300 })], []);
  mock.checking = true;
  const commandsBefore = mock.cmds;
  const strip = make({ role: "strip" });
  const office = make({ role: "office" });
  await settle(office);
  assert.equal(mock.execCalls.length, 0);
  assert.equal(mock.overlays, 0);
  assert.equal(mock.cmds, commandsBefore);
  assert.equal(strip.cx.timers.length + office.cx.timers.length, 0);
});

test("demo mode shows ten valid people and runs no program", async () => {
  fresh([agent({ address: "w30", status: "blocked", since: 400 })]);
  const demo = make({ role: "office", demo: true });
  await settle(demo);
  assert.equal(mock.execCalls.length, 0);
  const model = demo.view.buildModel(clock);
  const people = [...model.attention, ...model.working, ...model.done];
  assert.equal(people.length, 10);
  for (const person of people) {
    assert.ok(["needs", "approve", "working", "done", "idle"].includes(person.state), person.sessionId);
    assert.equal(typeof person.say, "string");
  }
});

test("a title that is a path is not used as the agent's name", async () => {
  fresh([agent({ address: "w40", status: "working", since: 500, title: "~/work/api", tab_name: "api tab" })], []);
  const office = make({ role: "office" });
  office.view.pumpQueue(office.cx);
  assert.equal(itemFor(office, "w40").title, "api tab");
});
