# herdr-mods

My personal mods and layouts for the Herdr desktop app (`herdr-app`), shared publicly. Each one lives in its own folder, with a `RECIPE.md` (a brief to rebuild it). You can install one by copying files into `~/.config/herdr-app/`.

## Items

- [`session-notes/`](session-notes/RECIPE.md) — layout: Herdr's `main` window plus a right-side column with a Markdown note for each tab.
- [`cogitator/`](cogitator/RECIPE.md) — layout: a dark green "cogitator" look with Warhammer-style space icons and tab-number hexagons in a sidebar that shrinks to a rail and lists helper agents under the agent that started them, and a tab bar of numbered, named tabs.

## Layout of an item

A mod item:

```
<item>/
  RECIPE.md
  mods/<name>/        # mod.json, main.js, ...
  keys.json           # optional
  tests/              # optional, not installed
```

A layout item:

```
<item>/
  RECIPE.md
  layouts/<name>.json
  mods/<name>/        # one folder for each mod the layout needs
  themes/<name>.json  # optional, a theme the layout names
  keys.json           # optional
  design/             # optional, not installed
  tests/              # optional, not installed
```

Each item folder mirrors `~/.config/herdr-app/`. Item folders sit at the repo root and are named after the item; the root itself has no `mods/` or `layouts/` folder.

## Install a mod

1. Read the mod's files first. Note if it reaches the network, runs programs (`exec`, `hc`), or reads files outside its own folder.

2. Check that the name is free. Herdr's own mods live in the same folder. The name is free when this prints `No such file or directory`:

   ```bash
   ls ~/.config/herdr-app/mods/<name>
   ```

   Never overwrite an existing folder. If the name is taken, pick a free `<new-name>`. Otherwise `<new-name>` is `<name>`.

3. Copy only the mod folder, not `RECIPE.md`:

   ```bash
   cp -R <item>/mods/<name> ~/.config/herdr-app/mods/<new-name>
   ```

   If you renamed it, also change `<name>` to `<new-name>` in:
   - the `mods/<name>/` asset paths inside the copy
   - the item's `keys.json`: the `mod:<name>` section and the `<name>.` command actions

4. If the item has a `keys.json`, merge its keys into `~/.config/herdr-app/keys.json` by hand. Never copy it over your own file. Ask before you replace a key that is already in use.

5. Check the mod. It must exit 0:

   ```bash
   herdr-app check ~/.config/herdr-app/mods/<new-name>
   ```

## Install a layout

1. Install each mod the layout needs, using the steps above.

2. Check that the name is free. It is free when this prints `No such file or directory`:

   ```bash
   ls ~/.config/herdr-app/layouts/<name>.json
   ```

   If it is taken, pick a free `<new-name>`. Otherwise `<new-name>` is `<name>`.

3. Copy only the layout file. `-n` refuses to overwrite an existing file:

   ```bash
   cp -n <item>/layouts/<name>.json ~/.config/herdr-app/layouts/<new-name>.json
   ```

4. If the item has a `themes/` folder, copy each theme file the same way:

   ```bash
   cp -n <item>/themes/<theme>.json ~/.config/herdr-app/themes/<theme>.json
   ```

5. If you renamed a mod, update the `mod` names inside the layout JSON.

6. If you renamed the layout, rename its `layout:<name>` section in the keys you merged to `layout:<new-name>`.

7. Switch to it. Press the key bound to `layout.switch` to switch back (see `~/.config/herdr-app/keys.json`; `cmd-shift-l` on my Mac).

   ```bash
   herdr-app do layout.switch:<new-name>
   ```

## Remove

1. If the layout is shown, switch away first with the key bound to `layout.switch`.
2. Delete the copied mod folders, the layout file and any theme files you copied.
3. Remove the keys you merged from the item's `keys.json`.
4. For each mod folder you deleted in step 2, delete `~/.config/herdr-app/data/<new-name>/` (the installed name, not the item's original name) to remove what that mod stored.

## Notes

- Copying is the supported way to install. Symlinking a mod folder into `~/.config/herdr-app/mods/` is not tested; it is unknown whether Herdr's hot reload follows symlinks.
- Any edit to `~/.config/herdr-app/keys.json`, including a merge from an item, makes the whole file yours: Herdr stops adding new default shortcuts to it on upgrade.
- Herdr writes `jsconfig.json` and `.d.ts` files into mod folders. They are git-ignored here. Never commit Herdr's `.d.ts` files.
- If keys or a layout break, Herdr keeps the last good version and writes `<name>.error`. `ctrl-alt-shift-escape` moves the shown layout and `keys.json` aside (`*.reset-<time>`) and returns to the default `main` layout.
- Herdr's own manual is `~/.config/herdr-app/AGENTS.md`. It is not in this repo. The section "Layouts and mods other people made" covers the `RECIPE.md` format and sharing (repo topics `herdr-mod` and `herdr-layout`).
