import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const recipe = readFileSync(fileURLToPath(new URL("../RECIPE.md", import.meta.url)), "utf8");

test("the recipe has the six headings in order", () => {
  const headings = [...recipe.matchAll(/^#{1,2} (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(headings, ["Cogitator", "What you see", "How it behaves", "Built from", "Watch out", "Done when"]);
});
