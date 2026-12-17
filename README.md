# Hardcoded

A packwiz modpack for Minecraft 1.21.1 on NeoForge 21.1.268, exported for Modrinth and Prism. This file, `TODO.md`,
`tests/`, `hardcoded-mod/` and `antique-atlas-mod/` are for maintaining the pack; `.packwizignore` keeps them out of it.

## Working on the pack

- Run `packwiz refresh` after any change, then `packwiz modrinth export`. Root-level folders are pack content too
  (`patchouli_books/`), and exports (`*.mrpack`) are ignored by git.
- `.gitattributes` turns off line-ending conversion, so files keep the exact bytes `index.toml` hashed.
- Run the test suite (below) before every release and after every mod update.

## Bundled jars

Eight jars in `mods/` ship as files instead of Modrinth downloads. They won't update through packwiz.

| Jar | Where it comes from |
|---|---|
| `hexcasting-…-0.12.0-devel-pre-68` | Hex Casting has no 1.21.1 release. CI build 68 from ci.blamejared.com (petrakat/Hexcasting, 1.21). HexJSNeo on Modrinth is built for pre-68: bump the two together. |
| `paucal-0.7.1-pre-27` | Hex Casting's library, pre-release from maven.blamejared.com (at.petra-k:paucal). |
| `hexal-…-motefix` | Unofficial 1.21.1 port of Hexal (github.com/y9dev/Hexal, release v1.21.1-port.1), **patched**: the stub `OperatorMoteAdd.operate`, which crashed when a hex added two motes, is removed. The original jar, the patch tool and how to redo the patch are in `../hardcoded-originals`. |
| `moreiotas-…-0.1.0-7` | Unofficial 1.21.1 port that Hexal needs, from the same porter's maven (y9dev.github.io/hex-maven). |
| `grendel-2.0.1` | Our own mod. Source in `../grendel`. |
| `hardcoded-1.0.0` | The pack's own code-free mod (NeoForge's `lowcodefml` loader). It only registers the mod ID `hardcoded` with the display name "Hardcoded", so the pack's namespace (its KubeJS items, the Cryptic Journal in the Akashic Tome's tooltip) shows a proper name. Source in `hardcoded-mod/`; rebuild with `hardcoded-mod/build.ps1`. |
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

`antique-atlas-mod/` and `hardcoded-mod/` are Git submodules: each is its own repository on GitHub, and this repo
records which commit of each the pack uses.

- Clone with `git clone --recurse-submodules <url>`, or run `git submodule update --init` in an existing clone.
  `.gitmodules` uses HTTPS URLs (both repos are public).
- To change a mod, commit in its folder and push there. Then `git add <folder>` here and commit, so the pack points
  at the new commit. Rebuild the jar with the folder's `build.ps1` and run `packwiz refresh`: the jar in `mods/` is
  what ships.
- Pushes from the submodules go over SSH (each has a `pushurl`), through Windows' SSH client (`core.sshCommand`):
  Git Bash's own SSH can't reach the key in Windows' agent. Fetches use HTTPS.
- `git submodule update --remote` moves both to the latest commit of their branch (`hardcoded` and `main`, set in
  `.gitmodules`).
- Neither folder, nor `.gitmodules`, is part of the pack (`.packwizignore`).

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

`hardcoded-mod/` is the source of `mods/hardcoded-<version>.jar`, the pack's own mod with the mod ID `hardcoded`. It
has no code (NeoForge's `lowcodefml` loader) and only gives the pack's namespace (its KubeJS items, the Cryptic
Journal in the Akashic Tome's tooltip) the display name "Hardcoded". The folder is a submodule:
github.com/VictorAlbertsson/Hardcoded-Mod, branch `main`. Build the jar with `hardcoded-mod/build.ps1`, then run
`packwiz refresh`.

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
- **Ice and Fire**: silver ore placement (`kubejs/data/iceandfire/worldgen/`) and its biome tags. Its config's
  spawn weights do nothing; the weights live in its biome modifiers. Our tag files add to its own lists; since 2.2.2
  those also take in biomes by their `c:` tags (`c:is_cold`, `c:is_hot`, `c:is_swamp`, ...), so an update that
  changes them can change the NML biomes too (`tests/selftest/zz_iaf_biomes.js` lists what each one gets).

- **Hex Casting loot in every chest**: the three files in `kubejs/data/hardcoded/loot_modifiers/hex_loot/` list
  chest tables by ID. A new mod with chests, or an update that adds or renames chest tables, leaves them without Hex
  loot until they are added there (or, if they aren't chests a player finds, to `HEX_SKIP` in
  `tests/selftest/zz_hex_loot.js`). The test `hex_loot_everywhere` names them. If Hex starts covering one of them
  itself, the test fails too (two scrolls or cyphers at once).

## Deliberate, though they look like mistakes

- No Create, no recipe viewer and no quest book (removed in 2.0.0). Create didn't fit the pack's mysterious, eerie
  mood, and JEI was only there for Create. JEI is back, but only as Mod Recipe Book's engine (below),
  with nothing of its own on screen. The player guide is to be rebuilt on the Cryptic Journal and advancements:
  the hidden advancements in `kubejs/data/hardcoded/advancement/` (caving, dragons, gear, hex, hexal, villagers,
  world) are the old quest book's steps, still granted by `kubejs/server_scripts/hardcoded_quests.js` and
  `kubejs/startup_scripts/hardcoded_hex_quests.js`, so players' progress is recorded for that guide.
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
  `kubejs/data/hardcoded/advancement/journal/` and the description in `hardcoded-mod/` (rebuild it). Changing an ID
  turns journals already in worlds into blank books.
- The journal's First Pages are open from the start; every other entry unlocks when the player runs into what it
  describes. Its entries explain the Akashic Tome, the backpack and the recovery compass, kept minimal on purpose
  (show, don't tell), and name keys with Patchouli's key codes (`$(k:use)`), so they show each player's own
  bindings. The journal comes on its own, not inside the Tome, so the Tome's instructions aren't locked inside the
  Tome; players can file it in themselves.
- Mod Recipe Book is the recipe book (inventory, crafting table, furnaces, brewing stand). A recipe appears once the
  player has held every ingredient and the block it is made in (its defaults), so it also shows mods' recipes that
  never reach the vanilla book, like Cataclysm's. It draws recipes with JEI, which is why JEI is installed. Its
  `hideJei` setting (on by default, in `config/modrecipebook-categories.json`, which the pack doesn't ship) gives
  container screens no JEI screen properties, so JEI shows no item list or buttons and its lookup keys and click
  areas do nothing. A player can switch that off in the book's settings and get JEI's full list back. The client
  scene `recipebook` checks that JEI stays hidden and that a held Cataclysm ingot unlocks its nugget recipe.
- Cataclysm recipes that nothing in game shows are in the journal's Spoils chapter: the Mechanical Fusion Anvil's
  fusions, the anvil's own crafting recipe (Cataclysm gives no recipe-book unlocks, though Mod Recipe Book now shows
  it once its ingredients have been held), the Altar of Amethyst's
  blessing and the Monstrous Helm's smithing. Each fusion has its own page, locked until the player has held one of
  its two parts (`kubejs/data/hardcoded/advancement/journal/fusion/`), so the entry fills in as they find things.
  The tests fail if a Cataclysm update adds, drops or changes a fusion the pages don't match.
- Hex Casting's chest loot (scrolls of great spells, ancient cyphers, lore pages) is in every chest a player can find,
  from any mod, at Hex's default rates. Hex itself fills 17 vanilla tables, each with some of the three kinds;
  `kubejs/data/hardcoded/loot_modifiers/hex_loot/` add every missing kind to the other tables: scrolls at count
  range 1 (a scroll in one chest in three, Hex's value for its ordinary chests), cyphers and lore pages at 40% (Hex's
  `DEFAULT_CYPHER_CHANCE` and `DEFAULT_LORE_CHANCE`). Hex's richer scroll tables keep their 2 to 5. Left out: pools
  that other tables pull in (adding there would double up), dispensers, pots (No Man's Land's cave pots are in every
  cave), trial spawner drops, Lootr's own tables, the bonus chest and Tide's fishing crates.
- Budding amethyst comes only from Flay a Mind on a villager. Apothic's infusion recipe is switched off by an
  override whose load condition is always false.
- Ice and Fire's safe zone around world spawn is 256 blocks (`config/iceandfire/iaf-common.json`; its default
  is 1000).
- Ice and Fire 2.2.2's wider biome lists are kept as they are, for playtesting: ice dragons in taigas and windswept
  hills, and dragons in some NML rivers, the Bog and the Tropical Beach (NML tags them cold, hot or swampy). On the
  test seed that is about 3.1 roosts per km², up from 1.4 with 2.1-beta.1 (`PROBES=roost_density`).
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
- Spelunkery's silver variants give no XP (Ice and Fire's plain silver ore gives 2), like its other metal ores.
- Trinkets and Baubles' trinkets are boss loot. Each Cataclysm boss has a rare chance to drop one on top of its own
  loot: 15% per kill (the Amethyst Crab's Teddy Bear 5%), only when a player gets the kill, and Looting doesn't raise
  it (`kubejs/data/hardcoded/loot_modifiers/boss_trinkets/`, one file per boss; the list is in
  `kubejs/server_scripts/trinkets_and_baubles.js`). Its recipes are removed (no Glowing Ingots, so no reforging), its
  chest loot is off (`config/trinketsandbaubles-common.toml`). Night vision,
  free-flight, mana, race-potion and race-ring items stay out (the Fairy kit gives the Fairy race as an effect). The
  Fairy's flight is free on purpose; the Fairy pays in health, armor and attack.
- Players have one Curios slot of each kind, whichever mod adds it: back, belt, body, charm, curio, feet, hands, head,
  informational, necklace and ring. Cataclysm's belts would open two talisman slots each; with no talisman slot on
  players they don't. Trinkets and Baubles' two inertia stones and Teddy Bear carry Curios' generic `curio` tag, which
  fits every slot; they go in the charm slot only instead.
- Artifacts are the general chest loot (Trinkets and Baubles stay for bosses). They are half as common as by default
  (`artifactRarity = 2`), and its underground campsites have no light sources, so caves stay dark for Grendel.
- Left out because they work around pack rules (`kubejs/server_scripts/cataclysm.js`, `config/artifacts/items.toml`):
  Night Vision Goggles (night vision), Scarf of Invisibility (zombies could wear it too), Helium Flamingo (flight),
  the Cursium Helmet (shows mobs through walls) and the Ignitium Elytra Chestplate (an elytra outside the back slot).
- Cataclysm's bosses run at their default health and damage. Apothic Attributes' armor formula already lets their big
  hits through netherite, and Hard difficulty multiplies them by 1.5.
- Cataclysm's desert village keeps its villager and iron golem, though there are no vanilla villages.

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
- Each run also checks the Cryptic Journal's files, then starts a fresh world (seed
  `hardcoded-selftest`). The scripts in `tests/selftest/` print one `[SELFTEST] PASS|FAIL` line per check.
  Logs are kept in `tests/work/logs-<variant>/`.
- `PROBES=1` also runs the measurements in `tests/probes/` (dragon roost density, Antique Atlas, Cataclysm); `PROBES=roost_density`
  picks single ones by name. `NO_SILT_OVERRIDE=1` and `NML_CAVES_ON=1` are controls with No Man's Land's
  own worldgen back. `JVM_ARGS="..."` passes Java options to the server.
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
  screens (no UnionLib buttons), the first-join kit screen and the Adventurer kit, the Cryptic Journal (its locks
  for a new player, then every spread with every entry unlocked), the Akashic Tome and Hex Casting's guide, the
  Antique Atlas (opening it, and zooming with the mouse wheel), Mod Recipe Book (scene `recipebook`: JEI hidden, a
  recipe unlocked by a held item, the book open in the inventory), and the dark at night with and without a torch
  in hand. `SCENES` picks scene files by name; the kit scene always runs, as Starter Kit's screen opens on every
  first join. The harness never moves the mouse (that would move this PC's cursor), so screenshots show no
  tooltips; scenes check tooltip text instead, and send wheel and clicks to the screen directly.
- Output goes to `tests/work/client-out/`: screenshots named `NN-<scene>-<name>.png`, the client and harness logs,
  any crash report, and `log-scan.txt` (the client log's errors and warnings, grouped). Checks print
  `[CLIENTTEST] PASS|FAIL` lines.
- `CLIENT_SIZE=WxH` (default 2560x1440) and `GUI_SCALE=n` (default 4) set the window; `JVM_ARGS` as for run.sh.
