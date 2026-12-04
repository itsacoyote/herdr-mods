import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldReopenPip } from "../mods/cozy-office/pipgrace.js";

const ALIVE = 1500;
const WATCH = 2000;
const base = { beatAt: 0, openedAt: 0, resumedAt: 0, now: 100000, aliveMs: ALIVE, watchMs: WATCH };

test("the strip does not reopen the PiP within the grace window after resuming", () => {
  const resumedAt = 100000;
  assert.equal(shouldReopenPip({ ...base, resumedAt, now: resumedAt + ALIVE + WATCH - 1 }), false);
});

test("the strip reopens the PiP when the beat is stale after the grace window", () => {
  const resumedAt = 100000;
  const now = resumedAt + ALIVE + WATCH;
  assert.equal(shouldReopenPip({ ...base, resumedAt, beatAt: now - ALIVE - WATCH - 1, openedAt: 0, now }), true);
});

test("the strip does not reopen the PiP while the beat is fresh", () => {
  assert.equal(shouldReopenPip({ ...base, beatAt: base.now - ALIVE + 1 }), false);
});

test("the strip does not reopen a PiP opened less than aliveMs ago that has not beaten yet", () => {
  assert.equal(shouldReopenPip({ ...base, openedAt: base.now - ALIVE + 1, beatAt: 0 }), false);
});

test("the strip does not reopen the PiP while its beat is younger than aliveMs + watchMs", () => {
  assert.equal(shouldReopenPip({ ...base, beatAt: base.now - ALIVE - 1, openedAt: 0 }), false);
  assert.equal(shouldReopenPip({ ...base, beatAt: base.now - ALIVE - WATCH, openedAt: 0 }), false);
});

test("the strip reopens the PiP when neither a beat nor an open is recent", () => {
  assert.equal(shouldReopenPip({ ...base, beatAt: base.now - ALIVE - WATCH - 1, openedAt: base.now - ALIVE - 5 }), true);
});
