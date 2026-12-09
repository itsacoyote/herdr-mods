import { test } from "node:test";
import assert from "node:assert/strict";
import { mount, mock, storage } from "./load.js";

test("mount renders a view and records a click's run call", async () => {
  mock.reset();
  const { render, click, text } = await mount("tests/fixtures/clickable.js");
  render();
  assert.match(text(), /hello row/);
  click("row-1");
  assert.deepEqual(mock.runCalls, [["focus", { address: "t1" }]]);
  assert.equal(mock.tooltips["row-1"], "Focus t1");
  assert.throws(() => click("missing"), /no click handler/);
});

test("unlisted builders such as frames and tooltip still chain", async () => {
  mock.reset();
  const { render, text } = await mount("tests/fixtures/clickable.js");
  assert.doesNotThrow(() => render());
  assert.match(text(), /blink/);
  assert.equal(mock.labels.blink, "x");
});

test("the storage stub counts writes", () => {
  storage.clear();
  storage.setItem("a", "1");
  storage.setItem("a", "2");
  storage.removeItem("a");
  assert.equal(storage.getItem("a"), null);
  assert.equal(storage.writes, 3);
});

test("a mod that uses cx.timer fails loudly", async () => {
  mock.reset();
  const { render } = await mount("tests/fixtures/uses-timer.js");
  assert.throws(() => render(), TypeError);
});

test("child() and children() reject null and undefined like the real API", async () => {
  const { div } = await import("./stubs/gpui.js");
  assert.throws(() => div().child(null), TypeError);
  assert.throws(() => div().child(undefined), TypeError);
  assert.throws(() => div().children([div(), null]), TypeError);
  assert.throws(() => div().children([[div(), undefined]]), TypeError);
  assert.throws(() => div().children([[div()]]), TypeError);
  assert.throws(() => div().children(div()), TypeError);
  assert.throws(() => div().children(null), TypeError);
  assert.throws(() => div().child([div()]), TypeError);
  assert.doesNotThrow(() => div().child("a").child(0).child(false).children([div(), "b"]));
});

test("when() throws if its callback does not return the element", async () => {
  const { div } = await import("./stubs/gpui.js");
  assert.throws(() => div().when(true, (el) => { el.bg("x"); }), TypeError);
  assert.doesNotThrow(() => div().when(true, (el) => el.bg("x")));
  assert.doesNotThrow(() => div().when(false, () => undefined));
});
