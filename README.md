# Hardcoded

A packwiz modpack for Minecraft 1.21.1 on NeoForge 21.1.268, exported for Modrinth and Prism. This file, `TODO.md`,
`tests/` and `hardcoded-mod/` are for maintaining the pack; `.packwizignore` keeps them out of it.

## Working on the pack

- Run `packwiz refresh` after any change, then `packwiz modrinth export`. Root-level files are pack content too
  (`heracles_options.json`), and exports (`*.mrpack`) are ignored by git.
- `.gitattributes` turns off line-ending conversion, so files keep the exact bytes `index.toml` hashed.
- Run the test suite (below) before every release and after every mod update.

## Bundled jars

Seven jars in `mods/` ship as files instead of Modrinth downloads. They won't update through packwiz.

| Jar | Where it comes from |
|---|---|
| `hexcasting-…-0.12.0-devel-pre-68` | Hex Casting has no 1.21.1 release. CI build 68 from ci.blamejared.com (petrakat/Hexcasting, 1.21). HexJSNeo on Modrinth is built for pre-68: bump the two together. |
| `paucal-0.7.1-pre-27` | Hex Casting's library, pre-release from maven.blamejared.com (at.petra-k:paucal). |
| `hexal-…-motefix` | Unofficial 1.21.1 port of Hexal (github.com/y9dev/Hexal, release v1.21.1-port.1), **patched**: the stub `OperatorMoteAdd.operate`, which crashed when a hex added two motes, is removed. The original jar, the patch tool and how to redo the patch are in `../hardcoded-originals`. |
| `moreiotas-…-0.1.0-7` | Unofficial 1.21.1 port that Hexal needs, from the same porter's maven (y9dev.github.io/hex-maven). |
| `grendel-2.0.1` | Our own mod. Source in `../grendel`. |
| `hardcoded-1.0.0` | The pack's own code-free mod (NeoForge's `lowcodefml` loader). It only registers the mod ID `hardcoded` with the display name "Hardcoded", so the pack's namespace (its KubeJS items, the Journal of Secrets in the Akashic Tome's tooltip) shows a proper name. Source in `hardcoded-mod/`; rebuild with `hardcoded-mod/build.ps1`. |
| `AkashicTome-1.8-30-loopfix` | Akashic Tome from Modrinth, **patched**: flipping the Tome changed the stored book itself, and copies of a Tome share their books, so two copies flipped to different books made books contain each other. Saving such an item never ends (StackOverflowError), which can stop a server. The patch makes the flip work on a copy of the book (`../hardcoded-originals/patch-akashictome.ps1`, with the original jar). Reported upstream; once a release fixes it, delete the jar and go back to Modrinth with `packwiz modrinth add JBthPdnp`. |

The Hexal port also needs fixes that live in the pack: `kubejs/startup_scripts/hexal_everbook_fix.js` (the
Everbook lost entries on respawn and dimension change) and `kubejs/data/hexal/`: the relay block's loot table and
the slipway geode biome modifier, which the port's jar lacks. `tests/run.sh control` shows whether these and the
mote patch are still needed. Before shipping a new Hex Casting build, run `tests/tools/linkcheck.ps1` on each Hex
add-on.

## Overrides that can break when a mod updates

The pack replaces some of other mods' data. After updating one of these mods, compare its own files with ours and
run the tests.

- **No Man's Land**:
  - `kubejs/data/nomansland/nomansland/worldgen/ore_vein/`: siltstone off, the coal vein's filler, plain gold
    ore in the badlands gold vein made Spelunkery's.
  - `config/nomansland-common.toml`: `genericCavesBiomes = false`, so the underground keeps the surface biome.
  - A new NML biome must be added to the Ice and Fire and Spelunkery biome tags in `kubejs/data/` (the tests fail
    until it is). A new NML wood needs a staff in `kubejs/startup_scripts/hex_staffs_nml_woods.js`.
- **Trinkets and Baubles**: `kubejs/data/trinketsandbaubles/curios/entities/shipin.json` replaces its list of player
  slots with ring, body, belt, curio, hands and necklace (it would also add bracelet, which none of its items use). If
  it renames that file, its own list applies again (the tests fail).
- **Starter Kit**: the kits in `config/serilum/starterkit/kits/` hold the Tome with its books written out. After a
  guidebook change, rebuild them with `PROBES=make_kits bash tests/run.sh` and copy the files it names.
- **Spelunkery**:
  - `kubejs/startup_scripts/spelunkery_silver_ores.js` registers silver stone variants under Spelunkery's own IDs.
    If Spelunkery (or Oreganized) ever registers them itself, the game won't start: delete the script and
    `kubejs/data/spelunkery/loot_table/blocks/*_silver_ore.json`.
  - Its zinc variants come from our copy of `create:zinc_ore` (`kubejs/data/create/worldgen/`). Its crushing
    recipes come from `kubejs/server_scripts/spelunkery_ore_crushing.js`.
- **Ice and Fire**: silver ore placement (`kubejs/data/iceandfire/worldgen/`) and its biome tags. Its config's
  spawn weights do nothing; the weights live in its biome modifiers.
- **Loconautics, Create, Sable, Create Aeronautics**: Loconautics is a beta that hooks into the others' internals.
  Update them together, only after Loconautics confirms support.

## Deliberate, though they look like mistakes

- Create's own trains are off (`enableCreateTrains = false`, Loconautics). Every train is a physics train, because
  Grendel only counts lanterns aboard those.
- New players get no guidebooks on joining; they choose a starting kit instead (Starter Kit,
  `config/serilum/starterkit/`). Adventurer: the Akashic Tome holding the guidebooks, a recovery compass and a worn
  backpack. Fairy: the Tome and the Ring of Fairies, bound and soulbound. Wretch: nothing. Players from before the
  kits get none (`kubejs/server_scripts/starting_kits.js`). Hex Casting's join gift is disabled by an advancement
  that never fires, Tide's by `giveJournal: false`. Everything in `kubejs/data/yigd/tags/item/natural_soulbound.json` is kept on death, books
  crafted on their own included. That tag includes Spelunkery's `spelunkery:keep_on_death` (the recovery
  compass), because the graves mod takes the inventory before Spelunkery's own keep-on-death gets to run.
- The Journal of Secrets' IDs don't contain its name (book `patchouli:hardcoded_guidebook`, recipe
  `hardcoded:hardcoded_guidebook`), so a rename only touches the name in its `book.json` and the titles in
  `kubejs/data/hardcoded/advancement/journal/`. Changing an ID turns journals already in worlds into blank books.
- Budding amethyst comes only from Flay a Mind on a villager. Apothic's infusion recipe is switched off by an
  override whose load condition is always false.
- Ice and Fire's safe zone around world spawn is 256 blocks (`config/iceandfire/iaf-common.json`; its default
  is 1000).
- JEI's item list stays hidden until you search (Distraction Free Recipes). Jade is left out on purpose.
- Backpack and elytra share one back slot.
- Spelunkery's silver variants give no XP (Ice and Fire's plain silver ore gives 2), like its other metal ores.
- Trinkets and Baubles' trinkets are meant as boss loot, added boss by boss as boss mods come in. Until then only
  the Fairy kit's ring is in play: its recipes are removed (no Glowing Ingots, so no reforging), its chest loot is
  off (`config/trinketsandbaubles-common.toml`), and JEI doesn't list its items. Players have one slot each for
  its trinkets. Night vision, free-flight, mana and race-potion items stay out. The Fairy ring's flight is free on
  purpose; the Fairy pays in health, armor and attack.

## Known issue: crash on the loading screen

NeoForge 21.1.268's loader can crash at startup with a NullPointerException about `earlyWindowSquir`. It reads
`fml.toml` a second time while the loading screen is starting. It only happens when that read is unusually slow,
which once lasted about ten minutes on one PC. If it happens, set `earlyWindowControl = false` in the instance's
`config/fml.toml`. NeoForge's loading window is then replaced by Minecraft's own loading screen.

## Tests

`tests/` holds a test suite that runs the pack on a local dedicated server (Windows, Git Bash):

```
bash tests/run.sh            # the pack as it is; exit code 0 when nothing failed
bash tests/run.sh control    # Hexal and Akashic Tome unpatched, no Hexal data fixes (expect failures)
```

- The first run builds `tests/work/` (git-ignored, about 600 MB): Java 21, the NeoForge server and the pack's
  server-side mods, checked against the hashes in `mods/*.pw.toml`. Later runs only fetch what changed.
- Each run also checks the quest book and the Journal of Secrets, then starts a fresh world (seed
  `hardcoded-selftest`). The scripts in `tests/selftest/` print one `[SELFTEST] PASS|FAIL` line per check.
  Logs are kept in `tests/work/logs-<variant>/`.
- `PROBES=1` also runs the measurements in `tests/probes/` (dragon roost density); `PROBES=roost_density`
  picks single ones by name. `NO_SILT_OVERRIDE=1` and `NML_CAVES_ON=1` are controls with No Man's Land's
  own worldgen back. `JVM_ARGS="..."` passes Java options to the server.
- `TRY_MODS="a.jar b.jar"` runs with mods that aren't in the pack, each replacing the pack's jar with the same mod
  ID; the pack's jars go back afterwards.
- `tests/compare-logs.sh A B` diffs the warnings and errors of two runs.
