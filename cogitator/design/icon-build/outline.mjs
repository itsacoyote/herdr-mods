// Usage: node outline.mjs
// Writes an outline copy of each committed solid Marker.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Horizontal scale for the numerals that would otherwise touch or crowd the border at 22 px.
const NARROW = { marker8: 0.82, marker13: 0.81, marker14: 0.96, marker16: 0.96 };

export function outlineOf(svg, name) {
  const solid = new RegExp(
    `^(.*<mask id="cgm-${name}" [^>]*>)` +
      `(<path [^>]*fill="#fff" stroke="#fff"[^>]*/>)` +
      `((?:<path [^>]*fill="#000"[^>]*/>)+)` +
      `(</mask>.*mask="url\\(#cgm-${name}\\)"/></svg>)$`,
  );
  const parts = /^marker\d+$/.test(name) && svg.match(solid);
  if (!parts) throw new Error(`${name} is not a solid Marker`);
  const [, head, hexagon, numerals, tail] = parts;

  let numeral = numerals.replaceAll('fill="#000"', 'fill="#fff"');
  const k = NARROW[name];
  if (k) numeral = `<g transform="matrix(${k} 0 0 1 ${Number((12 * (1 - k)).toFixed(3))} 0)">${numeral}</g>`;

  return `${head}${hexagon.replace('fill="#fff"', 'fill="none"')}${numeral}${tail}`.replaceAll(`cgm-${name}`, `cgm-${name}-outline`);
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const side = join(root, "mods", "cogitator-side", "icons", "glyph");
  const names = Array.from({ length: 16 }, (_, i) => `marker${i + 1}`);
  const glyphs = names.map((name) => [name, outlineOf(readFileSync(join(side, `${name}.svg`), "utf8"), name)]);
  for (const dir of [side, join(root, "design", "icons", "glyph")]) {
    for (const [name, svg] of glyphs) writeFileSync(join(dir, `${name}-outline.svg`), svg);
  }
  console.log(`Wrote ${glyphs.length} outline glyphs.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
