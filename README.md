# Hardcoded

A packwiz modpack for Minecraft 1.21.1 on NeoForge 21.1.268, exported for Modrinth and Prism. This file, `TODO.md`,
`CLAUDE.md` (working rules for Claude Code, which imports `TODO.md`), `tests/`, `hardcoded-mod/` and
`antique-atlas-mod/` are for maintaining the pack; `.packwizignore` keeps them out of it.

## Working on the pack

- Run `packwiz refresh` after any change, then `packwiz modrinth export`. Root-level folders are pack content too
  (`patchouli_books/`), and exports (`*.mrpack`) are ignored by git.
- `.gitattributes` turns off line-ending conversion, so files keep the exact bytes `index.toml` hashed.
- Run the test suite (below) before every release and after every mod update.
- `bug-reports/` holds drafts of reports for other mods' trackers, written to be posted as they are (not part of
  the pack).

## Bundled jars

Eight jars in `mods/` ship as files instead of Modrinth downloads. They won't update through packwiz.

| Jar | Where it comes from |
|---|---|
| `hexcasting-…-0.12.0-devel-pre-68` | Hex Casting has no 1.21.1 release. CI build 68 from ci.blamejared.com (petrakat/Hexcasting, 1.21). HexJSNeo on Modrinth is built for pre-68: bump the two together. |
| `paucal-0.7.1-pre-27` | Hex Casting's library, pre-release from maven.blamejared.com (at.petra-k:paucal). |
| `hexal-…-motefix` | Unofficial 1.21.1 port of Hexal (github.com/y9dev/Hexal, release v1.21.1-port.1), **patched**: the stub `OperatorMoteAdd.operate`, which crashed when a hex added two motes, is removed. The original jar, the patch tool and how to redo the patch are in `../hardcoded-originals`. |
| `moreiotas-…-0.1.0-7` | Unofficial 1.21.1 port that Hexal needs, from the same porter's maven (y9dev.github.io/hex-maven). |
| `grendel-2.0.1` | Our own mod. Source in `../grendel`. |
| `hardcoded-1.3.0` | The pack's own mod: the Mote Nexus terminal, fixes to Mod Recipe Book, No Man's Delight, Biolith and Ice and Fire, and the display name "Hardcoded" for the pack's namespace. Built from `hardcoded-mod/`; see [The pack's own mod](#the-packs-own-mod). |
| `antiqueatlas-1.21.1-8.0.1-neoforge` | Antique Atlas, **patched** and built from `antique-atlas-mod/` (below). Its UnionLib is pinned to 12.0.18 (`packwiz pin`): `packwiz update` would move it to 13, which the atlas refuses. |
| `AkashicTome-1.8-30-loopfix` | Akashic Tome from Modrinth, **patched**: flipping the Tome changed the stored book itself, and copies of a Tome share their books, so two copies flipped to different books made books contain each other. Saving such an item never ends (StackOverflowError), which can stop a server. The patch makes the flip work on a copy of the book (`../hardcoded-originals/patch-akashictome.ps1`, with the original jar). Reported upstream; once a release fixes it, delete the jar and go back to Modrinth with `packwiz modrinth add JBthPdnp`. |

The Hexal port also needs fixes that live in the pack: `kubejs/startup_scripts/hexal_everbook_fix.js` (the
Everbook lost entries on respawn and dimension change) and `kubejs/data/hexal/`: the relay block's loot table and
the slipway geode biome modifier, which the port's jar lacks. `tests/run.sh control` shows whether these and the
mote patch are still needed. Before shipping a new Hex Casting build, run `tests/tools/linkcheck.ps1` on each Hex
add-on.

## From CurseForge

Ice and Fire CE (`mods/iceandfire-ce.pw.toml`, 2.2.2) comes from CurseForge, as packwiz metadata. Modrinth's newest
1.21.1 build is 2.1-beta.1, which crashes the world when a Hippocampus loses its swim target (upstream issues
#246, #250 and #251). `packwiz modrinth export` puts the jar into the `.mrpack`'s overrides, which its LGPL-3.0
license allows; that adds about 20 MB. `tests/setup.sh` fetches it from CurseForge's CDN by its file ID. It is
pinned, so `packwiz update --all` leaves it alone. Once Modrinth has a fixed release, go back with
`packwiz modrinth add VpmCsizY`.

## Submodules

`antique-atlas-mod/`, `hardcoded-mod/` and `planchette-mod/` are Git submodules: each is its own repository on
GitHub, and this repo records which commit of each the pack uses. `planchette-mod/` is Planchette, a planned
data-driven GUI framework for Hex Casting's stack-based visual programming language; it holds only its design so
far (`DESIGN.md`).

- Clone with `git clone --recurse-submodules <url>`, or run `git submodule update --init` in an existing clone.
  `.gitmodules` uses HTTPS URLs (the repos are public).
- To change a mod, commit in its folder and push there. Then `git add <folder>` here and commit, so the pack points
  at the new commit. Rebuild the jar with the folder's `build.ps1` and run `packwiz refresh`: the jar in `mods/` is
  what ships.
- Pushes from the submodules go over SSH (each has a `pushurl`), through Windows' SSH client (`core.sshCommand`):
  Git Bash's own SSH can't reach the key in Windows' agent. Fetches use HTTPS.
- `git submodule update --remote` moves each to the latest commit of its branch (`hardcoded` for the atlas, `main`
  for the others, set in `.gitmodules`).
- None of the folders, nor `.gitmodules`, is part of the pack (`.packwizignore`).

## Antique Atlas source

`antique-atlas-mod/` holds the source of Antique Atlas 8.0.1 for NeoForge 1.21.1: Stereowalker's port of the original
mod, published on CurseForge only (github.com/Stereowalker/AntiqueAtlas, branch `1.21-neoforge`, commit `bc66ade`).
It replaced Xaero's World Map in 2.0.0. The folder is a submodule: our fork, github.com/VictorAlbertsson/AntiqueAtlas,
branch `hardcoded`, which is upstream's `1.21-neoforge` plus our commits. Its remote `upstream` is Stereowalker's,
with pushing blocked. For an upstream update, fetch `upstream 1.21-neoforge` and rebase `hardcoded` onto it.
GitHub's "Sync fork" would merge upstream's default branch, `1.21`, which is the Forge port. Earlier commits of this
repo hold the upstream source and the first fixes, from before the submodule. Our changes to the upstream source:

- `src/main/resources/antiqueatlas.mixins.json`: `MixinPlayerEntityDeath` moved from the `client` list to `mixins`.
  Upstream loads it on clients only, so on a dedicated server a death left no grave marker on the map (single-player
  worked).
- `AntiqueAtlasConfig`, `GuiAtlas.setMapScale` and `MathUtil.roundToBase`: opening an atlas crashed every client
  with upstream's code and its default config (`/ by zero` in `roundToBase`, found in 2.0.0).
  - Cause: UnionLib 12.0.18 loads a `double` setting that has no `@UnionConfig.Range` as 0, whatever the file says.
    Upstream had commented out the range on `minScale` and `maxScale`, so the zoom was clamped to 0. The tile step
    `tile2ChunkScale` was set only when the zoom changed, and the zoom starts at 0, so the step stayed 0 and drawing
    divided by it.
  - Fix: both settings have the range again (1/512 to 16, as `defaultScale`), so the file's values load.
  - Safeguards: the step is always set and is at least 1. Unusable zoom settings fall back to the built-in ones
    (1/32 to 4, default 0.5), with one warning in the log. `roundToBase` treats a step of 0 as no rounding.
  - Checked in a dev client (`gradlew runClient`): the upstream code crashes with the same stack, and the fixed code
    loads 1/32 and 4 and opens the atlas.
- `GuiAtlas.mouseScrolled`, `AGuiScrollbar.mouseScrolled` (and `GuiComponent`'s parameter names): the mouse wheel did
  nothing, neither zooming the map nor scrolling the marker list. Since 1.20.2, `mouseScrolled` gets sideways
  scrolling and then the wheel; the port read the first as the wheel, which a normal mouse always sends as 0. They
  now read the wheel. `GuiAtlas.getMapScale()` was added for the client tests (scene `atlas` checks the wheel).
- `AntiqueAtlasClientSegment` and `GlobalTileDataHandler`: a new world showed the last world's atlas, biomes and
  markers both (found in 2.3.0). The client caches every atlas's map and markers by atlas ID, IDs start again at 1 in
  each world, and the port never cleared the cache: upstream did it from a `ClientPacketListener` mixin the port left
  empty. It clears again on NeoForge's `ClientPlayerNetworkEvent.LoggingIn`; scene `newworld` checks it.
- Found by checking the port against the 2022 code it came from (tyra314's Architectury version, `da59206`): every
  hook the port couldn't carry over from Architectury's events, and every mixin it stopped loading.
  - `RecipeAtlasCombining`, `AntiqueAtlasItems` and `AtlasItem`: combining atlases (two or more in a crafting grid)
    gave a copy of the first and lost the others. The merge ran from a crafting hook the port commented out. Now
    `assemble` puts the sources on the result (component `antiqueatlas:combine_sources`), and
    `RecipeAtlasCombining.resolve` merges them on the server on the atlas's first tick in a player's inventory. Not
    from the crafting hooks: on a shift-click vanilla hands them a copy of the result (`Slot.onQuickCraft`), which
    upstream gave the new number, and merging there used up a number and saved a copy of the map nobody holds. An
    atlas crafted by a Crafter merges once a player picks it up. It merges the data of every dimension, and an atlas
    listed twice once (upstream doubled its markers). One carried straight back into the grid before it merged keeps
    its sources when combined again, and isn't offered for cloning until it has merged (`RecipeAtlasCloning`).
  - `AntiqueAtlas.getAtlasIdData`: the overworld's atlas counter, wherever an atlas is made. Each dimension had its
    own (upstream too), so the first atlas made in the Nether was another Atlas #1, sharing map and markers.
  - `MixinCartographyTableScreenHandler`, the slot mixins in `mixin/prod` and `mixin/dev`, and
    `antiqueatlas.mixins.json`: an atlas and a filled map in a cartography table give the atlas back with the
    map's treasure X, monument and mansion as markers. The port had left these mixins out, and two used names
    from before 1.21. The result hook took the atlas from the taken stack, which a shift-click has emptied by then
    (upstream too); it reads the table's second slot instead.
  - `VolatileMixinPlugin`: reads `FMLEnvironment.production` itself. Asking UnionLib's `PlatformHelper` loaded a
    class while Mixin was choosing mixins, which stopped the game; it only came up once the table's mixins loaded.
  - `PutTileS2CPacket` wrote the atlas number as an int and read it as a VarInt (upstream since 2020), which broke
    the API's `putTile` on dedicated servers; `Village` labelled its markers with the translation key itself;
    `TileTextureMap` guessed savanna biomes as `savana`, a texture set that doesn't exist. Nothing in the pack used
    these three.
  - Checks: selftest `zz_antique_atlas.js` (config values as loaded, atlas numbers across dimensions, combining,
    also an atlas not merged yet, fortress tiles and end city markers from structure generation) and scene
    `atlasplay` (a marker placed with the atlas's buttons, the PNG export, the cartography table, combining in the
    inventory's grid, the Nether).
  - Left as upstream has them: Nether portal markers never worked (`autoNetherPortalMarkers` does nothing; the
    portal watcher has been a stub since 2020), the export's progress bar shows only inside the atlas, and typing
    `-`, `=` or an arrow key in a marker's label moves or zooms the map instead.
- `build.ps1` (ours): builds with Gradle (Java 21) and copies the jar to `mods/` as
  `antiqueatlas-<minecraft>-<version>-neoforge.jar`; `-OutDir <folder>` puts it elsewhere (to try a change
  with the tests' `TRY_MODS`). Run `packwiz refresh` after a rebuild.

The code is GPL v3 and the textures CC BY-NC-SA 3.0 (`antique-atlas-mod/LICENSE`). The pack ships a modified
build, so our changes stay published here. It needs UnionLib 12.0.x (12.0.18 on Modrinth), not 13. Upstream has
issues switched off and was last updated in August 2025: fixes are ours to make.

UnionLib is in the pack only for the atlas. Its cosmetics and config buttons, beside the title and pause menus, are
switched off in `config/unionlib-client.toml` (`Show Cosmetic Button`, `Show Config Button`). The rest of that file
is UnionLib 12.0.18's defaults.

## The pack's own mod

`hardcoded-mod/` is the source of `mods/hardcoded-<version>.jar`, a NeoForge Java mod with the mod ID `hardcoded`.
Until 1.1.0 it had no code (NeoForge's `lowcodefml` loader) and only gave the pack's namespace (its KubeJS items,
the Cryptic Journal in the Akashic Tome's tooltip) the display name "Hardcoded". The mod is meant to hold the pack's
own code from now on, custom spells, items and blocks included. The folder is a submodule:
github.com/VictorAlbertsson/Hardcoded-Mod, branch `master`. The built jar in `mods/` is what the pack ships.

Build it with `hardcoded-mod/build.ps1`. It builds with Gradle and Java 21 (ModDevGradle, NeoForge 21.1.268) and
copies the jar to `mods/`, replacing the older build. `-OutDir <folder>` puts the jar elsewhere, for the tests'
`TRY_MODS`. Run `packwiz refresh` after a rebuild. The version is `mod_version` in `hardcoded-mod/gradle.properties`.
The code compiles against the pack's own Hexal and Hex Casting jars in `mods/`; their file names are in
`gradle.properties` too, so update them when either jar changes. JEI's API comes from maven.blamejared.com, at
`jei_version` in `gradle.properties`: keep it at the version in `mods/jei.pw.toml`.

**Mote Nexus terminal** (1.1.0). Right-clicking Hexal's Mote Nexus without sneaking opens a storage window.
Hexal itself gives the Nexus no screen, so its contents were reachable only through spells. The window is in the
style of Refined Storage's crafting grid, built from vanilla's chest and crafting table textures:
- 27 slots for the Nexus's records, with a search bar (item names; `@word` matches the mod) and a scrollbar.
- Sort buttons on the left.
- A crafting grid with a clear button, and the player's inventory.

How it behaves:
- **Records.** Each record is one slot. The count sits in the corner in small print, as in Refined Storage (at full
  size, three-digit counts run into the next slot's). It is exact up to 9999, then shortened (12k, 1.2M). The
  tooltip reads "Cobblestone x320", as Hexal shows motes. Under the crafting result, a counter shows records used out of
  Hexal's limit (1023).
- **Putting items in.** A carried stack clicked onto the storage area, or a shift-clicked inventory stack, becomes a
  new record, as Hexal's Mediafy Item makes one. The terminal never merges records: several records of one item are
  listed side by side, and merging them stays the job of Stacking Distillation (the user's decision, 2026-12-17:
  that makes compressing the storage worthwhile). A full Nexus takes nothing in.
- **Taking items out.** Works like a chest: a click takes a stack, a right-click half a stack, a shift-click a stack
  into the inventory.
- **Crafting.** Taking a crafting result refills the grid from the Nexus, smallest matching record first, so
  shift-clicking the result crafts until an ingredient runs out.
- **The grid's leftovers.** When the window closes they go back to the player, as at a crafting table. The clear
  button puts them into the Nexus instead, one record per kind of item.
- **What it doesn't do.** No hopper interaction, no media cost, no recipe book (a future goal).

It changes records as Hexal's own mote code does: counts go down and a record goes at zero. Motes that point at a
record keep working. The code is in `hardcoded-mod/src/main/java/com/hardcoded/nexus/` (server and network) and
`client/` (the window). `tests/selftest/zz_nexus_terminal.js` checks it on the test server.

**Mod Recipe Book fix** (1.2.0). Mod Recipe Book shows a JEI recipe that isn't a data recipe only once the data recipe
with the same ID is unlocked, if one exists. Mods choose those IDs freely: Apothic Enchanting's anvil recipe for the
Scrap Tome has the ID of the tome's crafting recipe, so it stayed hidden until the player had held the tome's
ingredients. A client mixin (`hardcoded-mod/src/main/java/com/hardcoded/mixin/client/JeiRecipeLookupMixin.java`)
gives anvil recipes no ID there, so all of them show once an anvil has been held. Anvil recipes are never data
recipes; other categories keep their IDs, since some tie JEI recipes to their data recipe's unlock (Cataclysm's
fusions). The client scene `recipebook` checks it.

**No Man's Delight fix** (1.2.0). The cleaver's bronze tier returns null as its repair material where it means
none, so a cleaver and any other item in an anvil threw a NullPointerException. A mixin
(`hardcoded-mod/src/main/java/com/hardcoded/mixin/BronzeTierMixin.java`) makes it the empty ingredient: nothing
repairs a cleaver, as before, and two cleavers still combine. The server test `nmd_cleaver_anvil` checks it.

**Biolith fix** (1.2.0). No Man's Land swaps its biomes in for parts of vanilla ones through Biolith, and the order of
each vanilla biome's list (Boreal, Maple, Autumnal Forest and the forest itself, say) decides which sits where. Biolith
3.0.14 shuffles those lists with one shared random, going through them in a hash map's order that changes from launch
to launch, so two new worlds with the same seed placed No Man's Land's biomes differently. A mixin
(`hardcoded-mod/src/main/java/com/hardcoded/mixin/BiolithReplacementOrderMixin.java`, with `worldgen/StableBiomeOrder`)
sorts each list by name and shuffles it with the world seed and the vanilla biome's name. Biolith stores the order in
the world (`data/biolith_overworld_state.dat`), so worlds made before keep theirs. The server test
`biolith_stable_order` checks it.

**Ice and Fire fix** (1.3.0). Ice and Fire starts a dragon roost at the top of the world surface, water included, and
never looks at what is there, so on a lake or a sea shore the roost's bowl of scorched or frozen ground was built at
the water's surface, with water under it. A mixin
(`hardcoded-mod/src/main/java/com/hardcoded/mixin/DragonRoostDryGroundMixin.java`) refuses a start with water at the
roost's centre, or under more than half of its smallest circle (radius 12), which keeps roosts off small islands too.
The placement cell then gets another roost type if its biome allows one, or none. The open sea, the Nether and the
End are kept out by biome tags (see Notes). The server test `iaf_roosts_dry` checks it.

## Overrides that can break when a mod updates

The pack replaces some of other mods' data. After updating one of these mods, compare its own files with ours and
run the tests.

- **No Man's Land**:
  - `kubejs/data/nomansland/nomansland/worldgen/ore_vein/`: siltstone off, the coal vein's filler, plain gold
    ore in the badlands gold vein made Spelunkery's.
  - `config/nomansland-common.toml`: `genericCavesBiomes = false`, so the underground keeps the surface biome.
  - A new NML biome must be added to the Ice and Fire, Spelunkery and Dungeon Crawl biome tags in `kubejs/data/`,
    and to Dungeon Crawl's mappings (the tests fail until it is). A new NML wood needs a staff in
    `kubejs/startup_scripts/hex_staffs_nml_woods.js`.
- **Trinkets and Baubles**: `kubejs/data/trinketsandbaubles/curios/entities/shipin.json` replaces its list of player
  slots with ring, body, belt, hands and necklace (it would also add bracelet, which none of its items use, and Curios'
  generic curio slot, whose only items fit every other slot too). If it renames that file, its own list applies again
  (the tests fail).
- **L_Ender's Cataclysm**: `kubejs/data/cataclysm/curios/entities/slots.json` replaces its list of player slots with
  head, necklace, hands and feet (it would also add rings, waist and talisman). Its ring, belts and skull are tagged
  into ring, belt and charm instead (`kubejs/server_scripts/cataclysm.js`). The boss trinkets hang on its boss loot
  tables (`cataclysm:entities/<boss>`); if it renames one, that trinket stops dropping (the tests fail).
- **Curios hands slot**: Cataclysm and Artifacts both ask for two hands slots, and Curios takes the largest size asked
  for. `kubejs/data/{cataclysm,artifacts}/curios/slots/hands.json` replace their files with one slot. A third mod
  asking for two, or a renamed file, brings two back (the tests fail).
- **Artifacts**: `config/artifacts/general.toml` and `items.toml` are its generated files with these changes only:
  rarity 2, campsites without light sources, and three items not generated as loot with their effects off (see
  below). After an update, let it regenerate them and reapply the changes.
- **Starter Kit**: the kits in `config/serilum/starterkit/kits/` hold the Tome with its books written out. After a
  guidebook change, rebuild them with `PROBES=make_kits bash tests/run.sh` and copy the files it names.
- **Spelunkery**:
  - `kubejs/startup_scripts/spelunkery_silver_ores.js` registers silver stone variants under Spelunkery's own IDs.
    If Spelunkery (or Oreganized) ever registers them itself, the game won't start: delete the script and
    `kubejs/data/spelunkery/loot_table/blocks/*_silver_ore.json`.
  - Its zinc ores generate only with Create, so since 2.0.0 there is no zinc (the tests fail if any appears).
  - Its silver pattern also dresses Ice and Fire's stone and deepslate silver ores, so silver looks alike in every
    rock: `kubejs/assets/iceandfire/textures/block/` holds the two textures, vanilla stone and deepslate under the
    pixels Spelunkery's silver ores colour silver (Spelunkery is LGPL-3.0). Only the look changes; scene `silver`
    rebuilds both and compares them pixel for pixel.
- **Ice and Fire**: silver ore placement (`kubejs/data/iceandfire/worldgen/`) and its biome tags. Its config's
  spawn weights do nothing; the weights live in its biome modifiers. Our tag files add to its own lists; since 2.2.2
  those also take in biomes by their `c:` tags (`c:is_cold`, `c:is_hot`, `c:is_swamp`, ...), so an update that
  changes them can change the NML biomes too (`tests/selftest/zz_iaf_biomes.js` lists what each one gets).
  They also take oceans, rivers, the Nether and the End out of its roosts, dragon caves and mausoleums (see Notes).
- **Dungeon Crawl**: `kubejs/data/dungeoncrawl/` gives each NML biome the dungeons of the vanilla biome it is
  closest to, as for Ice and Fire: its biome tag (`has_structure/dungeon`), and its dungeon type and theme mappings,
  which go by exact biome ID (`dungeon/biome_mappings/` and `theming/mappings/{primary,secondary}/`). Bayou takes
  the swamp's, as Dungeon Crawl's lists predate the mangrove swamp. If an update changes its own tag or mappings,
  the test `dc_nml_biomes` names the NML biomes that no longer match. Its chests become Lootr's by Lootr's own
  conversion (Dungeon Crawl has no Lootr code); `dc_lootr` generates a dungeon and checks them. Modrinth lists it as
  server-only, so `mods/dungeoncrawl.pw.toml` must stay `side = "both"`, or single-player worlds get no dungeons
  (client check `singleplayer_mods`).

- **Hex Casting loot in every chest**: the three files in `kubejs/data/hardcoded/loot_modifiers/hex_loot/` list
  chest tables by ID. A new mod with chests, or an update that adds or renames chest tables, leaves them without Hex
  loot until they are added there (or, if they aren't chests a player finds, to `HEX_SKIP` in
  `tests/selftest/zz_hex_loot.js`). The test `hex_loot_everywhere` names them. If Hex starts covering one of them
  itself, the test fails too (two scrolls or cyphers at once). Hex's own files for its 17 vanilla tables are
  replaced by halved copies in `kubejs/data/hexcasting/loot_modifiers/` (compare them after a Hex update): a file Hex
  adds or renames comes at its full rate, which the test also catches.
- **Mod Recipe Book**: the pack's own mod patches its private `JeiRecipeLookup.recipeId` (2.4.0). An update that
  changes it makes the fix stop applying, without an error; the client scene `recipebook` then fails
  (`anvil_uses_shown`). The server tests don't load it: run the client harness after updating Mod Recipe Book.
- **No Man's Delight**: the pack's own mod patches its bronze tier, the anonymous class in `BronzeMaterial` (2.2.0).
  An update that moves it makes the fix stop applying, without an error; the server test `nmd_cleaver_anvil` then
  fails if the cleaver still breaks the anvil.
- **Biolith**: the pack's own mod patches the shuffle in `DimensionBiomePlacement$ReplacementRequestSet.complete`
  (3.0.14). An update that changes it makes the fix stop applying (or fall back to Biolith's shuffle, with a warning
  in the log), without an error; the server test `biolith_stable_order` then fails.
- **Ice and Fire** (code): the pack's own mod patches `DragonRoostStructure.findGenerationPoint` (2.2.2). An update
  that renames it makes the fix stop applying, without an error; the server test `iaf_roosts_dry` then fails.
- **Jaden's Nether Expansion**: `kubejs/data/netherexp/advancement/nether/soul_sand_valley/big_brain_time.json`
  fixes the advancement's parent. 2.4.1 names `netherexp:nether/soul_sand_valley/brain_food`, which doesn't exist
  (the real one is `netherexp:nether/brain_food`), so the game dropped "Yeah, This is Big Brain Time" and logged
  "Couldn't load advancements". Upstream issue #354 (ThatJadenXgamer/Jadens-Nether-Expansion); drop the file once
  a release fixes the path. The server test `netherexp_big_brain_time` checks that it loads.
- **Falling Leaves Plus**: `kubejs/assets/nomansland/fallingleavesplus/leaves/` gives No Man's Land's untinted
  leaves (red maple, autumnal oak, pear fruit, yellow birch, pine, frosted) a fixed colour, the texture's average
  scaled to vanilla's darkness, and debris: twigs, acorns under autumnal oaks, cones under pines, snowflakes from
  frosted leaves, apples from apple trees. Without a file, a leaf block with no colour handler drops the default
  foliage green. Pale cherry's file switches Plus off there, as No Man's Land drops its own petals. Plus reads a
  `tint_color` array as [r, g, b, a]. A new NML leaf block needs a file and a row in the client scene `leaves`
  (check `leaves_nml_colours`).
- **Enhanced Celestials 2** (the blood moon, see below): `kubejs/data/enhancedcelestials2defaultlunarevents/`
  replaces the blood moon's list of modifiers (`event/blood_moon.json`, without its chat messages and sleep block)
  and every event's `event_probability` file (no dimensions, so EC2 schedules nothing itself). After an update,
  compare the blood moon's own list with ours. An event it adds, or a renamed probability file, would come back on
  EC2's schedule (test `blood_moon_probabilities`). The scripts use EC2's API (2.0.3.4:
  `EnhancedCelestials.lunarForecastWorldData`, and the forecast's `insertLunarEvent` and
  `currentLunarEventHolder`); if it changes, the tests `blood_moon_live` and `blood_moon_wrong_mobs` fail.
- **The player guide's advancements** (see below) lean on other mods' data and code:
  - Grendel: `kubejs/data/grendel/advancement/grendel/` moves its two advancements into the Hardcoded tab (new parent
    and text, the same criterion `grendel`, which Grendel's code awards by that name).
  - Hex Casting and Ice and Fire: the Hexal steps hang under `hexcasting:root` and `hexcasting:enlightenment`,
    Dragonrider under `iceandfire:iceandfire/dragon_egg`. If an update renames one, what hangs under it doesn't
    load at all; the server test `guide_tree` lists it as missing.
  - You're in Grave Danger: `kubejs/startup_scripts/hardcoded_graves.js` listens to its `GraveClaimEvent`; the
    server test `guide_grave` claims a real grave.
- **Keys** (`config/defaultoptions/keybindings.txt`, read by Default Options): the pack's default keys, one line per
  key it changes (`key_<name>:<key>`); every other key keeps its mod's default. No two bound keys collide:
  - Voice Chat's menu is on B: V belongs to Cataclysm's Cursium boots.
  - Unbound: every JEI key (JEI is hidden; Mod Recipe Book reads JEI's recipes but none of its keys, so a player who
    switches the book's "hide JEI" off has to bind them), every Trinkets and Baubles key (they belong to the mana
    items, the Dragon's Eye and the races the pack leaves out), Curios (its inventory button stays), TreeChop's
    settings (sneaking already breaks a single log), Cataclysm's general ability (nothing reads it in 3.33), Voice
    Chat's group, disable and hide-icons keys (all in its menu), UnionLib's and KubeJS's screens, Placebo's
    supporter cosmetics and vanilla's creative hotbar keys.
  - Ice and Fire's dragon keys and Cataclysm's armor keys keep their own defaults.
  - Default Options sets the defaults (Reset in Controls goes to them) and moves a key still on its old default; a
    player's own choices stay. Client scene `keys` checks the layout and that nothing collides; `run-client.sh`
    checks that every line matched a key, so a key a mod update renames fails it. The file takes no comments:
    Default Options skips any other line with a warning.

## Deliberate, though they look like mistakes

- No Create, no recipe viewer and no quest book (removed in 2.0.0). Create didn't fit the pack's mysterious, eerie
  mood, and JEI was only there for Create. JEI is back, but only as Mod Recipe Book's engine (below),
  with nothing of its own on screen. The player guide is the Cryptic Journal plus advancements (2.3.0):
  - The **Hardcoded** tab (`kubejs/data/hardcoded/advancement/`) holds only what is the pack's own: the dark, the
    last villagers, and the step from villagers into Hex. Other mods' tabs cover their own systems. The pack's
    steps for a mod with no tab of its own hang in the tab of the mod it extends: Hexal's in Hex Casting's, and
    "ride a dragon" in Ice and Fire's.
  - Descriptions say what to do, never how; the screen shows an advancement only once the player is within two
    steps of it. Toasts for all, chat only for goals and challenges.
  - Most of them were the quest book's steps, kept as hidden advancements from 2.0.0 on, so the guide arrived with
    players' progress already in it. They are granted by `kubejs/server_scripts/hardcoded_quests.js`,
    `kubejs/startup_scripts/hardcoded_hex_quests.js` (spells) and `kubejs/startup_scripts/hardcoded_graves.js`
    (Grave Danger). First Trade, A Second Chance and No Rest also count the vanilla advancements for the same
    things, for players from before.
  - The journal's unlocks hang under `hardcoded:journal/root`, which has no display, so they show on no tab.
- The map is Antique Atlas, an item: it isn't kept on death (the grave holds it), and losing it loses that map.
  Copies made from it (atlas + empty atlas) share one map. Xaero's World Map left in 2.0.0.
- New players get no guidebooks on joining; they choose a starting kit instead (Starter Kit,
  `config/serilum/starterkit/`). Adventurer: the Cryptic Journal (first hotbar slot, so it's in hand on joining),
  the Akashic Tome holding the other guidebooks, an empty Antique Atlas, a recovery compass and a backpack on the
  hotbar, not worn, so it isn't missed. Fairy: the journal, the Tome, an empty atlas, and the Fairy race for good:
  Trinkets and Baubles' Fairy Dew effect, endless and hidden, the same effect its Ring of Fairies gives while worn, so
  the ring slot stays free. Starter Kit tags the player with the kit's name, and `kubejs/server_scripts/starting_kits.js` puts the
  effect back if anything removes it. Wretch: nothing. The atlas goes in empty: using it gives the player a map of
  their own (a numbered atlas in a kit file would give every player the same one). Players from before the kits get
  none (same script). Hex Casting's join gift is disabled by an advancement that never fires, Tide's by
  `giveJournal: false`. Everything in `kubejs/data/yigd/tags/item/natural_soulbound.json` is kept on death, books
  crafted on their own included. That tag includes Spelunkery's `spelunkery:keep_on_death` (the recovery
  compass), because the graves mod takes the inventory before Spelunkery's own keep-on-death gets to run.
- The Cryptic Journal's IDs don't contain its name (book `patchouli:hardcoded_guidebook`, recipe
  `hardcoded:hardcoded_guidebook`), so a rename only touches the name in its `book.json`, the titles in
  `kubejs/data/hardcoded/advancement/journal/` and the description in `hardcoded-mod/gradle.properties` (rebuild
  it). Changing an ID turns journals already in worlds into blank books.
- The journal's First Pages are open from the start; every other entry unlocks when the player runs into what it
  describes. Its entries explain the Akashic Tome, the backpack, the recovery compass and the recipe book (how
  recipes appear, Shift + right-click for an item's uses, an anvil's work once one has been held), kept minimal on
  purpose (show, don't tell), and name keys with Patchouli's key codes (`$(k:use)`), so they show each player's own
  bindings. The recipe book's Shift and right-click are named as they are: Mod Recipe Book reads those keys
  themselves, not a binding. The journal comes on its own, not inside the Tome, so the Tome's instructions aren't
  locked inside the Tome; players can file it in themselves.
- Mod Recipe Book is the recipe book (inventory, crafting table, furnaces, brewing stand). A recipe appears once the
  player has held every ingredient and the block it is made in (its defaults), so it also shows mods' recipes that
  never reach the vanilla book, like Cataclysm's. It draws recipes with JEI, which is why JEI is installed. Its
  `hideJei` setting (on by default, in `config/modrecipebook-categories.json`, which the pack doesn't ship) gives
  container screens no JEI screen properties, so JEI shows no item list or buttons and its lookup keys and click
  areas do nothing. A player can switch that off in the book's settings and get JEI's full list back. The client
  scene `recipebook` checks that JEI stays hidden and that a held Cataclysm ingot unlocks its nugget recipe.
- Anvil recipes (repairs, combining, enchanted books, Apothic Enchanting's Prismatic Web, Scrap Tome and anvil repair)
  never appear in Mod Recipe Book's list: JEI makes them in code, and the list holds only data recipes. They show
  among an item's uses (Shift + right-click in the book) once the player has held an anvil, which the journal's
  Recipe Book entry hints. The anvil screen has no recipe book (Mod Recipe Book attaches only to screens with a
  vanilla recipe book, and to the brewing stand). Putting the book on the anvil screen, or anvil recipes in its list,
  would mean patching deep into Mod Recipe Book; left out (2026-12-17).
- Cataclysm recipes that nothing in game shows are in the journal's Spoils chapter: the Mechanical Fusion Anvil's
  fusions, the anvil's own crafting recipe (Cataclysm gives no recipe-book unlocks, though Mod Recipe Book now shows
  it once its ingredients have been held), the Altar of Amethyst's
  blessing and the Monstrous Helm's smithing. Each fusion has its own page, locked until the player has held one of
  its two parts (`kubejs/data/hardcoded/advancement/journal/fusion/`), so the entry fills in as they find things.
  The tests fail if a Cataclysm update adds, drops or changes a fusion the pages don't match.
- The journal's Hexes chapter covers what the Hex Notebook can't, as the pack adds it: so far the Mote Nexus
  terminal (the pack's own mod), unlocked by holding a Mote Nexus. It gives only the hidden controls (open, sneak to
  place against it, `@` in the search) and hints that records are joined by a spell.
- Hex Casting's chest loot (scrolls of great spells, ancient cyphers, lore pages) is in every chest a player can find,
  from any mod, at half Hex's default rates (halved 2026-12-18). Hex itself fills 17 vanilla tables, each with some
  of the three kinds; `kubejs/data/hexcasting/loot_modifiers/` replaces those files with halved copies, and
  `kubejs/data/hardcoded/loot_modifiers/hex_loot/` add every missing kind to the other tables. Scrolls keep Hex's
  count ranges (1 for ordinary chests, 2 to 5 for its richer tables) behind a 50% chance, since a count range is a
  whole number: a scroll in one ordinary chest in six instead of three. Cyphers and lore pages come at 20%, half
  Hex's `DEFAULT_CYPHER_CHANCE` and `DEFAULT_LORE_CHANCE`. Left out: pools
  that other tables pull in (adding there would double up), dispensers, pots (No Man's Land's cave pots are in every
  cave), trial spawner drops, Lootr's own tables, the bonus chest and Tide's fishing crates.
- Budding amethyst comes only from Flay a Mind on a villager. Apothic's infusion recipe is switched off by an
  override whose load condition is always false.
- Ice and Fire's safe zone around world spawn is 256 blocks (`config/iceandfire/iaf-common.json`; its default
  is 1000).
- Ice and Fire 2.2.2's wider biome lists are kept as they are on land, for playtesting: ice dragons in taigas and
  windswept hills, and dragons in the Bog and the Tropical Beach (NML tags them cold, hot or swampy).
- Not on water, in the Nether or in the End. Ice and Fire builds a dragon roost, a dragon cave or a mausoleum at the
  top of whatever is there, water included, and its lists take in oceans, the Nether and the End (through `c:is_cold`
  and `c:is_hot`). So roosts and mausoleums floated on the sea, caves lay under it (some open to it), fire dragons
  roosted on the Nether's bedrock roof (and broke holes in it), and ice dragons, their caves and mausoleums were in the
  End. Our tags (`structure_gen/*_roost`, `*_cave` and `mausoleum`, with NeoForge's `remove`) take oceans, the Nether
  and the End out of all three, and rivers out of roosts and mausoleums. Caves may lie under rivers.
  - Lakes and sea shores inside land biomes are the pack's own mod's job (Ice and Fire fix, above): no roost starts
    with water at its centre or under more than half of its smallest circle.
  - On the test seed, within a 6 km square: roosts 130 → 39 (about 0.9 per km²; 45 after the tags, 39 after the mod),
    caves 72 → 30, mausoleums 29 → 1. Dry ones on land are unchanged; that seed has little cold land
    (`PROBES=roost_density`, `PROBES=roost_water`).
  - Left alone: beach structures (cyclops caves, gorgon temples) and some pixie villages start in shallow water.
- Nine of the ten switches Ice and Fire 2.2.2 added off by default are on, for playtesting (`iaf-common.json`; the
  values that go with them are the mod's defaults, written out so they can be tuned; the tests check all ten):
  - Ridden dragons and hippogryphs have flight stamina: climbing and hovering drain it, diving gives some back, it
    refills on the ground. Amphitheres fly at a constant speed with forced glides and climbs.
  - Sirens spawn on beaches (`#c:is_beach`) at night, at least 48 blocks from players and outside the safe zone, and
    are gone by morning.
  - Dragons on foot path around water. Sea horses ignore bubble columns.
  - The hydra heart's regeneration is one level weaker, and nothing above 75% health.
  - The deathworm gauntlet hits only what the player aims at, not everything in front of them.
  - Not unbreakable cosmetic armor (`armors.cosmeticArmorUnbreakable`, off): it would make silver, copper and
    deathworm armor unbreakable. It is read when items register, so changing it needs a restart.
  - Soft-block griefing (dragons break soft blocks when full griefing is off) does nothing here: griefing is on.
- Jade is left out on purpose.
- Backpack and elytra share one back slot.
- Falling Leaves Plus (for playtesting) drops leaves all year: it doesn't read Serene Seasons, though tinted
  leaves take the season's foliage colour (No Man's Land's untinted ones have fixed colours, see above). The
  seasonal alternative is cheaterpaul's Falling Leaves (NeoForge/Forge): none in spring, most in autumn.
- Puzzles Lib and Balm are client-only (`mods/puzzles-lib.pw.toml`, `mods/balm.pw.toml`; packwiz adds them for
  both sides): only client mods need them, Falling Leaves Plus and Default Options. A mod that needs one on the
  server too has to set it back to `both`.
- Spelunkery's silver variants give no XP (Ice and Fire's plain silver ore gives 2), like its other metal ores.
- Silver ore lies deeper than Ice and Fire puts it: y -48 to 48, densest at y 0
  (`kubejs/data/iceandfire/worldgen/placed_feature/silver_ore.json`, same amount). Ice and Fire's y -16 to 112,
  densest at y 48, filled the band where vanilla has almost no iron (y 56 to 80), so the first caves held more
  silver than iron, and its pickaxe mines nearly twice as fast as iron's. Now iron comes first and silver below it.
- Trinkets and Baubles' trinkets are boss loot. Each Cataclysm boss has a rare chance to drop one on top of its own
  loot: 15% per kill (the Amethyst Crab's Teddy Bear 5%), only when a player gets the kill, and Looting doesn't raise
  it (`kubejs/data/hardcoded/loot_modifiers/boss_trinkets/`, one file per boss; the list is in
  `kubejs/server_scripts/trinkets_and_baubles.js`). Its recipes are removed (no Glowing Ingots, so no reforging), its
  chest loot is off (`config/trinketsandbaubles-common.toml`). Night vision,
  free-flight, mana, race-potion and race-ring items stay out (the Fairy kit gives the Fairy race as an effect). The
  Fairy's flight is free on purpose; the Fairy pays in health, armor and attack.
- Players have one Curios slot of each kind, whichever mod adds it: back, belt, body, charm, feet, hands, head,
  informational, necklace and ring. There is no generic curio slot. Cataclysm's belts would open two talisman slots
  each; with no talisman slot on players they don't. Trinkets and Baubles' two inertia stones and Teddy Bear carry
  Curios' generic `curio` tag, which fits every slot; they go in the charm slot only instead.
- Artifacts are the general chest loot (Trinkets and Baubles stay for bosses). They are half as common as by default
  (`artifactRarity = 2`), and its underground campsites have no light sources, so caves stay dark for Grendel.
- Left out because they work around pack rules (`kubejs/server_scripts/cataclysm.js`, `config/artifacts/items.toml`):
  Night Vision Goggles (night vision), Scarf of Invisibility (zombies could wear it too), Helium Flamingo (flight),
  the Cursium Helmet (shows mobs through walls) and the Ignitium Elytra Chestplate (an elytra outside the back slot).
- Cataclysm's bosses run at their default health and damage. Apothic Attributes' armor formula already lets their big
  hits through netherite, and Hard difficulty multiplies them by 1.5.
- Cataclysm's desert village keeps its villager and iron golem, though there are no vanilla villages.
- The blood moon (Enhanced Celestials 2, 2.3.0) is unannounced: no chat message, only a red moon and sky and the
  event's music. Monsters come at 2.25 times the usual cap and spawn on the surface (light still keeps them off),
  and a zombie siege comes at 50% a night instead of 10%; with no vanilla villages, that means a player's own village
  of cured villagers. The pack picks the nights, not EC2 (`kubejs/startup_scripts/blood_moon.js`): only full moons,
  never before day 24, at least 24 days apart (at most every third full moon), then a 1 in 2 chance, so on average
  every fourth full moon. EC2's scheduler forgets past events at each of its 100-day years (two blood moons in a row
  were possible, or a world's first night), so its schedule is off, and so are its other moons (blue, harvest,
  super). Rain holds a blood moon off until the sky clears. EC2's sleep block is left out: Grendel forbids sleep
  anyway, and the block's message would name the event. EC2's client would download community translations and
  ask players in chat to help translate; `config/enhancedcelestials2core/translations.json` turns both off.
- Under the blood moon, 1 in 5 monsters that spawn naturally is wrong in one way: swift (35% faster), hardy (twice
  the health, harder to knock back), burning (on fire until dawn without harm, and sets what it hits on fire) or
  flickering (invisible for moments). Nothing labels them (`kubejs/startup_scripts/blood_moon_mobs.js`). This is the
  pack's take on infernal mobs: elites with names, affixes and loot didn't fit the mood.

## Known issue: crash on the loading screen

NeoForge 21.1.268's loader can crash at startup with a NullPointerException about `earlyWindowSquir`. It reads
`fml.toml` a second time while the loading screen is starting. It only happens when that read is unusually slow,
which once lasted about ten minutes on one PC. If it happens, set `earlyWindowControl = false` in the instance's
`config/fml.toml`. NeoForge's loading window is then replaced by Minecraft's own loading screen.

## Debug instance

`tests/tools/debug-instance.ps1` runs the pack as it is in this checkout, uncommitted changes included, in a
throwaway instance apart from Prism: to try changes before committing them, to find a culprit by leaving mods out, or
to try a test build of a mod. It runs `packwiz refresh` first (when packwiz is on the PATH), so new and changed files
are part of the pack. In PowerShell, from the checkout:

```
Set-ExecutionPolicy -Scope Process Bypass             # once per window, so it may run the script
.\tests\tools\debug-instance.ps1                      # the pack as it is now
.\tests\tools\debug-instance.ps1 -Drop clumps -Keep   # without Clumps; the instance, worlds included, stays
.\tests\tools\debug-instance.ps1 -Ref 0b37897         # the pack at a commit on GitHub instead
```

- The player is offline (`-Player`, default `Debug`): single-player and LAN only.
- Downloads are checked against their hashes and cached in `%LOCALAPPDATA%\hardcoded-debug` (`-Cache`); the first
  run takes about 1.5 GB. When the game exits, its logs and crash reports stay in `logs\<time>\` there, with
  `instance.txt` saying what ran (the checkout's commit, and whether it had uncommitted changes), and the instance is
  deleted.
- With `-Ref` the script needs nothing else from the repository, so it can be copied to another PC on its own.
- `Get-Help .\tests\tools\debug-instance.ps1 -Full` lists every option (`-Pack`, `-Add`, `-Memory`, `-JvmArgs` and
  the rest).
- The launch is built as in `tests/tools/client-setup.ps1` (the test client); a fix to one likely belongs in both.

## Tests

`tests/` holds a test suite that runs the pack on a local dedicated server (Windows, Git Bash):

```
bash tests/run.sh            # the pack as it is; exit code 0 when nothing failed
bash tests/run.sh control    # Hexal and Akashic Tome unpatched, no Hexal data fixes (expect failures)
```

- The first run builds `tests/work/` (git-ignored, about 600 MB): Java 21, the NeoForge server and the pack's
  server-side mods, checked against the hashes in `mods/*.pw.toml`. Later runs only fetch what changed.
- Each run also checks the Cryptic Journal's files, then starts a fresh world (seed
  `hardcoded-selftest`). The scripts in `tests/selftest/` print one `[SELFTEST] PASS|FAIL` line per check.
  Logs are kept in `tests/work/logs-<variant>/`.
- `PROBES=1` also runs the measurements in `tests/probes/` (dragon roost density, where Ice and Fire's structures
  start and whether on water, Antique Atlas, Cataclysm); `PROBES=roost_density` picks single ones by name.
  `NO_SILT_OVERRIDE=1` and `NML_CAVES_ON=1` are controls with No Man's Land's own worldgen back, and
  `NO_SILVER_DEPTH=1` one with Ice and Fire's own silver ore heights.
  `JVM_ARGS="..."` passes Java options to the server.
- `TRY_MODS="a.jar b.jar"` runs with mods that aren't in the pack, each replacing the pack's jar with the same mod
  ID; the pack's jars go back afterwards. `DROP_MODS="id id"` leaves the pack's mods with those mod IDs out for one
  run. `TRY_CONFIG=dir` copies config files over the pack's for one run.
- `PROBES=cataclysm_trial` measures Cataclysm and Artifacts: hits per armor set (dragons and bosses), slots, how
  often chests hold an artifact, structures near spawn, and Lootr in their chests.
- `tests/compare-logs.sh A B` diffs the warnings and errors of two runs.

### Client harness

`tests/run-client.sh` runs the pack's real client on this PC (a Minecraft window opens for a few minutes) and
plays scripted scenes, taking screenshots:

```
bash tests/run-client.sh                  # every scene; exit code 0 when no check failed and nothing crashed
SCENES=journal,atlas bash tests/run-client.sh
```

- `setup.sh client` builds `tests/work/client/`: NeoForge's client installed by its own installer, Minecraft's
  libraries and assets (SHA-1 checked), and the pack's mods minus server-only ones. The client is launched the
  way a launcher does it, with an offline player called Tester.
- Each run copies the pack's `config`, `kubejs` and `patchouli_books` fresh into the game folder, adds the scripts
  in `tests/client/`, and creates a new world (seed `hardcoded-selftest`, peaceful, commands on).
- `tests/client/00_harness.js` plays the scenes in the `scene_NN_<name>.js` files. They cover the title and pause
  screens (no UnionLib buttons), the default keys (scene `keys`: no two bound keys collide; the key file, which
  `run-client.sh` checks against Default Options' log), the first-join kit screen and the Adventurer kit, the Cryptic
  Journal (its locks for a new player, then every spread with every entry unlocked), the Akashic Tome and Hex Casting's
  guide, the Antique Atlas (opening it, and zooming with the mouse wheel; scene `atlasplay`: a marker placed with the
  atlas's buttons, the PNG export, which `run-client.sh` checks on disk, a cartography table, combining two atlases, the
  Nether), the Mote Nexus terminal (scene `nexus`: a filled Nexus opened by right-click, then search, sorting,
  scrolling, taking and putting in, crafting and the clear button), Mod Recipe Book (scene `recipebook`: JEI hidden, a
  recipe unlocked by a held item, anvil recipes among an item's uses after holding an anvil, the book open in the
  inventory), the player guide (scene `guide`: the Hardcoded and Hex Casting tabs, before and after granting all of
  them), Toggle Sprint (scene `sprint`: one tap locks sprinting; at low hunger the player only walks, on the server
  too), the dark at night with and without a torch in hand, falling leaves (scene `leaves`: Falling Leaves Plus under
  oak leaves, in late spring and in mid autumn, then under each of No Man's Land's leaves: their colours and debris, and
  pale cherry's own petals), silver ore (scene `silver`: Ice and Fire's stone and deepslate silver ores wear
  Spelunkery's silver pattern), a blood moon (scene `blood_moon`: started by EC2's command, the moon and the land at
  midnight), and leaving for a second world (scene `newworld`, last: the atlas starts blank there, with no biomes or
  markers from the first, and comes back whole on returning to the first world). `SCENES` picks scene files by name; the
  kit scene always runs, as Starter Kit's screen opens on every first join. The harness never moves the mouse (that
  would move this PC's cursor), so screenshots show no tooltips; scenes check tooltip text instead, and send wheel and
  clicks to the screen directly. Antique Atlas's buttons go by the mouse position the window last reported, so scene
  `atlasplay` reports one first, through the window's own cursor callback; the real cursor stays where it is.
- The harness runs as a startup script, and KubeJS holds the startup scripts' lock while a scene waits for its world
  to load. A startup script's native listener on something the server does often (ticks, spawns) then waits for
  that lock, and client and server hang on each other. So those listeners go in server scripts, calling functions
  that startup scripts put on `global` (as `server_scripts/blood_moon.js` does).
- Output goes to `tests/work/client-out/`: screenshots named `NN-<scene>-<name>.png`, the client and harness logs,
  any crash report, and `log-scan.txt` (the client log's errors and warnings, grouped). Checks print
  `[CLIENTTEST] PASS|FAIL` lines.
- `CLIENT_SIZE=WxH` (default 2560x1440) and `GUI_SCALE=n` (default 4) set the window; `JVM_ARGS` as for run.sh.
