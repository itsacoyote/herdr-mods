# Cogitator: herdr theme handoff

A dark-only theme for **herdr**, the app that runs several AI coding agents at once in workspaces ("spaces"), tabs and panes. The look is a grimdark, far-future Imperial "cogitator" terminal: green phosphor, scanlines, engraved rules, one-colour icons. It must stay calm and readable for long sessions, so the atmosphere lives in the chrome and never in the terminals.

This folder is the complete design. Build from it; don't redesign it. If herdr's theming system can't express something here, keep the intent (the rules below) and note the compromise.

## What's in here

| Path | What it is |
|---|---|
| `HANDOFF.md` | This brief. Read it first. |
| `tokens.json` | Every colour, font, size, effect and status mapping as data. Source of truth for values. |
| `cogitator.css` | Framework-agnostic reference CSS built from the tokens: surfaces, sidebar, rail, tabs, status classes, cursor blink, alert box. Port it to whatever herdr uses. |
| `fonts/` | Cinzel 500/600, Share Tech Mono 400, JetBrains Mono 400/600 as woff2, with their SIL OFL 1.1 licences. Bundle locally; don't load from Google at runtime. |
| `icons/glyph/` | 50 glyphs, 24×24: 16 Class icons, Holy Terra, Sacred Mars, Markers I to XVI and their 16 outline versions. Chrome draws them at 22 px (spaces, agents, rail) or 16 px (tabs). |
| `icons/CREDITS.md` | Source, author and terms of the icon sheet. |
| `icon-build/` | The tools that make the glyphs and the layout preview. Read `icon-build/README.md`. |
| `icons/ui/` | Status glyphs, rail corner marks, alert triangle, plus, chevrons, cog mark, ornament rule. Stroke or fill `currentColor`. |
| `reference/png/` | @2x screenshots of each board, rendered in Chrome. What it should look like. |
| `reference/html/` | Standalone HTML for each board (fonts load from `../../fonts`). Open in a browser; read the markup for exact styles. |

## Non-negotiable rules

1. **Chrome is greens only, plus one amber.** Amber (`#e8a93a`) means "this agent needs the user" and is used for nothing else.
2. **Status never relies on colour alone.** The wide sidebar shows glyph + word. The rail shows a corner mark (or its absence for standby). Tabs show the glyph and carry the status in their accessible name.
3. **Scanlines and glow are for chrome only:** sidebar, rail and tab bar. Terminal panes have a solid `#0a0f0a` background with no scanlines, wash or text glow.
4. **Contrast:** every chrome text colour is at least 4.5:1 on every chrome fill (the lowest pair is dim on selected, at 5.2:1). Don't introduce new text colours without checking.
5. **Calm:** the only motion is the WORKING cursor blink (1.06 s, hard steps), and it stops under `prefers-reduced-motion`.

## Palette

| Role | Hex | Used for |
|---|---|---|
| background | `#0a0f0a` | window + terminal ground |
| chrome | `#0c150e` | sidebar, rail, tab bar |
| raised | `#142318` | active space row, hover, hover card |
| selected | `#1a2e1f` | selected agent row, active tab |
| border | `#2a4730` | 1 px lines, rules, frames (never text) |
| text | `#9fe8a0` | names, primary chrome text |
| bright | `#c8f7c4` | wordmark, active tab, working agent |
| accent | `#7ef07a` | WORKING, cursor, active-tab bottom line, focused pane edge, selection brackets |
| muted | `#7fbd83` | labels, inactive tabs, DONE |
| dim | `#70a874` | STANDBY, idle agents |
| amber | `#e8a93a` | needs the user, only |

Terminal ANSI colours (red `#e0705c`, green `#5fd35f`, yellow `#d8c35a`, blue `#5fa8c8`, magenta `#c98ad8`, cyan `#5fc8b8`, bright black `#679a6a`, plus brights and selection) are in `tokens.json → color.terminal`. Turn off font ligatures in terminals so `->` and `=>` stay literal.

## Type

- **UI:** Share Tech Mono, tracked out. Space names 14 px / 2 px tracking; agent names 14 / 1.5; status words 12 / 1; section labels 11 / 3; tab names and tab numbers 11 px.
- **Display:** Cinzel 600, for the HERDR wordmark (19 px, 6 px tracking) and headings only.
- **Terminal:** JetBrains Mono 13 / 20.

## Effects

- **Scanlines:** repeat every 3 px: a 2 px clear gap, then a 1 px `#000000` line at **25%** opacity (acceptable range 15–35%; worth making a user setting). CSS: `repeating-linear-gradient(to bottom, rgba(0,0,0,0) 0 2px, rgba(0,0,0,.25) 2px 3px)`. Keep it at 3 CSS px on high-DPI screens; don't snap to device pixels.
- **Wash:** under the scanlines, `radial-gradient(130% 50% at 0 0, rgba(126,240,122,.05), transparent 70%)`.
- **Text glow (chrome only, toggleable):** `text-shadow: 0 0 6px color-mix(in srgb, currentColor 38%, transparent)`. It sits behind the letters and must not blur their edges. If it does in herdr's renderer, drop it.
- **Icon glow:** `filter: drop-shadow(0 0 2px color-mix(in srgb, currentColor 40%, transparent))`.

## Status mapping

| herdr state | Shown as | Glyph | Icon + name colour | Word colour | Rail mark |
|---|---|---|---|---|---|
| working | WORKING | ▌ 6×12 block, blinking | bright | accent | ▌ 3×7, blinking |
| blocked | ORDERS | ! | amber | amber | ! amber |
| done | DONE | ✓ | text | muted | ✓ |
| idle | STANDBY | · 2×2 square | dim | dim | none (absence is the signal) |

The glyphs are drawn as small SVGs in `icons/ui/` rather than font characters, because the UI font may not have ▌ or ✓.

## Layout

### Wide sidebar (240 px, full height)
See `reference/png/02-wide-sidebar.png`. From top to bottom:

1. **Header (52 px):** cog mark (`icons/ui/cog-mark.svg`, muted), the wordmark HERDR, and below it "COGITATOR · M.42" (10 px, muted). A 28×28 + button with a 1 px border sits on the right.
2. A double 1 px rule, inset 10 px.
3. **Section row (40 px):** a boxed "SPACES" label, a 1 px rule, then the count ("03").
4. **Space row (32 px):** space icon 22 px, then the name in caps, then the agent count ("04", or "—" for none). The active space gets the `raised` fill.
5. **Agent row (30 px, indent 34):**
   - A 1 px tree line at x = 21 links the agent to its space, with a horizontal tick at mid-row; on the last agent the vertical line stops at mid-row.
   - Then the Marker (22 px), tinted with the status tone, the name, a dotted leader (`#3f6d46`), and the status glyph + word.
   - The selected agent gets the `selected` fill plus four 5 px accent corner brackets.
   - **Helper row** (an agent started by the agent above it with `hc run`): the same row with an outline Marker. It is indented 24 px per level (58, then 82), with its tree line 24 px further right per level (x = 45, then 69). Levels deeper than two use the second level. A level's vertical line runs on while a later row of that level follows. The leader and the status word show only from 240 px, not 200 px; the status glyph always shows.
6. **Alert box:** only while at least one agent is blocked. Amber 1 px border, triangle + "AWAITING ORDERS", and a body line naming the agent, space and tab (`TAB 2 · BUILD`; `TAB 2` for a tab with no name of its own). If several are blocked, list them or count them. It sits just above the footer.
7. A double rule.
8. **Footer (36 px):** "2 WORKING · 1 ORDERS" (the ORDERS part in amber) and a collapse-to-rail button.

### Rail (44 px)
See `03-rail.png`.

- **Header (52 px):** a cog button that expands back to the wide sidebar.
- **Per space:** the space icon in a 32 px cell, then that space's agents in 44×30 cells, each Marker centred at 22 px. A helper is a cell of the same size under its parent, with an outline Marker.
- **Corner marks:** placed at (31, 1) with a 1 px `chrome` halo behind them.
- **Separators:** a small ornament rule between spaces.
- **Hover card:** appears to the right of the cell, in `raised` with a 1 px border and an arrow pointing at the cell. It shows name + status, then "SPACE · TAB 2 · TAB NAME" (`TAB 2` alone for a tab with no name of its own; the alert box names the tab the same way), and is framed with 4 px amber corner brackets when the agent is blocked. A helper's card also names its parent ("HELPER OF NAME"), and a helper row in the wide sidebar has the same card.

### Tab bar (30 px, across the top of the work area)
See `04-tab-bar.png`.

- **Tabs:** Padding is 0 20 0 14 with a 2 px gap between tabs, and the top-right corner is cut off at 9 px (`clip-path`). Each tab draws its Marker (16 px; 17 and above shows the number as 11 px text), then its name in capitals (11 px, cut at 20 characters with `…`), then its status glyph. The name is the tab's own name, else its first agent's name, else the title or program of its first terminal pane (the same rule as the sidebar rows). A tab whose name is cut shows the full name as a tooltip. The accessible label is "N, Name, status" (the number, the name, the status).
- **Active tab:** `selected` fill, bright Marker and name, and a 2 px line at the bottom, full width, in accent (amber if that tab is blocked).
- **Inactive tabs:** muted Marker and name; hover gives the `raised` fill and `text` colour. A tab that needs the user keeps its amber Marker and name even when inactive.
- **Right end:** a + button (30×30), then, pushed to the far right, the space name with a small ornament rule (11 px, 3 px tracking).

### Terminal panes
See `01-full-window.png`.

- Solid background, padding 9 px 14 px, and a 1 px `border` divider between panes.
- The focused pane gets a 2 px accent line along its top edge.
- No chrome effects of any kind inside panes.

## Icons

**Style.** All glyphs are one colour, tinted by setting it. They come from the fan-made "Warhammer 40k Map Icons 6.0" sheet by Purple Wyrm / TheMightyGoatMan, which is free to use, distribute and share. The glyphs are one-tint conversions of that sheet, and unofficial fan work. See `icons/CREDITS.md`.
- **Class icons (16):** style C. A dim disc (40% tint) with a full-tint rim and symbols, a 0.8 px carved line around the symbols, and everything outside the disc knocked out.
- **Holy Terra and Sacred Mars:** style B, a hollow disc with a ring and the emblem.
- **Markers I to XVI:** a solid hexagon with the numeral cut out.
- **Outline Markers (`markerN-outline`):** for helpers. The same hexagon as a thin border with a transparent middle, and the numeral solid. Numerals VIII, XIII, XIV and XVI are narrowed so they do not crowd the border.

**How the files work.**
- Each SVG is a luminance mask (white = solid, black = carved, grey = partial tint) over a `rect` filled with `currentColor`, in a 24×24 view box.
- **Inline:** set CSS `color` to tint. Ids are per file (`cgm-marker3`), so give them a unique suffix when the same icon is inlined more than once on a page; duplicate ids would make every copy take the first one's colour.
- **As a CSS mask:** `mask-image: url(glyph/marker3.svg); background-color: <tint>`.
- The files are built, not drawn by hand. `icon-build/README.md` says how to rebuild them. `icon-build/preview.mjs` rebuilds the layout preview from them.

**Sizes.**
- Space icons, agent Markers and rail cells: 22 px.
- Tab Markers: 16 px.

**The set.**
- **Class:** forgeworld, sororitas, hiveworld, warworld, deathworld, feral, civilised, hubfortress, feudal, cardinal, research, admechknight, shrine, imperialknight, necrontombworld, hellforge.
- **Home folders:** holyterra, sacredmars.
- **Markers:** marker1 to marker16, and marker1-outline to marker16-outline. Position 17 and above has no glyph: the number is drawn as text in the same cell, in the UI font (11 px in tabs).

**Assigning icons.**
- A space takes one of the 16 Class icons, in a least-used rotation. The choice is saved per space. Old saved agent choices are ignored and dropped the next time the choices are saved.
- A local space whose first terminal is in the home folder shows Holy Terra. If it is in `<home>/github` it shows Sacred Mars. The first terminal is the first terminal pane of the tab with the lowest position. The match is exact. It is worked out on every render and never saved. A space on another machine always uses the rotation.
- An agent shows the Marker of its tab's position, tinted with its status tone (amber when blocked). A helper shows the outline version; without a pane of its own it takes its parent's tab position. An unknown position leaves the cell empty.

## Accessibility

- Rows, rail cells and tabs are real buttons or links. Give each an accessible name so the status is spoken and not only coloured: agents "name, status, tab N" (with ", focused" when focused), helpers "name, status, helper of parent, tab N", tabs "N, Name, status". The alert box uses `role="status"`.
- Icon-only buttons (+, collapse, expand) need labels.
- Decorative glyphs, rules and brackets are hidden from assistive tech.

## Open points for the builder

- herdr's real theming mechanism decides how much of `cogitator.css` carries over as-is. The values in `tokens.json` are what must survive.
- The design shows a desktop window. If you're theming herdr's terminal (TUI) build instead:
  - Use the ANSI palette and status mapping.
  - Use text glyphs for status, keeping the words.
  - Drop scanlines, glow, chamfers and the SVG icons.
- The mock content (space names FORGE-API, HIVE-WEB, ARCHIVE; agents CLAUDE, CODEX, AMP, GEMINI; the Rust code and git diff) is placeholder.
