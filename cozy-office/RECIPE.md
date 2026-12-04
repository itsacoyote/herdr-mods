# Cozy Office

A Herdr layout where every agent is a person in a small isometric office. The window has a space list on the left, a tab bar and your panes on the right. A small floating window, the PiP, shows the office. Each Herdr agent is one person. Their place in the room follows the status Herdr reports: working at a desk, waiting at the help desk, done or idle in the lounge. A speech bubble shows the last thing that agent said.

## What you see

- The whole window uses the `cozy-office-light` or `cozy-office-dark` theme. It has no title bar. The traffic lights sit at 14px, 16px. Terminals have 14px top and bottom padding and 12px side padding.
- Left column, 248px wide (resizable from 200px to 320px), on the `chrome` color. It is a directory tree:
  - One row per space, in Herdr's own order, with an accent bar when active, the space name and the number of agents (a dash when there are none).
  - Below each space, one row per agent: a rounded square face picture (24 faces, chosen from the agent's address), a status dot, the agent's name, and the time since its last status change.
  - A hollow ring beside a space means a shell there has sat at its prompt for 10 minutes.
  - At the bottom, 52px tall: a button for a new space and a button for settings.
- Right column, with 8px padding and an 8px gap:
  - A 30px row with the tab bar, `cozy-tabs`. It is flush with the top and has the window buttons (close, minimize, maximize) at its right end.
  - Below it, the panes of the active tab. Each pane has a 30px header (`cozy-pane`) that always shows, 12px rounded corners, 8px between panes, and a 2px accent focus ring. The block has a small shadow.
- The office is a floating window (the PiP). It opens by itself at the bottom-right corner of the terminal area. Its size is 360 by 196px at first, from 240 by 132px to 800 by 450px.
- Inside the PiP: one room with 24 desks in groups, a help desk with a sign "Help desk" (5 places), a lounge with a sign "Lounge" (4 standing places, 5 seats), plants, a bar table, a ping-pong table and a few other items. A band of chips sits across the top. Text is in Nunito.
- Colors for status (used by dots, chips and halos): needs you `#E0603F`, approve `#D9805F`, working `#E5B54F`, done `#79A877`, idle `#A39A90`.

## How it behaves

Herdr reports four statuses for each agent. The office maps them like this:

- **working**: the person sits at a desk. The bubble shows the agent's terminal title (a short line, up to 16 em wide). A desk keeps its person for as long as that agent exists.
- **blocked and the agent asks to use a tool** (the session says `permission prompt`): the person stands at the help desk and waves. The bubble starts with a `?` glyph in blue and shows the last sentence the agent said. It counts in the band chip "Needs you".
- **blocked for any other reason**: the person stands at the help desk, waves, has a red halo and bobs up and down. The bubble starts with a `!` glyph in red. It counts in the band chip "Needs you".
- **done**: the person stands in the lounge and cheers. The bubble starts with a green tick.
- **idle**: the person sits in the lounge with a cup. The bubble is short and faded. A new Claude session shows as idle, so a new person starts in the lounge with a cup.

When Herdr marks a done agent as seen, it becomes idle. The person walks from the standing place to a seat.

If the help desk, standing places or seats are full, the person stays at their own desk in that pose instead. A person with no desk and no free place is not drawn. The band shows counts for Working, Needs you (needs and approve together) and Done.

What moves:

- A person whose status changes walks to the new place in a straight line, at 0.22 world px per millisecond, between 900 ms and 4000 ms. The new pose and bubble fade in when they arrive.
- A person who needs you bobs. Speech bubbles float up and down by 2px.
- Hovering a person or bubble brings that bubble to full strength.

Keys:

- `ctrl-alt-p` (only in this layout, from `keys.json`) gives the keyboard to the office, or gives it back to the pane it came from.
- While the office has the keyboard: left and right arrows choose a person; `⌥` with left or right chooses the first or last person; `Enter` goes to that person's pane; `Space` goes to the agent that waited longest for you; `Shift+Space` goes through the done agents, oldest first; `Backspace` dismisses a done or idle person (hides them until Herdr reports a new change for that agent); an Undo notice in the tab bar, also `cmd-z`, brings them back; typing letters searches people; `?` lists the keys; `Esc` leaves search, then the selection, then gives the keyboard back.
- On the PiP: `⌥` with an arrow moves it to that edge of the terminal area; `-`, `=` (or `+`) and `0` make it smaller, larger and default size. Dragging its top band moves it. Pinch, or `cmd` with the scroll wheel, zooms; dragging the room pans.
- Commands that `keys.json` can bind: `cozy-office.toggle`, `zoom_in`, `zoom_out`, `zoom_reset`, `pan_left`, `pan_right`, `pan_up`, `pan_down`, `pip_left`, `pip_right`, `pip_up`, `pip_down`, `pip_grow`, `pip_shrink`, `pip_size_reset`.

In the left column, clicking a space selects it; clicking an agent focuses its pane. In the tab bar, clicking a tab selects it. Nothing here renames a tab or moves a space.

## Built from

- `layouts/cozy-office.json`: `root` is a row with `background: "chrome"`, `titlebar: "none"`, `theme: { light: "cozy-office-light", dark: "cozy-office-dark" }`, `preview: "layouts/cozy-office.png"`, `terminal_padding: [14, 12]`. Children:
  - `rail`: a column, `size: { px: 248 }`, `min: 200`, `max: 320`, `resizable: true`, `window_drag: true`. It holds `rail-spaces` (a block, `content: { mod: "cozy-rail" }`) and `rail-buttons` (a block, `size: { px: 52 }`, `content: { mod: "cozy-rail", props: { role: "buttons" } }`).
  - `work`: a column, `padding: 8`, `gap: 8`, `resizable: false`. It holds `office-strip` (a row, `size: { px: 30 }`, `window_drag: true`, with the block `tabs`, `content: { mod: "cozy-tabs" }`, `min: 120`, and the block `strip-tools`, `size: { px: 0 }`, `content: { mod: "cozy-office", props: { role: "strip" } }`) and `main` (a block with `content: { tab: "active", pane: {...} }`, `radius: 12`, `shadow: "sm"`). The pane has `header: { content: { mod: "cozy-pane" }, reveal: "always", height: 30, position: "top" }`, `radius: 12`, `gap: 8`, `lone: true`, `focus: { width: 2, color: "accent" }`.
  - There is no `rail-accounts` block and no office block in the tree. The office appears only as the PiP window.
- `themes/cozy-office-light.json` and `themes/cozy-office-dark.json`: the two themes the layout names. Light has `background` `#FFFBF4`, accent `#D9805F`. Dark has `background` `#22202C`, accent `#E5B54F`.
- `keys.json`: `{ "layout:cozy-office": { "ctrl-alt-p": "cozy-office.toggle" } }`.
- `mods/cozy-office/` (`mod.json`: `place: "none"`, `focusable: true`). `props().role` is `"strip"` (keeps the PiP open) or `"pip"` (the PiP window itself, opened with `openOverlay`); no role means the office view.
  - `main.js`: the view; builds one item per agent from `agents()`.
  - `status.js`, `scan.js`, `model.js`: pure functions that import nothing from Herdr (`scan.js` uses `displayText` from `model.js`): change detection and the one-at-a-time scan queue (`status.js`); scan arguments and reading the scan line (`scan.js`); which agent has a scan plan, the state (`approve` or `needs`), and the bubble text.
  - `place.js`, `zoom.js`, `pip.js`, `pipgrace.js`, `office-view.js`: where people stand, the camera, the PiP window, the rule for reopening it, and the drawing.
  - `guard.js`: stops repeating timers while the Herdr window is hidden.
  - `demo.js`: invented people for preview pictures (`props().demo`).
  - `scan.sh`: reads one session (see Watch out).
  - `scene-data.js`, `art/{light,dark,fx}/`: generated scene and pictures. `fonts/`: Nunito (Black, ExtraBold, Bold, SemiBold) and `OFL.txt`.
- `mods/cozy-rail/` (`place: "none"`): the space list. `props().role` is `"buttons"` for the bottom copy. Has `guard.js`, `demo.js` and `faces/0.svg` to `23.svg`.
- `mods/cozy-tabs/` (`place: "none"`): the tab bar, cloned from Herdr's shipped `tabs` 0.1.12. Has `guard.js`, window button pictures and an Apache-2.0 `LICENSE`.
- `mods/cozy-pane/` (`place: "none"`): the pane header, cloned from Herdr's shipped `pane`. Has an Apache-2.0 `LICENSE` and the pane button pictures.
- `herdr` functions used:
  - `cozy-office`: `run`, `settings`, `panes`, `agents`, `terminals`, `focused`, `nextCommand`, `props`, `shared`, `setShared`, `openOverlay`, `closeOverlay`, `layout`, `exec`, `appHome`, `window`, `checking`, plus `spaces` and `theme` in `office-view.js`.
  - `cozy-rail`: `spaces`, `agents`, `terminals`, `panes`, `run`, `openOverlay`, `props`, `theme`, `window`, `checking`.
  - `cozy-tabs`: `spaces`, `panes`, `run`, `openOverlay`, `theme`, `window`, `shared`, `setShared`, `layout`, `props`, `checking`.
  - `cozy-pane`: `panes`, `props`, `run`, `theme`, `home`.
- Herdr commands called with `run`: `pane.focus`, `pane.go`, `space.select`, `space.new`, `app.settings`, `tab.select`, `tab.close`, `tab.move`, `layout.select`, `layout.show`, `layout.hide`, `window.close`, `window.minimize`, `window.maximize`.
- Programs run: `hc get <address> --json` (once per scan, only when Herdr's terminal list has no foreground process for that agent; 5 second limit), `sh` (to start `scan.sh`, 5 second limit), `python3` (inside `scan.sh`), and `ps -o etime= -p <pid>` (inside `scan.sh`, for Codex only). Nothing else.
- Upstream: https://github.com/lcalmsky/herdr-cozy-office at commit `672293e5282444623a756ce6b583f86f7eee7854`. This copy changed:
  - Removed the `rail-accounts` block and the `cozy-accounts` and `cozy-editor` mods.
  - Removed the author's own features: the tmux, Orca, Jira and Slack code, links and pages chips, Korean text, account display and the usage and repo polling.
  - Replaced the upstream poll with a status-driven model: it reads `agents()` and scans one agent only when its status changes.
  - Replaced `scan.sh` with a single-session reader.
  - Made `cozy-rail` and `cozy-tabs` display-only: no space moves, no tab renames.
  - Added `guard.js` copies so repeating timers stop while the window is hidden, and `checking()` guards so `herdr-app check` starts nothing.
  - Added `pipgrace.js` so a hide does not open a second PiP.
  - Kept `place.js`, `zoom.js`, the art, the fonts, the faces and the themes unchanged.
- Licenses: `LICENSE` at the repo root is MIT (lcalmsky). `mods/cozy-tabs/LICENSE` and `mods/cozy-pane/LICENSE` are Apache-2.0 (Herdr's shipped mods). `mods/cozy-office/fonts/OFL.txt` is the SIL Open Font License 1.1 for Nunito.
- `tests/`: `node --test` tests. Not installed.

## Watch out

- **Install the theme files too.** The layout names `cozy-office-light` and `cozy-office-dark`. Copy `themes/*.json` to `~/.config/herdr-app/themes/` without overwriting. If you rename a theme, change `theme.light` and `theme.dark` in the layout.
- **What it reads.** Only when an agent's status changes, `scan.sh` reads `~/.claude/sessions/<pid>.json` and the last 256 KB of that session's transcript (Claude). For Codex it lists the 4 newest `~/.codex/sessions/<year>/<month>/<day>` folders, reads up to 512 KB from the start of up to 50 rollout files changed since the process started (to match `session_meta.cwd` to the agent's folder), then reads the last 256 KB of the matching rollout. It also runs `ps -o etime= -p <pid>` to find when the process started. It writes no files. It opens no network connection. It never reads `*.key` files.
- **`foreground.pid` is not documented in `herdr.d.ts`.** `terminals()` is described as `hc ls --json`, which has no `foreground` block; `hc get <address> --json` does. The mod uses the `terminals()` block if it is there. Otherwise it runs `hc get <address> --json` once per scan, after checking that the address starts with a letter or digit and has only letters, digits, `:`, `_` and `-` (at most 64 characters). If that gives no pid, the bubble shows the agent's terminal title instead of the last sentence. The pid, and for Codex the folder, are passed to `scan.sh` as arguments, never in a shell string.
- **Two Codex agents in the same folder can show each other's last message.** `scan.sh` picks the newest rollout file for that folder that changed since the process started. It cannot tell two sessions in one folder apart.
- **The working bubble shows the terminal title,** not the last sentence. Any program in the terminal can set the title, so the mod removes control and invisible format characters and keeps at most 200 characters, the same cleaning `scan.sh` applies to transcript text. Agents on other machines (an address with `/`) and agents that are not Claude or Codex also show the title.
- **It never changes your setup.** No space is moved and no tab is renamed. Names are only displayed.
- **Generated files.** `scene-data.js` and the pictures in `art/` come from a baker that is not in this repo. Do not edit them.
- **Timers stop while the window is hidden.** The three mods use the same `visibleEvery` guard. While hidden, one watcher checks every 2 seconds, or at the timer's own period if that is slower (the rail's 30 second timer keeps 30 seconds). Each mod has its own copy of `guard.js`, because mods cannot be assumed to import across folders. The copies must stay identical.
- **A hidden window can leave the PiP silent.** The strip waits `aliveMs + watchMs` (3.5 seconds) before it reopens a PiP that stopped beating. A PiP that vanished without a signal reopens after about 3.5 seconds.
- **`herdr-app check` does not run the scans.** A passing check does not prove that bubbles work. Look at a real done agent's bubble.
- **Live checks are done by a person.** Tests cover the pure files, `scan.sh` with a fixture home folder and static rules. They do not open Herdr.
- **Bubble text comes from the session's own words.** It is cleaned of control characters and escape codes, cut to 400 characters, and never opens as a link.
- **`tests/` is not installed.** Copy only `layouts/`, `mods/`, `themes/` and merge `keys.json`.

## Done when

1. `herdr-app check ~/.config/herdr-app/mods/cozy-office`, `cozy-rail`, `cozy-tabs` and `cozy-pane` each exit 0 with no warnings.
2. After `herdr-app do layout.switch:cozy-office`, the window has a 248px space list on the left, a 30px tab bar and a pane area on the right, and a PiP window at the bottom-right corner.
3. The PiP shows a room with a "Help desk" sign and a "Lounge" sign, and one person for each Herdr agent.
4. A working agent's person sits at a desk and its bubble shows the terminal title.
5. A Claude session waiting on a permission prompt shows a person waving at the help desk with a `?` bubble, counted in the "Needs you" chip.
6. Another blocked agent shows a person waving at the help desk with a red halo and a `!` bubble.
7. A done Claude agent shows a person cheering in the lounge, and its bubble shows its last sentence.
8. A new Claude session shows a person sitting in the lounge with a cup.
9. `ctrl-alt-p` gives the keyboard to the office; pressing it again gives it back to the pane.
10. `⌥` and an arrow key moves the PiP to that edge; `-`, `=` and `0` change its size within 240 by 132px and 800 by 450px.
11. Spaces in the left column keep Herdr's order, and no space is moved or tab renamed by any click or key.
12. Hiding the Herdr window and showing it again leaves exactly one PiP.
13. `~/.config/herdr-app/mods/cozy-office/scan.sh` is executable (mode 755).
14. `node --test tests/` passes.
