import { test } from "node:test";
import assert from "node:assert/strict";
import { DEBOUNCE_MS, initialState, observe } from "../mods/cozy-office/status.js";
import { ownsQueue, parseScanLine, wakeDelay } from "../mods/cozy-office/queue.js";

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
  for (const out of ['{"ok":false,"error":"x"}', "not json", "[]", "null", "", "   ", '"ok"', undefined, 42]) {
    assert.equal(parseScanLine(out), null, String(out));
  }
});

test("no wake-up is needed when nothing waits on the debounce", () => {
  assert.equal(wakeDelay(initialState(), 0), null);
  const state = observe(initialState(), [{ address: "a", status: "working", since: 1, seq: 1 }], 0);
  assert.equal(wakeDelay(state, 10), null);
});

test("a debouncing agent wakes the view when its debounce ends", () => {
  const state = observe(initialState(), [{ address: "a", status: "blocked", since: 1, seq: 1 }], 1000);
  assert.equal(wakeDelay(state, 1100), DEBOUNCE_MS - 100);
});

test("the wake-up waits for the soonest of several debouncing agents", () => {
  let state = observe(initialState(), [{ address: "a", status: "blocked", since: 1, seq: 1 }], 1000);
  state = observe(
    state,
    [
      { address: "a", status: "blocked", since: 1, seq: 1 },
      { address: "b", status: "done", since: 2, seq: 1 },
    ],
    1200,
  );
  assert.equal(wakeDelay(state, 1250), DEBOUNCE_MS - 250);
});

test("an agent past its debounce needs no wake-up", () => {
  const state = observe(initialState(), [{ address: "a", status: "blocked", since: 1, seq: 1 }], 0);
  assert.equal(wakeDelay(state, DEBOUNCE_MS), null);
  assert.equal(wakeDelay(state, DEBOUNCE_MS + 50), null);
});
