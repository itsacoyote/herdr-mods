# Icon build

Rebuilds the 34 fan-sheet glyphs (16 Class, Holy Terra, Sacred Mars, Markers I to XVI) from Purple Wyrm's icon sheet, and derives 16 outline Markers from them (50 glyphs in total). The sheet and the generated page are never committed.

## Get the sheet

Download `warhammer_40k_map_icons_6_0.svg` (3.6 MB) from
https://wyrmlog.wyrmworld.com/wp-content/uploads/2024/01/warhammer_40k_map_icons_6_0.svg
and keep it outside the repo, for example `$TMPDIR/wyrm/icons.svg`.

## Run it

1. `node build.mjs <sheet.svg> <out.html>` inlines the sheet into `extract.html` and writes the page outside the repo.
2. Open `<out.html>` in Chrome and click "Download cogitator-icons.json". The page shows a preview grid of all 34 sheet glyphs at 22 px, and an error with no download if it cannot find exactly the 16 Class labels, Terra, Mars and 16 Markers.
3. Save `window.ICON_DIGESTS` (read it in the browser console, `JSON.stringify(window.ICON_DIGESTS)`) as `digests.json`.
4. `node write.mjs <cogitator-icons.json> <digests.json>` checks every file's sha256 and byte length against the digests, writes nothing on any mismatch, then writes the glyphs to `mods/cogitator-side/icons/glyph/` and `design/icons/glyph/` (Markers also to `mods/cogitator-tabs/icons/glyph/`).

5. `node outline.mjs` writes `marker1-outline.svg` to `marker16-outline.svg` from the sidebar mod's solid Markers to `mods/cogitator-side/icons/glyph/` and `design/icons/glyph/`. Run it after `write.mjs` whenever a Marker changes. It needs no sheet.

Run again on the same sheet and the same bytes come out.

To rebuild `mods/cogitator-side/preview.svg` from the glyphs, run `node design/icon-build/preview.mjs`.

## What the page does

The conversion runs in the browser because it needs the browser's own geometry (`getComputedStyle`, `getScreenCTM`, `getBoundingClientRect`). Each icon is found on the sheet at its intrinsic size, then converted to a mask over a `currentColor` rect:

- Class: style C. The disc is grey (`#666`, 40% tint), the rim and symbols are white, with a 0.8 px (at 22 px) carved line around the symbols. There is no `clipPath`: everything outside the disc is knocked out with an even-odd path, then the rim is carved.
- Holy Terra and Sacred Mars: style B, a hollow disc with a ring and the emblem.
- Markers: a solid hexagon with the numeral cut out.
- Outline Markers (made by `outline.mjs`, not by the page): the hexagon unfilled with its border kept, the numeral white, and numerals VIII, XIII, XIV and XVI narrowed.

Output rules: `viewBox="0 0 24 24"`, one mask `cgm-<name>` using greys only, no `<text>`, `clipPath`, filter, `style`, `class` or `href`; numbers rounded to 3 decimals, except the matrix scale terms, which keep 5 so large sheet coordinates stay in place.

## The XIII Marker

The sheet has five `<text>` elements under the icons layer, all "XIII". The Marker XIII on the sheet turned out to draw its numeral as shapes (a hexagon plus four numeral paths, like the other Markers), so it converts like the rest and no fallback was needed. The page ignores `<text>` entirely, and its guard rejects any glyph containing `<text`.
