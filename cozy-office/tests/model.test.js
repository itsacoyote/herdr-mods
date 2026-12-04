import { test } from "node:test";
import assert from "node:assert/strict";
import { bubbleText, displayText, doneCycle, emptyText, nameText, officeState, pruneMarks, scanPlan } from "../mods/cozy-office/model.js";

const agent = (overrides = {}) => ({
  address: "a1",
  status: "working",
  app: "claude-code",
  program: { key: "claude" },
  title: "Fix the build",
  ...overrides,
});
const terminal = (overrides = {}) => ({
  address: "a1",
  cwd: "/home/me/own",
  foreground: { pid: 4242, cwd: "/home/me/project", name: "claude" },
  ...overrides,
});

test("a working agent is at a desk with its terminal title as the bubble", () => {
  const working = agent();
  const scan = { lastSentence: "ignored while working", waitingFor: "permission prompt" };
  assert.equal(officeState(working, scan), "working");
  assert.equal(bubbleText(working, scan), "Fix the build");
});

test("a blocked claude agent waiting for a permission prompt is approve", () => {
  assert.equal(officeState(agent({ status: "blocked" }), { waitingFor: "permission prompt" }), "approve");
});

test("permission prompt matching ignores case", () => {
  assert.equal(officeState(agent({ status: "blocked" }), { waitingFor: "Permission Prompt" }), "approve");
});

test("a blocked agent with any other waitingFor is needs", () => {
  assert.equal(officeState(agent({ status: "blocked" }), { waitingFor: "user question" }), "needs");
});

test("a blocked agent with no scan result is needs with its title as the bubble", () => {
  const blocked = agent({ status: "blocked" });
  assert.equal(officeState(blocked, null), "needs");
  assert.equal(officeState(blocked, undefined), "needs");
  assert.equal(bubbleText(blocked, null), "Fix the build");
});

test("a done agent uses the scanned last sentence", () => {
  const done = agent({ status: "done" });
  assert.equal(officeState(done, { lastSentence: "All tests pass." }), "done");
  assert.equal(bubbleText(done, { lastSentence: "All tests pass." }), "All tests pass.");
});

test("an empty last sentence falls back to the terminal title", () => {
  const done = agent({ status: "done" });
  assert.equal(bubbleText(done, { lastSentence: "" }), "Fix the build");
  assert.equal(bubbleText(done, { lastSentence: 7 }), "Fix the build");
});

test("an idle agent is idle", () => {
  assert.equal(officeState(agent({ status: "idle" }), null), "idle");
});

test("a claude agent's scan plan carries its foreground pid and cwd", () => {
  assert.deepEqual(scanPlan(agent(), [terminal()]), { kind: "claude", address: "a1", pid: 4242, cwd: "/home/me/project" });
});

test("a remote agent has no scan plan", () => {
  assert.equal(scanPlan(agent({ address: "host/a1" }), [terminal({ address: "host/a1" })]), null);
});

test("an agent with no matching terminal keeps its address and has no pid", () => {
  assert.deepEqual(scanPlan(agent(), [terminal({ address: "other" })]), { kind: "claude", address: "a1", pid: null, cwd: undefined });
});

test("a plan without a foreground block keeps the address and has no pid", () => {
  assert.deepEqual(scanPlan(agent(), [terminal({ foreground: undefined })]), { kind: "claude", address: "a1", pid: null, cwd: "/home/me/own" });
  assert.equal(scanPlan(agent(), [terminal({ foreground: { cwd: "/x" } })]).pid, null);
  assert.equal(scanPlan(agent(), [terminal({ foreground: { pid: "12" } })]).pid, null);
});

test("an agent that is neither claude nor codex has no scan plan", () => {
  assert.equal(scanPlan(agent({ app: "pi", program: { key: "pi" } }), [terminal()]), null);
  assert.equal(scanPlan(agent({ app: null, program: {} }), [terminal()]), null);
});

test("a codex agent's scan plan carries its terminal cwd", () => {
  const codex = agent({ app: "codex", program: { key: "codex" } });
  assert.deepEqual(scanPlan(codex, [terminal()]), { kind: "codex", address: "a1", pid: 4242, cwd: "/home/me/project" });
  assert.equal(scanPlan(codex, [terminal({ foreground: { pid: 1 } })]).cwd, "/home/me/own");
});

test("a codex agent without a cwd still has a plan with no cwd", () => {
  const codex = agent({ app: "codex", program: { key: "codex" } });
  assert.equal(scanPlan(codex, [terminal({ cwd: undefined, foreground: { pid: 1 } })]).cwd, undefined);
});

test("an app named constructor has no scan plan", () => {
  assert.equal(scanPlan(agent({ app: "constructor", program: {} }), [terminal()]), null);
  assert.equal(scanPlan(agent({ app: null, program: { key: "toString" } }), [terminal()]), null);
});

test("a blocked codex agent is needs", () => {
  const codex = agent({ app: "codex", program: { key: "codex" }, status: "blocked" });
  assert.equal(officeState(codex, null), "needs");
});

test("pruning is skipped when the agent list is empty", () => {
  const marks = ["agent:a1+3", "agent:a2+1"];
  assert.equal(pruneMarks(marks, []), marks);
});

test("pruning keeps marks for live agent addresses only", () => {
  const marks = ["agent:a1+3", "agent:gone+1", "agent:host/a2+7"];
  const live = [{ address: "a1" }, { address: "host/a2" }];
  assert.deepEqual(pruneMarks(marks, live), ["agent:a1+3", "agent:host/a2+7"]);
});

test("pruning returns the same list when every mark is live", () => {
  const marks = ["agent:a1+3"];
  assert.equal(pruneMarks(marks, [{ address: "a1" }]), marks);
});

test("a mark without a seq is pruned by its whole address", () => {
  const marks = ["agent:a1", "agent:gone"];
  assert.deepEqual(pruneMarks(marks, [{ address: "a1" }]), ["agent:a1"]);
});

test("displayText cuts by code point, so an emoji is never split into a lone surrogate", () => {
  const out = displayText("a" + "\u{1F600}".repeat(399), 400);
  assert.equal(Array.from(out).length, 400);
  assert.equal(out.isWellFormed(), true);
});

test("displayText removes control, format and lone surrogate characters", () => {
  assert.equal(displayText("ab\u202Ecd\u200Bef\u0007g\uD800h", 100), "abcdefgh");
});

test("displayText folds line breaks and runs of space into one space", () => {
  assert.equal(displayText("  one\n\ttwo\u2028three  ", 100), "one two three");
});

test("displayText gives null for a non-string or text that cleans to nothing", () => {
  assert.equal(displayText(undefined, 10), null);
  assert.equal(displayText(42, 10), null);
  assert.equal(displayText(" \u200B\n ", 10), null);
});

test("the bubble of a working agent is its title, cleaned and clipped", () => {
  const agent = { status: "working", title: "x\u202E" + "y".repeat(500) };
  const out = bubbleText(agent, null);
  assert.equal(out.startsWith("xy"), true);
  assert.equal(Array.from(out).length, 200);
});

test("nameText drops the leading symbols a terminal title carries", () => {
  assert.equal(nameText("\u2733 Fix login"), "Fix login");
  assert.equal(nameText("Fix login"), "Fix login");
  assert.equal(nameText("\u2733 "), "");
});

test("nameText keeps a path's leading ~ or / so the name can tell a path from a topic", () => {
  assert.equal(nameText("\u2733 ~/work/api"), "~/work/api");
  assert.equal(nameText("/usr/local"), "/usr/local");
});

test("the working bubble drops the title's leading symbols, like the name does", () => {
  assert.equal(bubbleText({ status: "working", title: "\u2733 Fix login" }, null), "Fix login");
  assert.equal(bubbleText({ status: "done", title: "\u2733 Fix login" }, null), "Fix login");
});

test("the empty office says a search found no one instead of all quiet", () => {
  assert.equal(emptyText(""), "All quiet for now");
  assert.equal(emptyText("zed"), "No one matches \u201Czed\u201D");
});

test("Shift+Space cycles only finished people, oldest first, not fresh idle sessions", () => {
  const group = [
    { sessionId: "a", state: "done" },
    { sessionId: "b", state: "idle" },
    { sessionId: "c", state: "done" },
  ];
  assert.deepEqual(doneCycle(group).map((item) => item.sessionId), ["c", "a"]);
  assert.deepEqual(doneCycle([{ sessionId: "b", state: "idle" }]), []);
});
