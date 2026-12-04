import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const source = readFileSync(new URL("../mods/cozy-tabs/main.js", import.meta.url), "utf8");
let mod;

// main.js imports Herdr's bare modules; only `View` is needed to load the class.
before(async () => {
  const body = source.replace(/^import .*$/gm, "");
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "cozy-tabs-"));
  const file = join(dir, "main.mjs");
  writeFileSync(file, `class View {}\n${body}`);
  mod = await import(pathToFileURL(file).href);
});

const agent = (over = {}) => ({ tab: "t1", terminal: "x", cwd: "/work/api", title: "fix login bug", program: { agent: true, name: "claude" }, ...over });
const shell = (over = {}) => ({ tab: "t1", terminal: "y", cwd: "/work/web/", program: { name: "zsh" }, ...over });

test("an unnamed tab shows its agent session name", () => {
  assert.equal(mod.tabDisplayName({ id: "t1", name: "1", named: false }, [shell(), agent()], "space"), "fix login bug");
});

test("an unnamed tab without an agent shows its folder name", () => {
  assert.equal(mod.tabDisplayName({ id: "t1", name: "1", named: false }, [shell()], "space"), "web");
});

test("an unnamed tab with an agent that has no session name shows its folder name", () => {
  assert.equal(mod.tabDisplayName({ id: "t1", name: "1", named: false }, [agent({ title: "~/work/api" })], "space"), "api");
});

test("a named tab shows its own name", () => {
  assert.equal(mod.tabDisplayName({ id: "t1", name: "mine", named: true }, [agent()], "space"), "mine");
});

test("an unnamed tab with no pane falls back to the space name", () => {
  assert.equal(mod.tabDisplayName({ id: "t1", name: "1", named: false }, [], "space"), "space");
});

test("cozy-tabs never renames, execs or stores names", () => {
  assert.doesNotMatch(source, /tab\.rename|rev-parse|tab-names|timer\.every\(/);
});
