// Usage: node write.mjs <cogitator-icons.json> <digests.json>
// Checks every file against the digests the extraction page computed, then writes the glyphs.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CLASS = ["forgeworld", "sororitas", "hiveworld", "warworld", "deathworld", "feral", "civilised", "hubfortress", "feudal", "cardinal", "research", "admechknight", "shrine", "imperialknight", "necrontombworld", "hellforge"];
const MARKERS = Array.from({ length: 16 }, (_, i) => `marker${i + 1}`);
export const EXPECTED = [...CLASS, "holyterra", "sacredmars", ...MARKERS].map((n) => `${n}.svg`);

export function checkFiles(files, digests, expected = EXPECTED) {
  const problems = [];
  for (const name of Object.keys(files)) if (!expected.includes(name)) problems.push(`unexpected file ${name}`);
  for (const name of expected) {
    if (!(name in files)) { problems.push(`missing file ${name}`); continue; }
    const digest = digests[name];
    if (!digest) { problems.push(`no digest for ${name}`); continue; }
    const bytes = Buffer.from(files[name], "utf8");
    if (bytes.length !== digest.bytes) problems.push(`${name}: ${bytes.length} bytes, page says ${digest.bytes}`);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (sha256 !== digest.sha256) problems.push(`${name}: sha256 differs from the page's`);
  }
  return problems;
}

function main([jsonPath, digestPath]) {
  if (!jsonPath || !digestPath) {
    console.error("Usage: node write.mjs <cogitator-icons.json> <digests.json>");
    return 2;
  }
  const files = JSON.parse(readFileSync(jsonPath, "utf8"));
  const digests = JSON.parse(readFileSync(digestPath, "utf8"));
  const problems = checkFiles(files, digests);
  if (problems.length) {
    console.error(`Nothing written:\n  ${problems.join("\n  ")}`);
    return 1;
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const dirs = (name) => [
    join(root, "mods", "cogitator-side", "icons", "glyph"),
    join(root, "design", "icons", "glyph"),
    ...(/^marker\d+\.svg$/.test(name) ? [join(root, "mods", "cogitator-tabs", "icons", "glyph")] : []),
  ];
  for (const name of EXPECTED) {
    for (const dir of dirs(name)) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, name), files[name]);
    }
  }
  console.log(`Wrote ${EXPECTED.length} glyphs.`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
