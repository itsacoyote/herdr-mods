// Usage: node build.mjs <sheet.svg> <out.html>
// Inlines the fan sheet into extract.html so the page can measure it. Write the output outside the repo.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [sheetPath, outPath] = process.argv.slice(2);
if (!sheetPath || !outPath) {
  console.error("Usage: node build.mjs <sheet.svg> <out.html>");
  process.exit(2);
}
const template = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "extract.html"), "utf8");
const sheet = readFileSync(sheetPath, "utf8").replace(/^\s*<\?xml[^>]*\?>\s*(<!--[\s\S]*?-->\s*)?/, "");
if (!sheet.trimStart().startsWith("<svg")) {
  console.error("The sheet does not start with an <svg> element.");
  process.exit(1);
}
const marker = "{{SHEET}}";
if (template.split(marker).length !== 2) {
  console.error(`extract.html must contain ${marker} exactly once.`);
  process.exit(1);
}
const [before, after] = template.split(marker);
writeFileSync(outPath, before + sheet + after);
console.log(outPath);
