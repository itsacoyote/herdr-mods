// Stand-in for gpui-kit and gpui-base. Every builder method chains; the few that matter to tests also record.
import { mock } from "./herdr.js";

const collectText = (x) => {
  if (typeof x === "string" || typeof x === "number") mock.texts.push(String(x));
  else if (Array.isArray(x)) x.forEach(collectText);
};

// Every element also logs its last call per method (calls) and the elements added as children
// (kids), so a test can find an element by what it was given and read back its sizes.
export const META = Symbol("meta");
const kidsOf = (x) => (Array.isArray(x) ? x.flatMap(kidsOf) : x?.[META] ? [x[META]] : []);

// gpui-kit.d.ts types child()/children() items as Element | Entity | string | number | boolean.
const checkKid = (x) => {
  if (x == null) throw new TypeError(`child()/children() got ${x}`);
  if (Array.isArray(x)) throw new TypeError("child()/children() items cannot be arrays");
};
const checkChild = (x) => {
  if (Array.isArray(x)) throw new TypeError("child() takes one item, not an array");
  checkKid(x);
};
const checkChildren = (x) => {
  if (x == null || typeof x[Symbol.iterator] !== "function") throw new TypeError("children() takes an iterable");
  for (const item of x) checkKid(item);
};

const element = (box = {}) => {
  box.calls = {};
  box.kids = [];
  mock.els.push(box);
  const state = { id: null, click: null };
  const attach = () => { if (state.id != null && state.click) mock.clicks[state.id] = state.click; };
  const record = {
    id(x) { state.id = x; attach(); },
    on_click(fn) { state.click = fn; attach(); },
    tooltip(t) { if (state.id != null) mock.tooltips[state.id] = t; },
    accessibility_label(t) { if (state.id != null) mock.labels[state.id] = t; },
    role(r) { if (state.id != null) mock.roles[state.id] = r; },
    aria_selected(v) { if (state.id != null) mock.selected[state.id] = v; },
    set_position(i, n) { if (state.id != null) mock.positions[state.id] = [i, n]; },
    overflow_x_scroll() { if (state.id != null) mock.scrollX.push(state.id); },
    track_scroll(handle) { if (state.id != null) mock.tracked[state.id] = handle; },
    max_w(v) { mock.maxWidths.push(v); },
    overflow_y_scroll() { if (state.id != null) mock.scrolls.push(state.id); },
    hover(fn) {
      if (state.id == null) return;
      const calls = [];
      const recorder = new Proxy({}, { get: (_t, key) => (...args) => { calls.push([key, ...args]); return recorder; } });
      fn(recorder);
      mock.hovers[state.id] = calls;
    },
    w(v) { box.w = v; },
    h(v) { box.h = v; },
    size(v) { box.w = box.h = v; },
    child(x) { checkChild(x); box.kids.push(...kidsOf(x)); collectText(x); },
    children(x) { checkChildren(x); box.kids.push(...kidsOf(x)); collectText(x); },
    frames(list) { collectText(list); },
    bg(color) { mock.fills.push(color); },
    text_color(color) { mock.textColors.push(color); },
    on_size_change(fn) { mock.onSize = fn; },
    when(cond, fn) {
      if (cond && fn(proxy) !== proxy) throw new TypeError("when() callback must return its element");
    },
  };
  const proxy = new Proxy(function () {}, {
    get: (_target, key) => {
      if (key === META) return box;
      if (key === Symbol.toPrimitive) return () => "";
      // A thenable proxy would hang `await`.
      if (key === "then" || typeof key === "symbol") return undefined;
      return (...args) => { box.calls[key] = args; record[key]?.(...args); return proxy; };
    },
  });
  return proxy;
};

export class View {}
export const div = () => element();
export const svg = (path) => {
  mock.svgs.push(path);
  const box = { path };
  mock.svgBoxes.push(box);
  return element(box);
};
export const image = () => element();
export const h_flex = () => element();
export const v_flex = () => element();

export const ScrollHandle = { new: () => ({ scroll_to_item(index) { mock.scrollTo.push(index); } }) };
