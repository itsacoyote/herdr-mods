# Session Notes

Herdr's own `main` window with one extra column on the right: a Markdown note for the tab you are looking at. Switch tabs and the note switches with it. Notes stay across restarts and go away when their tab closes.

![Session Notes](preview.png)

## What you see

- Everything from Herdr's `main` layout, unchanged: sidebar, tab bar, the sheet with the active tab's panes, and the Files/Changes panel when it is open.
- A notes column at the right edge of the sheet, after the Files/Changes panel: 300px wide (resizable from 220px to 640px). With Pane gaps off: a 1px divider in the theme's `border` color on its left, 1px top and bottom padding, inside the sheet's 11px rounded corners. With Pane gaps at 4, 8 or 12: no divider, no padding, its own 11px rounded corners on the theme's `background` color, separated by the gap, like the Files panel.
- Header, 32px tall, 14px side padding, 12.5px text: "Notes" in medium weight on the left (foreground color; the theme's accent color while the note has the keyboard), the current tab's name on the right in the theme's dim color, cut off with an ellipsis when too long. Unnamed tabs show their position number, for example "2".
- Below the header, the rest of the column is a Markdown editor: no line numbers, long lines wrap, the font family and size from Settings. Headings and list markers use the accent color, inline code ansi2, links ansi4, quotes dim, code-block tokens the ansi palette. All colors come from the theme, so light and dark both read.
- An empty note shows "Notes for this tab…" in the dim color, 8px from the top and 12px from the left, in the Settings font and size.
- With no tab shown, the column says "No tab selected" in the dim color, 13px text, 12px top and 14px side padding.

## How it behaves

- **Typing** saves the note 300 ms after the last keystroke. Switching tabs, leaving the editor, quitting Herdr and switching layout save at once. Clearing all text deletes the stored note.
- **Switching tabs** shows the other tab's note. Undo does not bring back text from the previous tab.
- **Closing a tab** deletes its note within about a minute. A check runs every 30 seconds and deletes a note only when two checks in a row saw the same, non-empty set of tabs with every machine ready, and only for a machine that is still listed. While a remote machine is loading or offline, nothing is deleted.
- **Keys:**
  - `cmd-shift-n` hides and shows the notes column (only in this layout).
  - `cmd-alt-left` / `cmd-alt-right` (your `pane.go` keys) move into and out of the notes column. Moving in puts the cursor in the note.
  - `Esc` in the note gives the keyboard back to the pane.
  - Clicking anywhere in the column puts the cursor in the note.
- **Theme or light/dark change** recolors the note at once and keeps the cursor where it was.
- No agent statuses, hovers or animations: the column only follows the shown tab.

## Built from

- `layouts/session-notes.json`: a copy of Herdr's shipped `layouts/main.json` with two additions:
  - in the `sheet` row, after the `panel` column: a `column` with `id: "session-notes"`, `size: { px: 300 }`, `min: 220`, `max: 640`, `padding: [1, 0]`, holding one `block` with `id: "session-notes-body"` and `content: { mod: "session-notes" }` (no props);
  - in `options.pane_gaps.set` for `"4"`, `"8"` and `"12"`: a `"session-notes"` entry copied from that value's `"panel"` entry.
- `mods/session-notes/`:
  - `mod.json`: `{ "place": "none", "focusable": true }`.
  - `main.js`: the view. One `EditorState` (`language: "markdown"`, `line_numbers: false`, `soft_wrap: true`, a full `syntax` color map from `theme()`) drawn with `Editor.new(state).font_family(...).text_size(...)` from `settings()`. Notes in `localStorage` under `note:<tabId>`. The shown tab is the active space's active tab in `spaces()`. Uses `herdr`'s `spaces`, `machines`, `theme`, `settings`, `nextCommand` (the `"focus"` command) and `checking`.
  - `notes.js`: pure functions with no imports — note keys, the active tab, live tab ids, and the delete rule (`notesToPrune`).
- `keys.json`: `{ "layout:session-notes": { "cmd-shift-n": "layout.toggle:session-notes" } }`.
- `tests/notes.test.js`: `node --test` tests for `notes.js`. Not installed.
- No network, no programs (`exec`, `hc`), no files outside Herdr's own storage. No art.

## Watch out

- **It must be a layout, not only a mod.** A new mod with `"place": "right"` is not docked into the shipped `main` layout, live or after a restart. Herdr's own layouts are replaced on every start. This clone does not get later changes to `main`.
- **Herdr edits this layout file.** Once installed it is a personal layout, so Herdr docks any installed mod whose `place` is not `"none"` into it by writing a new block into `layouts/session-notes.json` (seen with a `place: "right"` mod installed before this layout). That is why `session-notes` itself uses `"place": "none"`.
- **`corners` only work on rows, columns and stacks.** The notes area is a `column` around the `block` so the Pane gaps option can round it like the Files panel.
- **Props choose the storage file.** With no props, notes live in `~/.config/herdr-app/data/session-notes/store.json`. Adding props to the block moves storage to `store-<hash>.json` and every existing note seems to disappear.
- **Notes are plain text** in that file. Don't keep secrets in them. If you sync `~/.config` to a dotfiles repo, exclude `herdr-app/data/`.
- **Notes of a removed or renamed remote machine stay** in `store.json`: pruning only deletes notes of machines Herdr still lists. Delete those entries by hand.
- **One editor state, built in `init`, never in `render`.** A tab switch swaps its text with `set_value`, which does not fire `change`. A theme change rebuilds the state, because syntax colors are fixed when it is made.
- **The editor needs `focus()`** to receive typing; clicking the column and the `"focus"` command call it.
- **Don't handle `pane.go` keys in the mod.** Herdr already moves focus out of a focusable mod with them; a second handler moves two panes per press.
- **`herdr-app check` runs `init()`.** Return early when `checking()` is true: no writes, no prune timer, no `nextCommand()` loop (a waiting loop makes the check warn about a stranded task).
- **Deleting is the risky part.** Right after start, `machines()` can say ready before `spaces()` lists every tab; the two-checks rule exists for that.
- **The last ~300 ms of typing can be lost** on a hot reload or a crash, because the save timer stops with the old build.

## Done when

1. `herdr-app check ~/.config/herdr-app/mods/session-notes` exits 0 with no warnings.
2. After `herdr-app do layout.switch:session-notes`, the window looks like `main` with a 300px notes column on the right; its header shows the shown tab's name.
3. Text typed in tab A is gone from view in tab B (which shows the placeholder if empty) and is back, unchanged, in tab A.
4. `cmd-z` right after switching to tab B does not bring back tab A's text.
5. After quitting Herdr (`cmd-q`) and opening it again, every open tab's note is back.
6. After closing a tab with a note and waiting 90 seconds, its `note:<tabId>` entry is gone from `~/.config/herdr-app/data/session-notes/store.json`; other notes are unchanged.
7. Clearing a note's text removes its entry from that file.
8. `cmd-shift-n` hides the column; pressing it again shows it with the note unchanged.
9. From the terminal, `cmd-alt-right` puts the cursor in the note and typed text appears there; with the cursor in the note, `cmd-alt-left` moves exactly one pane; `Esc` in the note gives the keyboard back to the pane.
10. Settings > Look > Pane gaps at 4, then off, shows no layout error.
11. Switching light/dark while typing recolors the note and the cursor stays in it.
12. `store.json` is byte-identical before and after running `herdr-app check ~/.config/herdr-app/mods/session-notes`.
13. The `layout.switch` key switches back to `main`.
14. `node --test tests/` passes.
