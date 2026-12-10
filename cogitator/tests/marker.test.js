import { test } from "node:test";
import assert from "node:assert/strict";
import { MARKER_COUNT, markerOf } from "../mods/cogitator-side/marker.js";

test("markerOf maps positions 1 to 16 to marker files", () => {
  assert.equal(MARKER_COUNT, 16);
  for (let n = 1; n <= 16; n++) assert.deepEqual(markerOf(n), { file: `marker${n}` });
});

test("markerOf shows positions above 16 as text", () => {
  assert.deepEqual(markerOf(17), { text: "17" });
  assert.deepEqual(markerOf(120), { text: "120" });
});

test("markerOf returns null for missing, zero, negative and non-integer positions", () => {
  for (const bad of [undefined, null, 0, -1, 1.5, NaN, Infinity, "3", "", {}, []]) assert.equal(markerOf(bad), null, String(bad));
});
