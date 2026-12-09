# Cogitator

A Herdr layout with a dark green "cogitator" terminal look from Warhammer 40,000. The window has a sidebar on the left and a tab bar and your panes on the right. Each space has a planet picture and each agent has a unit picture. The look is in the chrome (sidebar, tab bar). The terminals are not changed.

## What you see

- The whole window uses the `cogitator` theme. The interface font is Share Tech Mono. The window background is the theme's `chrome` color.
- Sidebar on the left, 240px wide at first, resizable, at least 44px. Above 160px it is the wide sidebar, from top to bottom:
  - A header with a cog picture, the word `HERDR` in Cinzel Bold, the line `COGITATOR · M.42` and a `+` button.
  - A double rule, then a row with the label `SPACES` and the number of spaces as two digits.
  - One row per space, in Herdr's order: a planet picture, the space name in capitals, and the number of agents as two digits (a dash when there are none). The active space has the `raised` fill. A space on another machine also shows the machine name.
  - Under each space, one row per agent: a unit picture, the agent's name in capitals, a dashed line, a status mark and a status word. The focused agent has the `selected` fill and small corner brackets. Below 200px the dashed line and the status word are dropped so names keep room; the status mark stays.
  - With no spaces, the text `NO SIGNAL`.
  - An alert box titled `AWAITING ORDERS`, only while an agent is blocked. It lists up to 3 agents, each as agent name, a dot, space name, `TAB` and tab name. With 4 or more it shows `<n> AGENTS AWAITING ORDERS`.
  - A double rule, then a footer with `<n> WORKING`, `<n> ORDERS` and a collapse button.
- Status words: `WORKING`, `ORDERS` (blocked), `DONE`, `STANDBY` (idle). Agent rows show them short: `WKG`, `BLK`, `DNE`, `SBY`. Labels, tooltips, the footer and the alert box keep the full words. Blocked rows use the amber color. Amber is used for nothing else. The blinking cursor of a working agent uses the accent color. Each status mark is drawn at its own size, centred in a 10 by 14 cell.
- Below 160px the sidebar is a rail. It shows a cog in a 28px bordered button at the top with a double rule under it, then one planet picture per space and one unit picture per agent, with no text, and a small ornament rule between spaces. Only a unit has a corner mark: a check for done, an orders mark for blocked, a small blinking cursor for working, none for idle. A planet has no mark. A unit's tooltip shows name, status, space and tab; a planet's shows the space name and status.
- Tab bar, 30px tall with a 1px bottom border, above the panes. One tab per tab of the active space, then a `+` button. The space name sits at the right end, in capitals. When the tabs do not fit, the row scrolls sideways and the active tab is scrolled into view. A tab label is cut at 170px.
  - A tab shows its name in capitals, or its position number when it has no name. A tab with an agent also shows the status glyph.
  - The active tab has the `selected` fill and a 2px line at its top in the accent color (amber when blocked). A blocked tab keeps amber text, active or not.
  - The active or hovered tab shows a small chamfer at its top right.
- The panes use Herdr's shipped pane header (`pane`). The focused pane has a 1px accent border.

## How it behaves

- Rows, rail cells, tabs and icon buttons are real buttons for a screen reader: each has a role and a label, and a selected state where it applies. The tabs form a tab list, and the alert box is a status region. The four icon buttons (new space, collapse, expand, new tab) show a tooltip and turn `raised` on hover, as do rows and cells that are not selected.
- Every row and tab answers to a click: a space row selects the space, an agent row focuses that agent's terminal, a tab selects the tab, the `+` in the header makes a new space and the `+` in the tab bar makes a new tab.
- The collapse button saves the current sidebar width and shrinks the sidebar to 44px. The cog in the rail restores the saved width, or 240px if none was saved. Dragging the sidebar edge below 160px also shows the rail.
- Each space gets a planet and each agent a unit from a set of 8 each. A new item takes the picture that fewer items use, the lowest number first. After 8, pictures repeat. Agents that are live in the same space get different units while one is free. The choice is stored and kept after a restart. Closing a space or agent removes its entry, after two agreeing checks and only for a machine that is ready.
- The agent order in the sidebar is passed to Herdr with `setAgentOrder`.
- The only motion is the blinking cursor of a working agent.
- Names are cleaned before they are shown: control and invisible characters are removed and long names are cut. Terminal titles also drop leading spinner or status marks; tab names keep what you typed. A name that draws nothing counts as no name. A space with no name of its own is named after its first terminal's repo or folder.
- The sidebar and tab bar only read and select. Nothing here renames a tab, moves a space or changes keys. No `keys.json` ships.

## Built from

- `design/`: the design handoff. `HANDOFF.md`, `tokens.json` and the `icons/` pictures. The mods' icons are byte copies of the pictures in `design/icons/`.
- Fonts: Share Tech Mono and Cinzel, under the SIL Open Font License 1.1. The license files are in `mods/cogitator-side/fonts/`.
- `layouts/cogitator.json`: `root` is a row with `theme: "cogitator"`, `ui_font: "Share Tech Mono"`, `background: "chrome"`, `preview: "mods/cogitator-side/preview.svg"` (a drawn picture of the layout with names as bars, so it installs with the sidebar mod). Children:
  - `sidebar`: a column, `size: { px: 240 }`, `min: 44`, `resizable: true`, holding one block `sidebar-body` with `content: { mod: "cogitator-side" }` and no props.
  - `work`: a column with `resizable: false`. It holds the block `tabs` (`size: { px: 30 }`, `content: { mod: "cogitator-tabs" }`) and the block `main` (the active tab's panes, with `header: { content: { mod: "pane" } }`, `focus: { width: 1, color: "accent" }`, `lone: true`).
- `themes/cogitator.json`: the theme the layout names.
- `mods/cogitator-side/` (`place: "none"`): the sidebar and rail. `main.js` is the view. `model.js` (names, tree, counts, alerts), `status.js` (status table), `text.js` (name cleaner) and `assign.js` (picture choice and pruning) import nothing from Herdr. Has `icons/` and `fonts/`.
- `mods/cogitator-tabs/` (`place: "none"`): the tab bar. `tabs.js`, `text.js` and `status.js` are pure. Has `chamfer.svg` and `icons/`. The two `status.js` files and the two `text.js` files must stay identical.
- Herdr functions used: `spaces`, `agents`, `terminals`, `machines`, `theme`, `checking`, `run`, `setAgentOrder`, `layout` and `settings` in the sidebar; `spaces`, `theme` and `run` in the tab bar. Herdr commands called with `run`: `space.new`, `space.select`, `agent.focus`, `layout.resize`, `tab.select`, `tab.new`.
- Storage: the sidebar keeps `icons` and `wide` in its own `localStorage`.
- The name cleaner in `text.js` (one copy in each mod, kept identical) is written for this item. It is not copied from Herdr's shipped mods.
- `tests/`: `node --test` tests. Not installed.
- No network, no programs (`exec`, `hc`), no timers and no files outside Herdr's own storage.

## Watch out

- **Install the theme and both mods.** The layout names the theme `cogitator` and the mods `cogitator-side` and `cogitator-tabs`. Copy `themes/cogitator.json` to `~/.config/herdr-app/themes/` without overwriting.
- **Do not add props to the sidebar block.** Props move the storage file, so every saved planet and unit picture would seem to disappear.
- **Fonts load at app start or on a look change.** Restart Herdr after installing, or the fonts will not show.
- **`design/` is not installed.** It is the source of the pictures. Copy only `layouts/`, `mods/` and `themes/`.
- **The sidebar node must keep the id `sidebar`.** The collapse and expand buttons resize that id.
- **Known compromises against the design:**
  - No letter spacing.
  - Leader lines are dashed, not dotted.
  - `HERDR` is Cinzel Bold (700), not 600, because only the static Bold file is bundled.
  - No scanlines and no glow.
- **`herdr-app check` does not run clicks.** A passing check does not prove that the rail, collapse or tab clicks work. Try them in the window.
- **Live checks are done by a person.** Tests cover the pure files, the views with a stand-in for Herdr and static rules. They do not open Herdr.

## Done when

1. `herdr-app check ~/.config/herdr-app/mods/cogitator-side` and `cogitator-tabs` each exit 0 with no warnings.
2. After `herdr-app do layout.switch:cogitator`, the window has a 240px sidebar on the left, a 30px tab bar and a pane area on the right.
3. Each space row shows a planet picture and each agent row a unit picture, and a restart keeps them.
4. A blocked agent shows `ORDERS` in amber and an `AWAITING ORDERS` box.
5. The collapse button turns the sidebar into a 44px rail; the cog in the rail restores it.
6. The tab bar shows a status glyph on a tab with an agent, and `+` makes a new tab.
7. Switching back to `main` leaves spaces, tabs and `keys.json` unchanged.
8. `node --test tests/` passes
