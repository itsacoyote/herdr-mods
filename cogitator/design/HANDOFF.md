# Cogitator: herdr theme handoff

A dark-only theme for **herdr**, the app that runs several AI coding agents at once in workspaces ("spaces"), tabs and panes. The look is a grimdark, far-future Imperial "cogitator" terminal: green phosphor, scanlines, engraved rules, solid emblem icons. It must stay calm and readable for long sessions, so the atmosphere lives in the chrome and never in the terminals.

This folder is the complete design. Build from it; don't redesign it. If herdr's theming system can't express something here, keep the intent (the rules below) and note the compromise.

## What's in here

| Path | What it is |
|---|---|
| `HANDOFF.md` | This brief. Read it first. |
| `tokens.json` | Every colour, font, size, effect and status mapping as data. Source of truth for values. |
| `cogitator.css` | Framework-agnostic reference CSS built from the tokens: surfaces, sidebar, rail, tabs, status classes, cursor blink, alert box. Port it to whatever herdr uses. |
| `fonts/` | Cinzel 500/600, Share Tech Mono 400, JetBrains Mono 400/600 as woff2, with their SIL OFL 1.1 licences. Bundle locally; don't load from Google at runtime. |
| `icons/glyph/` | 16 solid glyphs (8 units, 8 worlds), 24×24. These go in the chrome at 22 px. |
| `icons/emblem/` | The same 16 inside a ringed badge frame, 48×48. For large displays only. |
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
| accent | `#7ef07a` | WORKING, cursor, active-tab top line, focused pane edge, selection brackets |
| muted | `#7fbd83` | labels, inactive tabs, DONE |
| dim | `#70a874` | STANDBY, idle agents |
| amber | `#e8a93a` | needs the user, only |

Terminal ANSI colours (red `#e0705c`, green `#5fd35f`, yellow `#d8c35a`, blue `#5fa8c8`, magenta `#c98ad8`, cyan `#5fc8b8`, bright black `#679a6a`, plus brights and selection) are in `tokens.json → color.terminal`. Turn off font ligatures in terminals so `->` and `=>` stay literal.

## Type

- **UI:** Share Tech Mono, tracked out. Space names 14 px / 2 px tracking; agent names 14 / 1.5; status words 12 / 1; section labels 11 / 3; tabs 13 / 1.5.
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
4. **Space row (32 px):** world glyph 22 px, then the name in caps, then the agent count ("04", or "—" for none). The active space gets the `raised` fill.
5. **Agent row (30 px, indent 34):**
   - A 1 px tree line at x = 21 links the agent to its space, with a horizontal tick at mid-row; on the last agent the vertical line stops at mid-row.
   - Then the unit glyph (22 px), the name, a dotted leader (`#3f6d46`), and the status glyph + word.
   - The selected agent gets the `selected` fill plus four 5 px accent corner brackets.
6. **Alert box:** only while at least one agent is blocked. Amber 1 px border, triangle + "AWAITING ORDERS", and a body line naming the agent, space and tab. If several are blocked, list them or count them. It sits just above the footer.
7. A double rule.
8. **Footer (36 px):** "2 WORKING · 1 ORDERS" (the ORDERS part in amber) and a collapse-to-rail button.

### Rail (44 px)
See `03-rail.png`.

- **Header (52 px):** a cog button that expands back to the wide sidebar.
- **Per space:** the world glyph in a 32 px cell, then that space's units in 44×30 cells, each glyph centred at 22 px.
- **Corner marks:** placed at (31, 1) with a 1 px `chrome` halo behind them.
- **Separators:** a small ornament rule between spaces.
- **Hover card:** appears to the right of the cell, in `raised` with a 1 px border and an arrow pointing at the cell. It shows name + status, then "SPACE · TAB NAME", and is framed with 4 px amber corner brackets when the agent is blocked.

### Tab bar (30 px, across the top of the work area)
See `04-tab-bar.png`.

- **Tabs:** caps, 13 px. Padding is 0 20 0 14 with a 2 px gap between tabs, and the top-right corner is cut off at 9 px (`clip-path`). Each tab shows its name, then its status glyph.
- **Active tab:** `selected` fill, bright text, and a 2 px top line in accent (amber if that tab is blocked).
- **Inactive tabs:** muted text; hover gives the `raised` fill and `text` colour. A tab that needs the user stays amber even when inactive.
- **Right end:** a + button (30×30), then, pushed to the far right, the space name with a small ornament rule (11 px, 3 px tracking).

### Terminal panes
See `01-full-window.png`.

- Solid background, padding 9 px 14 px, and a 1 px `border` divider between panes.
- The focused pane gets a 2 px accent line along its top edge.
- No chrome effects of any kind inside panes.

## Icons

**Style.** Solid emblem glyphs with detail carved into the silhouette, lit from the top: the fill fades from 100% at the top to 60% at the bottom. Each icon is one colour and is tinted by setting it. All of them are original drawings: they don't copy any Games Workshop, Owlcat or other official artwork or insignia (no eagle, no skull-cog, no faction badges), and they should stay that way.

**How the files work.**
- Each SVG is a luminance mask (white = solid, black = carved, grey = partial tint) applied to a `rect` whose fill is a vertical `currentColor` gradient.
- **Inline:** set CSS `color` to tint. Ids are per file (`cgm-trooper`, `cgg-trooper`), so give them a unique suffix when the same icon is inlined more than once on a page; duplicate ids would make every copy take the first one's colour.
- **As a CSS mask:** `mask-image: url(glyph/trooper.svg); background-color: <tint>`. The alpha channel carries both the shape and the fade. This is usually the simplest route in an app.

**Sizes.**
- **Glyphs** (`icons/glyph/`): 22 px in the sidebar, rail and wherever a unit or world appears in chrome. They still read at 16 px.
- **Emblems** (`icons/emblem/`): the glyph clipped inside a double ring with 48 ticks and four compass points. Use them at about 64 px or larger: empty states, onboarding, hover or detail cards, an about screen. Don't shrink them into the sidebar.

**The set.**
- **Units:** trooper (flak helmet, goggles, rifle), marine (super-soldier: domed helm, huge shoulder pads), techpriest (hood, bionic eye, claw arm, cog), servoskull (floating skull-drone), commissar (peaked cap, greatcoat), inquisitor (wide-brimmed hat, flared collar), sister (battle sister: bob haircut, armour plates), brute (hulking, spiked club).
- **Worlds:** hive, forge, death, ice, ocean, desert, gasgiant, tomb.

**Assigning icons.** Not designed yet, so these are suggestions. Let the user choose a unit per agent and a world per space. As defaults:
- Map agent kinds to units in a fixed order: Claude Code → techpriest, Codex → inquisitor, Amp → servoskull, Gemini → sister, then cycle through the rest.
- Pick a space's world from a stable hash of the space name.
- An empty space shows only its world row.

## Accessibility

- Rows, rail cells and tabs are real buttons or links. Give each an accessible name like "Codex, orders", so the status is spoken and not only coloured. The alert box uses `role="status"`.
- Icon-only buttons (+, collapse, expand) need labels.
- Decorative glyphs, rules and brackets are hidden from assistive tech.

## Open points for the builder

- herdr's real theming mechanism decides how much of `cogitator.css` carries over as-is. The values in `tokens.json` are what must survive.
- The design shows a desktop window. If you're theming herdr's terminal (TUI) build instead:
  - Use the ANSI palette and status mapping.
  - Use text glyphs for status, keeping the words.
  - Drop scanlines, glow, chamfers and the SVG icons.
- The mock content (space names FORGE-API, HIVE-WEB, ARCHIVE; agents CLAUDE, CODEX, AMP, GEMINI; the Rust code and git diff) is placeholder.
