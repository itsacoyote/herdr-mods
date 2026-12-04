import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const recipe = readFileSync(fileURLToPath(new URL("../RECIPE.md", import.meta.url)), "utf8");

test("RECIPE names the upstream repo and commit", () => {
  assert.ok(recipe.includes("https://github.com/lcalmsky/herdr-cozy-office"));
  assert.ok(recipe.includes("672293e5282444623a756ce6b583f86f7eee7854"));
});

test("RECIPE has the six recipe sections in order", () => {
  const headings = [...recipe.matchAll(/^#{1,2} (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(headings, ["Cozy Office", "What you see", "How it behaves", "Built from", "Watch out", "Done when"]);
});
