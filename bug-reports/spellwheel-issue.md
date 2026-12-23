Where: https://codeberg.org/drtheo/hex-spell-wheel/issues

Title:
[1.21.1] 1.2.3 on NeoForge: doesn't load, never runs its client setup, and crashes on a book with unnamed pages

Body:

**Version:** Hex Spell Wheel 1.2.3 for NeoForge 1.21.1 (`spellwheel-forge-1.2.3+1.21.1.jar` from Modrinth), on
NeoForge 21.1.268, with Hex Casting 0.12.0 (pre-68). Three separate problems; each shows up once the one before it is
worked around. The third is in common code, so it may hit Fabric too.

**1. The jar isn't accepted**

The game doesn't get past the loading screen. NeoForge rejects the jar:

```
[Render thread/FATAL] [net.neoforged.fml.ModLoader/CORE]: Error during pre-loading phase: File mods\spellwheel-forge-1.2.3+1.21.1.jar is not a valid mod file
net.neoforged.neoforgespi.locating.InvalidModFileException: Illegal version number specified version (spellwheel-forge-1.2.3+1.21.1.jar)
```

After that, mod loading is broken, so the crash report usually blames whichever mod touches its config first (in
our pack, another mod's splash-text mixin: "Cannot get config value before config is loaded").

`META-INF/neoforge.mods.toml` in the published jar still says

```toml
version = "${version}"
```

The placeholder wasn't filled in when the jar was built, and the jar's manifest has no `Implementation-Version`
either, so NeoForge has no version to use.

**2. In a world, the game crashes as soon as the hotbar is drawn**

With the version filled in, the game starts, but on joining a world it crashes:

```
java.lang.NullPointerException: Cannot read field "itemHints" because the return value of "dev.drtheo.spellwheel.client.config.WheelClientConfig.get()" is null
	at TRANSFORMER/minecraft@1.21.1/net.minecraft.client.gui.Gui.handler$dfn000$spellwheel$renderSlot(Gui.java:5008)
	at TRANSFORMER/minecraft@1.21.1/net.minecraft.client.gui.Gui.renderSlot(Gui.java:1259)
	at TRANSFORMER/minecraft@1.21.1/net.minecraft.client.gui.Gui.renderItemHotbar(Gui.java:625)
```

Nothing on NeoForge calls `SpellWheelClient.init()`: the client entry point `SpellWheelForgeClient` only registers
the config screen. So the client config is never read, and the wheel's key and its tick handler are never
registered (the key is missing from Controls too).

**3. The wheel key crashes the game on a spellbook whose pages have no names**

With a written spellbook in hand (pages written by a hex, none renamed in an anvil), pressing the wheel key:

```
java.lang.NullPointerException: Cannot invoke "java.util.Map.get(Object)" because "names" is null
	at TRANSFORMER/spellwheel@1.2.3+1.21.1/dev.drtheo.spellwheel.client.ui.WheelScreen.buildPages(WheelScreen.java:95)
	at TRANSFORMER/spellwheel@1.2.3+1.21.1/dev.drtheo.spellwheel.client.ui.SingleWheelScreen.tryCreate(SingleWheelScreen.java:63)
	at TRANSFORMER/spellwheel@1.2.3+1.21.1/dev.drtheo.spellwheel.client.ui.WheelScreen.tryCreate(WheelScreen.java:41)
	at TRANSFORMER/spellwheel@1.2.3+1.21.1/dev.drtheo.spellwheel.client.WheelKeybinds.lambda$init$0(WheelKeybinds.java:25)
```

Hex only sets `HexDataComponents.SPELLBOOK_PAGE_NAMES` once a page has been named, so on most books
`stack.get(SPELLBOOK_PAGE_NAMES)` is null. `WheelScreen.tryCreate` passes it on unchecked, and
`SpellbookUtil.getPageName` calls `.get` on it the same way. `stack.getOrDefault(SPELLBOOK_PAGE_NAMES, Map.of())`
in both places would fix it.

**Workaround**

To try the wheel in our pack we patched the jar: `version = "1.2.3+1.21.1"` in `neoforge.mods.toml`; at the end of
`SpellWheelForgeClient`'s constructor `new SpellWheelForge(); SpellWheelClient.init();`; and an empty map in place
of null page names in those two methods. The extra `SpellWheelForge` is there because `WheelClientConfig.init()`
reads the config folder through `SpellWheel.get()`, which is set in `SpellWheelForge`'s constructor, and we didn't
want to depend on which of the mod's two `@Mod` classes NeoForge builds first. In the source, the fix for 2 is
probably just the `SpellWheelClient.init()` call, with `SpellWheel.init(...)` made sure to have run before it.

With the three changes the wheel worked in our tests: it opened on a written book, and choosing a page turned the book
to it. It logs "Hexcasting version 0.12.0 may be unsupported!", but the scroll packet it then picks (0.11.4's) is the
one Hex 0.12.0 pre-68 has, so that part works as it is. We'd gladly add the mod once a release fixes these.
