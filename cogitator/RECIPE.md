# Cogitator

A Herdr layout with a dark green "cogitator" terminal look from Warhammer 40,000. The window has a sidebar on the left and a tab bar and your panes on the right. Each space has a Class, Holy Terra or Sacred Mars icon, and each agent shows the number of its tab as a hexagon. An agent that another agent started with `hc run` (a helper) is listed under it, with an outline hexagon. The look is in the chrome (sidebar, tab bar). The terminals are not changed.

## What you see

- The whole window uses the `cogitator` theme. The interface font is Share Tech Mono. The window background is the theme's `chrome` color.
- Sidebar on the left, 240px wide at first, resizable, at least 44px. Above 160px it is the wide sidebar, from top to bottom:
  - A header with a cog picture, the word `HERDR` in Cinzel Bold, the line `COGITATOR · M.42` and a `+` button.
  - A double rule, then a row with the label `SPACES` and the number of spaces as two digits.
  - One row per space, in Herdr's order: a space icon, the space name in capitals, and the number of agents, helpers included, as two digits (a dash when there are none). The active space has the `raised` fill. A space on another machine also shows the machine name.
  - Under each space, one row per agent: a Marker (a hexagon with the number of the agent's tab, in the status color), the agent's name in capitals, a dashed line, a status mark and a status word. The focused agent has the `selected` fill and small corner brackets. Below 200px the dashed line and the status word are dropped so names keep room; the status mark stays.
  - Under an agent, one row per helper, before the next agent. It has tree lines, an outline Marker (hexagon border, the middle transparent, the number in the status color), the name, a status mark and, from 240px, the dashed line and the status word. A helper is indented 24px more than its parent; a helper of a helper gets one more step, and deeper levels stay at that second step.
  - With no spaces, the text `NO SIGNAL`.
  - An alert box titled `AWAITING ORDERS`, only while an agent is blocked. It lists up to 3 agents, helpers included, each as agent name, a dot, space name, then the tab as `TAB 2 · BUILD` (position, a dot, name). A tab with no name of its own shows only `TAB 2`; with no known position it shows `TAB BUILD`. With 4 or more it shows `<n> AGENTS AWAITING ORDERS`.
  - A double rule, then a footer with `<n> WORKING`, `<n> ORDERS` and a collapse button. Both counts include helpers.
- Status words: `WORKING`, `ORDERS` (blocked), `DONE`, `STANDBY` (idle). Agent rows show them short: `WKG`, `BLK`, `DNE`, `SBY`. Labels, tooltips, the footer and the alert box keep the full words. Blocked rows use the amber color. Amber is used for nothing else. The blinking cursor of a working agent uses the accent color. Each status mark is drawn at its own size, centred in a 10 by 14 cell.
- Below 160px the sidebar is a rail. It shows a cog in a 28px bordered button at the top with a double rule under it, then one space icon per space and one Marker per agent, with no text, and a small ornament rule between spaces. A helper is its own cell under its parent, with an outline Marker and no indent or tree lines. Only a Marker has a corner mark: a check for done, an orders mark for blocked, a small blinking cursor for working, none for idle. A space icon has no mark. An agent's tooltip shows name, status, space and the tab as `TAB 2 · BUILD`; a space icon's shows the space name and status. A helper's tooltip also shows `HELPER OF <parent>` after the status, and its row in the wide sidebar has the same tooltip.
- Tab bar, 30px tall with a 1px bottom border, above the panes. One tab per tab of the active space, then a `+` button. The space name sits at the right end, in capitals. When the tabs do not fit, the row scrolls sideways and the active tab is scrolled into view.
  - A tab shows a 16px Marker with its position number, then its name in capitals (cut at 20 characters with `…`), then the status glyph if it has an agent. From position 17 the number is shown as text in the same cell. The name is the tab's own name, else its first agent's name, else the title or program of its first terminal pane (the same rule as the sidebar rows). A tooltip with the full name shows only when the name is cut. The accessible label is `N, Name, status`. The name takes the same tone as the Marker.
  - The active tab has the `selected` fill and a 2px line at its bottom, full width, in the accent color (amber when blocked). A blocked tab keeps its amber Marker, active or not.
  - The active or hovered tab shows a small chamfer at its top right.
- The panes use Herdr's shipped pane header (`pane`). The focused pane has a 1px accent border.

## How it behaves

- Rows, rail cells, tabs and icon buttons are real buttons for a screen reader: each has a role and a label, and a selected state where it applies. The tabs form a tab list, and the alert box is a status region. The four icon buttons (new space, collapse, expand, new tab) show a tooltip and turn `raised` on hover, as do rows and cells that are not selected.
- Every row and tab answers to a click: a space row selects the space, an agent row focuses that agent's terminal, the row of a helper without a pane opens the helper in a pop-up over the tab (`terminal.peek`, which can keep it as a tab or close it), a tab selects the tab, the `+` in the header makes a new space and the `+` in the tab bar makes a new tab.
- The collapse button saves the current sidebar width and shrinks the sidebar to 44px. The cog in the rail restores the saved width, or 240px if none was saved. Dragging the sidebar edge below 160px also shows the rail.
- Each space gets one of 16 Class icons. A new space takes the icon that fewer spaces use, the lowest number first. After 16, icons repeat. The choice is stored and kept after a restart. Closing a space removes its entry, after two agreeing checks and only for a machine that is ready. Saved agent choices from older versions are ignored and dropped the next time the choices are saved.
- A local space whose first terminal is in the home folder shows Holy Terra. In `<home>/github` it shows Sacred Mars. The first terminal is the first terminal pane of the tab with the lowest position. The match is exact, is worked out on every render and is never stored. A space on another machine always uses its Class icon.
- An agent shows the Marker of its tab's position, in the status color (amber when blocked). From position 17 it shows the number as text in the interface font. With no known position the cell is empty. The agent's label is `name, status, tab N`, with `, focused` when focused. A helper's label is `name, status, helper of <parent>, tab N`.
- A helper is a running agent terminal that was started, directly or through other terminals, by an agent in the list. Builds, test runs and servers get no row; an agent that one of them starts goes under the nearest agent above it. A helper's row disappears when it ends.
- A helper without a pane shows its parent's tab number. Its name is its `hc run` name, else its template, else its program name. It shows `ORDERS` when it reports an error and `STANDBY` when it reports done. It is never drawn as focused.
- A helper with its own pane in its parent's space is listed once, under the parent, with an outline Marker, its own tab number and the same name rule as its tab. A helper with its own pane in another space is a normal row there, once Herdr lists it as an agent.
- The agent order in the sidebar is passed to Herdr with `setAgentOrder`. It holds the agents in Herdr's agent list, in drawn order; a helper that is not in that list is left out.
- The only motion is the blinking cursor of a working agent.
- Names are cleaned before they are shown: control and invisible characters are removed and long names are cut. Terminal titles also drop leading spinner or status marks; tab names keep what you typed. A name that draws nothing counts as no name. A space with no name of its own is named after its first terminal's repo or folder.
- The sidebar and tab bar only read and select. Nothing here renames a tab, moves a space or changes keys. No `keys.json` ships.

## Built from

- `design/`: the design handoff. `HANDOFF.md`, `tokens.json`, the `icons/` pictures and `icon-build/` (the tools that make the 50 glyphs and `preview.svg`; see its `README.md`). The mods' glyphs are byte copies of the files in `design/icons/glyph/`.
- Icons: the Class, Holy Terra, Sacred Mars and Marker glyphs are one-tint conversions of the fan-made "Warhammer 40k Map Icons 6.0" sheet by Purple Wyrm / TheMightyGoatMan (free to use, distribute and share; unofficial fan work). The 16 outline Markers are derived from the converted Markers. Credits are in `icons/CREDITS.md` in `design/` and in both mods.
- Fonts: Share Tech Mono and Cinzel, under the SIL Open Font License 1.1. The license files are in `mods/cogitator-side/fonts/`.
- `layouts/cogitator.json`: `root` is a row with `theme: "cogitator"`, `ui_font: "Share Tech Mono"`, `background: "chrome"`, `preview: "mods/cogitator-side/preview.svg"` (a drawn picture of the layout with names as bars and one helper row, so it installs with the sidebar mod). Children:
  - `sidebar`: a column, `size: { px: 240 }`, `min: 44`, `resizable: true`, holding one block `sidebar-body` with `content: { mod: "cogitator-side" }` and no props.
  - `work`: a column with `resizable: false`. It holds the block `tabs` (`size: { px: 30 }`, `content: { mod: "cogitator-tabs" }`) and the block `main` (the active tab's panes, with `header: { content: { mod: "pane" } }`, `focus: { width: 1, color: "accent" }`, `lone: true`).
- `themes/cogitator.json`: the theme the layout names.
- `mods/cogitator-side/` (`place: "none"`): the sidebar and rail. `main.js` is the view. `model.js` (names, tree, counts, alerts), `helpers.js` (which helpers are shown, and under which parent), `status.js` (status table), `text.js` (name cleaner), `name.js` (the agent name rule) and `assign.js` (icon choice and pruning) and `marker.js` (position to Marker) import nothing from Herdr. Has `icons/` (the 50 glyphs: 34 from the sheet and 16 outline Markers derived from them, `ui/` and `CREDITS.md`) and `fonts/`.
- `mods/cogitator-tabs/` (`place: "none"`): the tab bar. `tabs.js`, `name.js`, `text.js`, `status.js` and `marker.js` are pure. Has `chamfer.svg` and `icons/` (the 16 Marker glyphs, `ui/` and `CREDITS.md`). The two `status.js`, `text.js`, `marker.js` and `name.js` files must stay identical.
- Herdr functions used: `spaces`, `agents`, `terminals`, `panes`, `home`, `machines`, `theme`, `checking`, `run`, `setAgentOrder`, `layout` and `settings` in the sidebar; `spaces`, `agents`, `panes`, `theme` and `run` in the tab bar. Herdr commands called with `run`: `space.new`, `space.select`, `agent.focus`, `terminal.peek`, `layout.resize`, `tab.select`, `tab.new`.
- Storage: the sidebar keeps `icons` and `wide` in its own `localStorage`.
- The name cleaner in `text.js` (one copy in each mod, kept identical) is written for this item. It is not copied from Herdr's shipped mods.
- `tests/`: `node --test` tests. Not installed.
- No network, no programs (`exec`, `hc`), no timers and no files outside Herdr's own storage.

## Watch out

- **Install the theme and both mods.** The layout names the theme `cogitator` and the mods `cogitator-side` and `cogitator-tabs`. Copy `themes/cogitator.json` to `~/.config/herdr-app/themes/` without overwriting.
- **Do not add props to the sidebar block.** Props move the storage file, so every saved space icon would seem to disappear.
- **Fonts load at app start or on a look change.** Restart Herdr after installing, or the fonts will not show.
- **`design/` is not installed.** It is the source of the icons and the preview tool. Copy only `layouts/`, `mods/` and `themes/`.
- **The sidebar node must keep the id `sidebar`.** The collapse and expand buttons resize that id.
- **Known compromises against the design:**
  - No letter spacing.
  - Leader lines are dashed, not dotted.
  - `HERDR` is Cinzel Bold (700), not 600, because only the static Bold file is bundled.
  - No scanlines and no glow.
- **`herdr-app check` does not run clicks.** A passing check does not prove that the rail, collapse or tab clicks work. Try them in the window.
- **Some helpers are not shown.** When no agent above a helper is still in the list, for example because the agent that started it has ended or quit to its shell, the helper has no row, even when it is blocked.
- **Keep uses the space you are looking at.** Herdr's pop-up puts a kept helper in the shown space, not in its parent's space. To keep a helper under its parent, select the parent's space before you click Keep. In any other space it becomes a normal row there.
- **A helper at a startup question** (login or trust) may show `SBY` and not amber.
- **Narrow sidebar.** Near 160px the name of a second-level helper is almost fully cut. Its tooltip has the full name.
- **Live checks are done by a person.** Tests cover the pure files, the views with a stand-in for Herdr and static rules. They do not open Herdr.

## Done when

1. `herdr-app check ~/.config/herdr-app/mods/cogitator-side` and `cogitator-tabs` each exit 0 with no warnings.
2. After `herdr-app do layout.switch:cogitator`, the window has a 240px sidebar on the left, a 30px tab bar and a pane area on the right.
3. Each space row shows an icon (Holy Terra or Sacred Mars for `~` and `~/github`), each agent row a Marker with its tab's number, and a restart keeps the space icons.
4. A blocked agent shows `ORDERS` in amber and an `AWAITING ORDERS` box.
5. The collapse button turns the sidebar into a 44px rail; the cog in the rail restores it.
6. The tab bar shows a Marker and a name on each tab, a status glyph on a tab with an agent, a 2px line at the bottom of the active tab, and `+` makes a new tab. A tab's name updates when its agent's title changes. In a tab that runs only a shell, `printf '\e]0;foo\a'` changes the tab name to FOO.
7. Switching back to `main` leaves spaces, tabs and `keys.json` unchanged.
8. A live helper shows up. Do these in order, from this `cogitator` folder:
   1. `cp -R mods/cogitator-side mods/cogitator-tabs ~/.config/herdr-app/mods/`
   2. `herdr-app check ~/.config/herdr-app/mods/cogitator-side`
   3. `herdr-app do layout.switch:main`
   4. `herdr-app do layout.switch:cogitator`
   5. From an agent's terminal: `hc run --bg --name probe claude "Use the AskUserQuestion tool to ask me a yes/no question."`
   6. A `PROBE` row is under that agent in the wide sidebar, and an outline Marker cell is under it in the rail.
   7. When it asks its question, it is amber and is listed in `AWAITING ORDERS`.
   8. A click on it opens the pop-up.
   9. With the parent's space selected, keep it as a tab from the pop-up. It stays under its parent. A click on its row then goes to its tab, also right after the helper starts.
   10. `hc kill probe`, and the row disappears.
9. `node --test tests/` passes
