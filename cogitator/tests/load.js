// Test harness: resolves the mod's "herdr", "gpui-kit" and "gpui-base" imports to stubs, then mounts a main.js.
// A test file must import this before any mod; it re-exports `mock` and `storage` because the bare specifiers
// only resolve once the hook below is registered.
import { registerHooks } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve } from "node:path";

const stub = (name) => new URL(`./stubs/${name}.js`, import.meta.url).href;
const STUBS = { herdr: stub("herdr"), "gpui-kit": stub("gpui"), "gpui-base": stub("gpui") };
registerHooks({
  resolve: (specifier, context, next) =>
    STUBS[specifier] ? { url: STUBS[specifier], shortCircuit: true } : next(specifier, context),
});

export const { mock } = await import(STUBS.herdr);
export const { storage } = await import(stub("storage"));

const root = fileURLToPath(new URL("..", import.meta.url));

// The fake cx has no `timer`, so a mod that calls cx.timer throws.
const makeCx = () => {
  const cx = {
    notified: 0,
    notify() { cx.notified++; },
    spawn: (fn) => fn(cx),
  };
  return cx;
};

// modPath is relative to the item folder, e.g. "mods/cogitator-side/main.js".
export const mount = async (modPath, props = {}) => {
  const cx = makeCx();
  const { default: Mod } = await import(pathToFileURL(resolve(root, modPath)).href);
  const view = new Mod();
  view.init?.(props, cx);
  const render = () => {
    mock.clicks = {};
    mock.tooltips = {};
    mock.labels = {};
    mock.texts = [];
    mock.svgs = [];
    mock.svgBoxes = [];
    mock.els = [];
    mock.scrollX = [];
    mock.tracked = {};
    mock.maxWidths = [];
    mock.scrolls = [];
    mock.hovers = {};
    mock.roles = {};
    mock.selected = {};
    mock.positions = {};
    return view.render(cx);
  };
  const click = (id) => {
    if (!mock.clicks[id]) throw new Error(`no click handler for id "${id}"; have: ${Object.keys(mock.clicks).join(", ") || "none"}`);
    return mock.clicks[id]();
  };
  const text = () => mock.texts.join("\n");
  return { view, cx, render, click, text };
};

// Queries over the elements the stub recorded during the last render.
export const byId = (id) => mock.els.find((e) => e.calls.id?.[0] === id);
export const byText = (text) => mock.els.find((e) => e.calls.child?.[0] === text);
export const parentOf = (el) => mock.els.find((e) => e.kids.includes(el));
