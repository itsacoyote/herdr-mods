import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { visibleEvery } from "../mods/cozy-office/guard.js";

const setup = () => {
  const tasks = [];
  let cxCount = 0;
  const makeCx = (name) => ({
    name,
    timer: {
      every(ms, callback) {
        const task = {
          ms,
          callback,
          createdBy: name,
          cancelled: false,
          cancel() {
            this.cancelled = true;
          },
        };
        tasks.push(task);
        return task;
      },
    },
  });
  const fire = (task) => task.callback(makeCx(`tick-${++cxCount}`));
  const live = () => tasks.filter((task) => !task.cancelled);
  return { tasks, makeCx, fire, live };
};

test("runs fn on each tick while visible", () => {
  const { makeCx, fire, tasks } = setup();
  const calls = [];
  visibleEvery(makeCx("root"), 500, (cx) => calls.push(cx.name), () => true);
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].ms, 500);
  fire(tasks[0]);
  fire(tasks[0]);
  assert.deepEqual(calls, ["tick-1", "tick-2"]);
});

test("does not run fn on a tick while hidden", () => {
  const { makeCx, fire, tasks } = setup();
  let calls = 0;
  visibleEvery(makeCx("root"), 500, () => calls++, () => false);
  fire(tasks[0]);
  assert.equal(calls, 0);
});

test("replaces the fast timer with one watcher while hidden", () => {
  const { makeCx, fire, tasks, live } = setup();
  visibleEvery(makeCx("root"), 500, () => {}, () => false, { watchMs: 1500 });
  fire(tasks[0]);
  assert.equal(tasks[0].cancelled, true);
  assert.equal(live().length, 1);
  assert.equal(live()[0].ms, 1500);
  fire(live()[0]);
  fire(live()[0]);
  assert.equal(live().length, 1);
});

test("uses a 2000 ms watcher by default", () => {
  const { makeCx, fire, tasks } = setup();
  visibleEvery(makeCx("root"), 500, () => {}, () => false);
  fire(tasks[0]);
  assert.equal(tasks[1].ms, 2000);
});

test("re-arms the fast timer and runs fn once when the watcher sees visible", () => {
  const { makeCx, fire, tasks, live } = setup();
  let visible = false;
  let calls = 0;
  visibleEvery(makeCx("root"), 500, () => calls++, () => visible);
  fire(tasks[0]);
  const watcher = live()[0];
  fire(watcher);
  assert.equal(calls, 0);
  visible = true;
  fire(watcher);
  assert.equal(calls, 1);
  assert.equal(watcher.cancelled, true);
  assert.equal(live().length, 1);
  assert.equal(live()[0].ms, 500);
});

test("cancel stops whichever timer is live", () => {
  const first = setup();
  const fastHandle = visibleEvery(first.makeCx("root"), 500, () => {}, () => true);
  fastHandle.cancel();
  assert.equal(first.live().length, 0);

  const second = setup();
  const watchHandle = visibleEvery(second.makeCx("root"), 500, () => {}, () => false);
  second.fire(second.tasks[0]);
  assert.equal(second.live().length, 1);
  watchHandle.cancel();
  assert.equal(second.live().length, 0);
});

test("onResume is called once, before fn, on the first tick after the watcher sees visible", () => {
  const { makeCx, fire, tasks, live } = setup();
  let visible = false;
  const order = [];
  visibleEvery(
    makeCx("root"),
    500,
    (cx) => order.push(`fn:${cx.name}`),
    () => visible,
    { onResume: (cx) => order.push(`resume:${cx.name}`) },
  );
  fire(tasks[0]);
  const watcher = live()[0];
  fire(watcher);
  assert.deepEqual(order, []);
  visible = true;
  fire(watcher);
  assert.deepEqual(order, ["resume:tick-3", "fn:tick-3"]);
  fire(live()[0]);
  assert.deepEqual(order, ["resume:tick-3", "fn:tick-3", "fn:tick-4"]);
});

test("uses the tick's own cx to re-arm, never the cx it was created with", () => {
  const { makeCx, fire, tasks, live } = setup();
  let visible = false;
  visibleEvery(makeCx("root"), 500, () => {}, () => visible);
  assert.equal(tasks[0].createdBy, "root");
  fire(tasks[0]);
  const watcher = live()[0];
  assert.equal(watcher.createdBy, "tick-1");
  visible = true;
  fire(watcher);
  const rearmed = live()[0];
  assert.equal(rearmed.createdBy, "tick-2");
});

test("the three guard.js copies are byte-identical", () => {
  const read = (mod) => readFileSync(new URL(`../mods/${mod}/guard.js`, import.meta.url));
  const original = read("cozy-office");
  assert.ok(read("cozy-rail").equals(original));
  assert.ok(read("cozy-tabs").equals(original));
});
