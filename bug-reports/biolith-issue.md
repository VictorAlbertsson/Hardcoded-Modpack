Title:
Same seed gives different biome replacements after a game restart (replacement order is shuffled in HashMap order)

Body:

**Version:** Biolith 3.0.14 on NeoForge 1.21.1 (21.1.268), with No Man's Land 1.6.3 as the only mod using Biolith. The same code is on `1.21.1` and `main`.

**What happens**

New worlds created with the same seed and the same mods don't get the same replacement biomes. Terrain and the vanilla parts of the world are identical, but the replacements land in different places: one forest patch is `nomansland:boreal_forest` in one world and `nomansland:maple_forest` plus vanilla forest in the other. Sub-biomes using an `alternate` criterion flip with them, because `AlternateCriterion` reads the same bands through `getReplacementPair`.

**Cause**

`DimensionBiomePlacement.serverReplaced` creates one `seedRandom = new Random(seed)` and then completes every `ReplacementRequestSet` with `replacementRequests.forEach(...)`. Each `complete()` calls `Collections.shuffle(requests, seedRandom)`, so the band order a target gets depends on how many random numbers the targets before it used.

`replacementRequests` is a `HashMap` keyed by `ResourceKey` (`RegistryKey` in Yarn). `ResourceKey` is interned and doesn't override `hashCode`, so the map hashes by identity, and identity hash codes change from one JVM launch to the next. The targets are completed in a different order on each launch, and with the same seed each target gets a different shuffle.

Two more things feed the shuffle that aren't fixed by the seed:
- the list's starting order is registration order;
- after `reopen()`, the starting order is the previous world's sorted order. So even a second world created in the same session can come out differently.

Saved worlds are fine: `BiolithState` restores the saved order and the requests are sorted by it. The problem only shows in new worlds. One side effect does reach saved worlds: `BiolithState.writeState()` is never called and the state is only marked dirty, so it's written with the world's next save. A new world that crashes before its first save can have chunks on disk but no saved order. The next launch then picks a new order, leaving biome seams at the old chunks' edges.

**Evidence**

Two new worlds with seed `hardcoded-selftest`, created a few minutes apart in separate launches: one on a dedicated server, one in singleplayer with the same mods plus client-only ones. Their `data/biolith_overworld_state.dat` lists, as target: bands from low to high noise (`vanilla` = `biolith:vanilla`, all others `nomansland:`):

```
World 1                                         World 2
grove: maple_grove, vanilla                     old_growth_birch_forest: old_growth_forest, vanilla
old_growth_birch_forest: vanilla, old_growth_.. grove: vanilla, maple_grove
snowy_taiga: frozen_woods, vanilla              dark_forest: dark_swamp, vanilla, old_growth_forest
forest: boreal_forest, vanilla, maple_forest,   mangrove_swamp: vanilla, bog, bayou
        autumnal_forest                         meadow: lavender_field, vanilla
taiga: vanilla, boreal_forest, dark_taiga       savanna: vanilla, prairie
snowy_plains: vanilla, frozen_woods             taiga: dark_taiga, boreal_forest, vanilla
dark_forest: dark_swamp, vanilla, old_growth_.. jungle: vanilla, bayou
mangrove_swamp: bog, vanilla, bayou             snowy_plains: vanilla, frozen_woods
jungle: bayou, vanilla                          swamp: dark_swamp, bog, vanilla
swamp: vanilla, dark_swamp, bog                 forest: maple_forest, vanilla, autumnal_forest,
savanna: prairie, vanilla                               boreal_forest
meadow: vanilla, lavender_field                 snowy_taiga: vanilla, frozen_woods
```

The targets are listed in a different order, which is the `HashMap` iteration order (the state is a `LinkedHashMap` filled in completion order). 10 of the 12 targets have a different band order. Two earlier dedicated-server runs with identical mods also mapped the same spawn area with a different forest replacement.

**Reproduction**

1. Install Biolith and a mod that adds replacements, such as No Man's Land.
2. Create a world with a fixed seed. Run `/biolith describe` at a few forest or taiga positions, or keep `data/biolith_overworld_state.dat`.
3. Quit the game completely, start it again and create another world with the same seed.
4. Compare. The orders, and the biomes at the same positions, usually differ; with several targets, nearly always.

**Suggested fix**

Make each target's shuffle depend only on the seed, the target and its requests, not on the other targets or the list's history. In `ReplacementRequestSet.complete()`, instead of `Collections.shuffle(requests, seedRandom)`:

```java
requests.sort(Comparator.comparing(request -> request.biome.identifier()));
Collections.shuffle(requests, new Random(world.getSeed() ^ target.identifier().hashCode()));
```

The id's `hashCode()` is string-based and stable. (Names as on `main`; on `1.21.1` the calls are `getValue()`.) A per-target random also keeps a target's order from changing when another mod adds or removes replacements for a different biome. Existing worlds keep their layout, since the saved order still wins.

A smaller change, iterating `replacementRequests` sorted by key and sorting each list before the shuffle, would also make it deterministic, but each target's order would still depend on the other targets.

Separately, saving the state right after `serverReplaced` (calling `writeState()`) would close the crash case above.

---

Found and written up with an AI assistant (Claude Code), from the decompiled 3.0.14 jar and the saved state of two test worlds. The same-session case and the crash case come from reading the code and weren't observed; the suggested fix hasn't been compiled or tested.
