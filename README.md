# herdr-mods

My personal mods and layouts for the Herdr desktop app (`herdr-app`), shared publicly. Each one lives in its own folder, with a `RECIPE.md` (a brief to rebuild it) and a preview image (`preview.png` for a mod, `layouts/<name>.png` for a layout). You can install one by copying files into `~/.config/herdr-app/`.

## Items

- `cozy-office/`: a layout. Every Herdr agent is a person in a small office, placed by its status.

## Layout of an item

A mod item:

```
<item>/
  RECIPE.md
  preview.png
  mods/<name>/        # mod.json, main.js, ...
  keys.json           # optional
```

A layout item:

```
<item>/
  RECIPE.md
  layouts/<name>.json
  layouts/<name>.png  # preview image, optional
  mods/<name>/        # one folder for each mod the layout needs
  themes/             # optional
  keys.json           # optional
```

Each item folder mirrors `~/.config/herdr-app/`. Item folders sit at the repo root and are named after the item; the root itself has no `mods/` or `layouts/` folder.

## Install a mod

1. Read the mod's files first. Note if it reaches the network, runs programs (`exec`, `hc`), or reads files outside its own folder.

2. Check that the name is free. Herdr's own mods live in the same folder. The name is free when this prints `No such file or directory`:

   ```bash
   ls ~/.config/herdr-app/mods/<name>
   ```

   Never overwrite an existing folder. If the name is taken, pick a free `<new-name>`. Otherwise `<new-name>` is `<name>`.

3. Copy only the mod folder, not `RECIPE.md` or `preview.png`:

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

   If the layout has a preview image (`<item>/layouts/<name>.png`), copy it the same way, with the same free-name check:

   ```bash
   cp -n <item>/layouts/<name>.png ~/.config/herdr-app/layouts/<new-name>.png
   ```

4. If you renamed a mod, update the `mod` names inside the layout JSON.

5. If the item has a `themes/` folder, copy each theme file the same way. Check that each name is free, as in step 2:

   ```bash
   ls ~/.config/herdr-app/themes/<theme>.json
   cp -n <item>/themes/<theme>.json ~/.config/herdr-app/themes/<theme>.json
   ```

   Never overwrite an existing theme. If you renamed a theme, update `theme.light` and `theme.dark` in the layout JSON to match.

6. Switch to it. Press `ctrl-shift-l` to switch back.

   ```bash
   herdr-app do layout.switch:<new-name>
   ```

## Remove

1. If the layout is shown, switch away first with `ctrl-shift-l`.
2. Delete the copied mod folders, the layout file and the copied theme files.
3. Remove the keys you merged from the item's `keys.json`.

## Notes

- Copying is the supported way to install. Symlinking a mod folder into `~/.config/herdr-app/mods/` is not tested; it is unknown whether Herdr's hot reload follows symlinks.
- Herdr writes `jsconfig.json` and `.d.ts` files into mod folders. They are git-ignored here. Never commit Herdr's `.d.ts` files.
- If keys or a layout break, Herdr keeps the last good version and writes `<name>.error`. `ctrl-alt-shift-escape` moves the shown layout and `keys.json` aside (`*.reset-<time>`) and returns to the default `main` layout.
- Herdr's own manual is `~/.config/herdr-app/AGENTS.md`. It is not in this repo. The section "Layouts and mods other people made" covers the `RECIPE.md` format and sharing (repo topics `herdr-mod` and `herdr-layout`).
