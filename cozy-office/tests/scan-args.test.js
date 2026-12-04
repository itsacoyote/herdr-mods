import { test } from "node:test";
import assert from "node:assert/strict";
import { ownsQueue, parseScanLine, scanArgs, foregroundOf, resolveTarget } from "../mods/cozy-office/scan.js";

test("only the copy whose scene is shown runs the queue", () => {
  assert.equal(ownsQueue({ role: "office", demo: false, sceneShown: true }), true);
  assert.equal(ownsQueue({ role: "pip", demo: false, sceneShown: true }), true);
  assert.equal(ownsQueue({ role: "office", demo: false, sceneShown: false }), false);
  assert.equal(ownsQueue({ role: "pip", demo: false, sceneShown: false }), false);
});

test("the strip copy never runs the queue", () => {
  assert.equal(ownsQueue({ role: "strip", demo: false, sceneShown: true }), false);
});

test("demo mode never scans", () => {
  assert.equal(ownsQueue({ role: "office", demo: true, sceneShown: true }), false);
  assert.equal(ownsQueue({ role: "pip", demo: true, sceneShown: true }), false);
});

test("a scan line with ok true gives its two text fields", () => {
  const line = JSON.stringify({ ok: true, waitingFor: "permission prompt", lastSentence: "Done." });
  assert.deepEqual(parseScanLine(`${line}\n`), { waitingFor: "permission prompt", lastSentence: "Done." });
});

test("fields that are not strings are dropped from a scan line", () => {
  assert.deepEqual(parseScanLine('{"ok":true,"waitingFor":3,"lastSentence":null}'), {
    waitingFor: null,
    lastSentence: null,
  });
});

test("ok false, bad JSON, non-objects and empty output give no result", () => {
  for (const out of ['{"ok":false,"error":"x"}', "not json", "[]", "null", "", "   ", '"ok"']) {
    assert.equal(parseScanLine(out), null, String(out));
  }
});

test("long fields in a scan line are clipped", () => {
  const out = parseScanLine(JSON.stringify({ ok: true, waitingFor: "w".repeat(500), lastSentence: "s".repeat(900) }));
  assert.equal(out.waitingFor.length, 100);
  assert.equal(out.lastSentence.length, 400);
});

test("a claude scan passes only kind and pid", () => {
  assert.deepEqual(scanArgs({ kind: "claude", pid: 4242, cwd: "/work/p" }), ["claude", "4242"]);
});

test("a codex scan passes its cwd", () => {
  assert.deepEqual(scanArgs({ kind: "codex", pid: 7, cwd: "/work/p" }), ["codex", "7", "/work/p"]);
});

test("foregroundOf reads the pid and cwd from hc get output", () => {
  const out = JSON.stringify({ address: "t1", foreground: { argv: ["claude"], cwd: "/p", name: "claude", pid: 20737 } });
  assert.deepEqual(foregroundOf(out), { pid: 20737, cwd: "/p" });
});

test("foregroundOf keeps a missing cwd as null", () => {
  assert.deepEqual(foregroundOf(JSON.stringify({ foreground: { pid: 5 } })), { pid: 5, cwd: null });
  assert.deepEqual(foregroundOf(JSON.stringify({ foreground: { pid: 5, cwd: 7 } })), { pid: 5, cwd: null });
});

test("foregroundOf is null without a foreground block", () => {
  assert.equal(foregroundOf(JSON.stringify({ address: "t1" })), null);
  assert.equal(foregroundOf(JSON.stringify({ foreground: null })), null);
  assert.equal(foregroundOf("null"), null);
});

test("foregroundOf is null for a pid that is not an integer", () => {
  for (const pid of ["12", 1.5, null, undefined, -3, 0]) {
    assert.equal(foregroundOf(JSON.stringify({ foreground: { pid } })), null, String(pid));
  }
});

test("foregroundOf is null for bad JSON", () => {
  assert.equal(foregroundOf("not json"), null);
  assert.equal(foregroundOf(""), null);
});

const never = async () => {
  throw new Error("getForeground must not be called");
};

test("a plan with a known pid resolves without asking for the foreground", async () => {
  const plan = { kind: "claude", address: "t1", pid: 42, cwd: "/w" };
  assert.deepEqual(await resolveTarget(plan, never), { kind: "claude", pid: 42, cwd: "/w" });
});

test("an address that is empty, too long or starts with a dash is not looked up", async () => {
  for (const address of ["", "-h", "--json", "t".repeat(65), "t 1", "t1;x"]) {
    assert.equal(await resolveTarget({ kind: "claude", address, pid: null, cwd: null }, never), null, address);
  }
});

test("a plan whose foreground lookup gives nothing does not resolve", async () => {
  assert.equal(await resolveTarget({ kind: "claude", address: "t1", pid: null, cwd: "/w" }, async () => null), null);
});

test("the foreground cwd wins over the terminal cwd", async () => {
  const plan = { kind: "codex", address: "t1", pid: null, cwd: "/launch" };
  const target = await resolveTarget(plan, async (address) => (address === "t1" ? { pid: 7, cwd: "/now" } : null));
  assert.deepEqual(target, { kind: "codex", pid: 7, cwd: "/now" });
  const fallback = await resolveTarget(plan, async () => ({ pid: 7, cwd: null }));
  assert.deepEqual(fallback, { kind: "codex", pid: 7, cwd: "/launch" });
});

test("a codex plan with no cwd does not resolve", async () => {
  assert.equal(await resolveTarget({ kind: "codex", address: "t1", pid: 7, cwd: null }, never), null);
  assert.equal(await resolveTarget({ kind: "codex", address: "t1", pid: null, cwd: null }, async () => ({ pid: 7, cwd: null })), null);
});

test("a scanned sentence with emoji is clipped by code point and stays well formed", () => {
  const out = parseScanLine(JSON.stringify({ ok: true, waitingFor: null, lastSentence: "a" + "\u{1F600}".repeat(399) }));
  assert.equal(Array.from(out.lastSentence).length, 400);
  assert.equal(out.lastSentence.isWellFormed(), true);
});
