import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEBOUNCE_MS,
  INFLIGHT_MS,
  SCAN_TIMEOUT_MS,
  initialState,
  observe,
  takeRunnable,
  finish,
  resultFor,
  wakeDelay,
} from "../mods/cozy-office/status.js";

const agent = (address, status, since = 1000, seq = 1) => ({ address, status, since, seq });
const ready = (state, now) => takeRunnable(state, { visible: true, now });

test("an unchanged agent list requests no scan", () => {
  const list = [agent("a", "blocked")];
  let state = observe(initialState(), list, 0);
  const first = ready(state, DEBOUNCE_MS);
  state = finish(first.state, first.scan, "text").state;
  state = observe(state, list, 5000);
  assert.equal(ready(state, 9000).scan, null);
});

test("a change to blocked requests exactly one scan for that agent", () => {
  let state = observe(initialState(), [agent("a", "working"), agent("b", "working")], 0);
  state = observe(state, [agent("a", "blocked", 2000), agent("b", "working")], 100);
  const run = ready(state, 100 + DEBOUNCE_MS);
  assert.equal(run.scan.address, "a");
  const again = ready(finish(run.state, run.scan, "x").state, 5000);
  assert.equal(again.scan, null);
});

test("a change to done requests one scan and done to idle with the same since requests none", () => {
  let state = observe(initialState(), [agent("a", "working")], 0);
  state = observe(state, [agent("a", "done", 2000, 2)], 100);
  const run = ready(state, 100 + DEBOUNCE_MS);
  assert.equal(run.scan.address, "a");
  state = finish(run.state, run.scan, "text").state;
  state = observe(state, [agent("a", "idle", 2000, 3)], 1000);
  assert.equal(ready(state, 5000).scan, null);
  assert.equal(resultFor(state, "a"), "text");
});

test("a change from working to idle requests exactly one scan", () => {
  let state = observe(initialState(), [agent("a", "working")], 0);
  state = observe(state, [agent("a", "idle", 3000)], 100);
  const run = ready(state, 100 + DEBOUNCE_MS);
  assert.equal(run.scan.address, "a");
  const again = ready(finish(run.state, run.scan, "x").state, 5000);
  assert.equal(again.scan, null);
});

test("a pending request is dropped when the agent turns working", () => {
  let state = observe(initialState(), [agent("a", "working")], 0);
  state = observe(state, [agent("a", "blocked", 2000)], 100);
  state = observe(state, [agent("a", "working", 3000)], 200);
  assert.equal(ready(state, 5000).scan, null);
});

test("a new view copy over the same store requests no scan for unchanged agents", () => {
  const list = [agent("a", "idle")];
  let state = observe(initialState(), list, 0);
  const run = ready(state, DEBOUNCE_MS);
  state = finish(run.state, run.scan, "text").state;
  state = observe(state, list, 10_000);
  assert.equal(ready(state, 20_000).scan, null);
  assert.equal(resultFor(state, "a"), "text");
});

test("an in-flight scan older than its timeout is abandoned and the queue moves on", () => {
  const state = observe(initialState(), [agent("a", "blocked"), agent("b", "blocked", 1500)], 0);
  const first = ready(state, DEBOUNCE_MS);
  assert.equal(first.scan.address, "a");
  const early = ready(first.state, DEBOUNCE_MS + INFLIGHT_MS - 1);
  assert.equal(early.scan, null);
  const late = ready(early.state, DEBOUNCE_MS + INFLIGHT_MS);
  assert.equal(late.scan.address, "a");
  const next = ready(finish(late.state, late.scan, null).state, DEBOUNCE_MS + INFLIGHT_MS);
  assert.equal(next.scan.address, "b");
});

test("a result cached for an earlier state is not returned after the status changes", () => {
  let state = observe(initialState(), [agent("a", "blocked")], 0);
  const run = ready(state, DEBOUNCE_MS);
  state = finish(run.state, run.scan, "old").state;
  assert.equal(resultFor(state, "a"), "old");
  state = observe(state, [agent("a", "working", 2000)], 1000);
  assert.equal(resultFor(state, "a"), null);
});

test("a change to working requests no scan", () => {
  let state = observe(initialState(), [agent("a", "idle")], 0);
  const run = ready(state, DEBOUNCE_MS);
  state = finish(run.state, run.scan, "x").state;
  state = observe(state, [agent("a", "working", 2000)], 1000);
  assert.equal(ready(state, 5000).scan, null);
});

test("the first observation requests a scan for every agent that is not working", () => {
  let state = observe(
    initialState(),
    [agent("a", "blocked"), agent("b", "working"), agent("c", "done"), agent("d", "idle")],
    0,
  );
  const seen = [];
  for (let i = 0; i < 4; i++) {
    const run = ready(state, DEBOUNCE_MS);
    if (!run.scan) break;
    seen.push(run.scan.address);
    state = finish(run.state, run.scan, "x").state;
  }
  assert.deepEqual(seen.sort(), ["a", "c", "d"]);
});

test("a request is not runnable until 400 ms after the last change", () => {
  const state = observe(initialState(), [agent("a", "blocked")], 1000);
  assert.equal(DEBOUNCE_MS, 400);
  assert.equal(ready(state, 1399).scan, null);
  assert.equal(ready(state, 1400).scan.address, "a");
});

test("a second change inside the debounce window restarts the wait", () => {
  let state = observe(initialState(), [agent("a", "working")], 0);
  state = observe(state, [agent("a", "blocked", 2000)], 1000);
  state = observe(state, [agent("a", "idle", 3000)], 1300);
  assert.equal(ready(state, 1500).scan, null);
  assert.equal(ready(state, 1700).scan.address, "a");
});

test("only one scan is runnable while another is in flight", () => {
  const state = observe(initialState(), [agent("a", "blocked"), agent("b", "blocked", 1500)], 0);
  const first = ready(state, DEBOUNCE_MS);
  assert.ok(first.scan);
  assert.equal(ready(first.state, DEBOUNCE_MS + 1).scan, null);
  const done = finish(first.state, first.scan, "x").state;
  assert.equal(ready(done, DEBOUNCE_MS + 2).scan.address, "b");
});

test("nothing is runnable while the window is not visible and the request runs once it is", () => {
  const state = observe(initialState(), [agent("a", "blocked")], 0);
  const hidden = takeRunnable(state, { visible: false, now: 10_000 });
  assert.equal(hidden.scan, null);
  assert.equal(ready(hidden.state, 10_001).scan.address, "a");
});

test("a result for an agent whose key changed after the scan started is discarded", () => {
  const state = observe(initialState(), [agent("a", "blocked")], 0);
  const run = ready(state, DEBOUNCE_MS);
  const changed = observe(run.state, [agent("a", "idle", 4000)], 500);
  const outcome = finish(changed, run.scan, "stale");
  assert.equal(outcome.accepted, false);
  assert.equal(resultFor(outcome.state, "a"), null);
  assert.equal(ready(outcome.state, 500 + DEBOUNCE_MS).scan.key, "a|4000");
});

test("a late finish from an expired scan does not clear the newer in-flight scan", () => {
  let state = observe(initialState(), [agent("a", "blocked", 1), agent("b", "blocked", 2)], 0);
  const first = ready(state, DEBOUNCE_MS);
  const retry = ready(first.state, DEBOUNCE_MS + INFLIGHT_MS);
  assert.equal(retry.scan.address, "a");
  state = finish(retry.state, first.scan, "late").state;
  assert.notEqual(state.inflight, null);
  assert.equal(ready(state, DEBOUNCE_MS + INFLIGHT_MS + 1).scan, null);
});

test("an agent that leaves the list is dropped from pending and cache", () => {
  let state = observe(initialState(), [agent("a", "blocked"), agent("b", "blocked", 1500)], 0);
  const run = ready(state, DEBOUNCE_MS);
  state = finish(run.state, run.scan, "text").state;
  state = observe(state, [], 1000);
  assert.equal(resultFor(state, "a"), null);
  assert.equal(ready(state, 5000).scan, null);
  state = observe(state, [agent("a", "blocked")], 6000);
  assert.equal(resultFor(state, "a"), null);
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

test("an in-flight scan wakes the view when it expires", () => {
  const state = observe(initialState(), [agent("a", "blocked")], 0);
  const run = ready(state, DEBOUNCE_MS);
  assert.equal(wakeDelay(run.state, DEBOUNCE_MS + 1000), INFLIGHT_MS - 1000);
  assert.equal(wakeDelay(run.state, DEBOUNCE_MS + INFLIGHT_MS), null);
});

test("an expired in-flight scan is queued again when the status is unchanged", () => {
  const state = observe(initialState(), [agent("a", "blocked")], 0);
  const first = ready(state, DEBOUNCE_MS);
  const again = ready(first.state, DEBOUNCE_MS + INFLIGHT_MS);
  assert.deepEqual([again.scan.address, again.scan.key], [first.scan.address, first.scan.key]);
});

test("an expired in-flight scan is not queued again after the status changed", () => {
  let state = observe(initialState(), [agent("a", "blocked")], 0);
  const first = ready(state, DEBOUNCE_MS);
  state = observe(first.state, [agent("a", "working", 2000)], DEBOUNCE_MS + 10);
  const later = ready(state, DEBOUNCE_MS + INFLIGHT_MS);
  assert.equal(later.scan, null);
});

test("the in-flight window covers a scan of two timed execs", () => {
  assert.ok(INFLIGHT_MS > 2 * SCAN_TIMEOUT_MS);
});
