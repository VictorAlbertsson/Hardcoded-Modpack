For: https://github.com/IAFEnvoy/IceAndFire-CE/issues (the tracker named in the mod's neoforge.mods.toml)

Title:
Dragon roosts and mausoleums float on oceans; roosts, caves and mausoleums generate in the Nether and the End

Body:

**Version:** IceAndFire CE 2.2.2 for 1.21.1 (`IceAndFireCE-2.2.2-1.21.1-neoforge.jar`), NeoForge 21.1.268.

**What happens**

1. Dragon roosts and mausoleums generate on the open sea. A roost there is its bowl of frozen or scorched ground and its treasure pile at sea level, with water under it. One generated ice roost over a cold ocean has its silver pile at y 63 and 64, frozen dirt, gravel and stone from 62 down to 55, then 13 blocks of water (54 to 42) down to the seabed. Dragon caves generate under the sea, some reaching up through the seabed.
2. Fire dragon roosts and dragon caves generate in the Nether. The roosts sit on top of the bedrock roof, and building one replaces the roof's bedrock with charred gravel and dirt, so each leaves a hole in the roof.
3. Ice dragon roosts, dragon caves and mausoleums generate in the End, on the outer islands. Some mausoleums start at y 1, below islands or over the void.

**Cause**

The start height. `DragonRoostStructure.findGenerationPoint` and `DragonCaveStructure.findGenerationPoint` take their position from `getLowestYIn5by5BoxOffset7Blocks`, which reads the `WORLD_SURFACE_WG` heightmap, and that heightmap counts water as surface. Nothing checks for a fluid there. The mausoleum's jigsaw start is projected to `WORLD_SURFACE_WG` too. The roost piece then builds its shell down from that point, turning the water near the surface into ground, so over deep water the bowl floats.

The biome tags:
- `structure_gen/ice` lists `minecraft:frozen_ocean`, `minecraft:deep_frozen_ocean` and `minecraft:frozen_river`, and takes in `#c:is_cold`. In NeoForge's tags `c:is_cold` is `c:is_cold/overworld`, which has `cold_ocean`, `deep_cold_ocean` and the frozen oceans, plus `c:is_cold/end`, which has all five End biomes.
- `structure_gen/fire` takes in `#c:is_hot`: `c:is_hot/overworld` has `warm_ocean`, and `c:is_hot/nether` has all five Nether biomes.
- `structure_gen/mausoleum` takes in `#c:is_cold` too.
- The `*_roost` and `*_cave` tags are built from `structure_gen/fire`, `ice` and `lightning`, so they get all of the above.

A structure set takes part in every dimension whose biome source has a biome its structures allow, so the Nether places `dragon_roost` and `dragon_cave`, and the End places those and `mausoleum`.

**Evidence**

From a modpack's test world (seed `hardcoded-selftest`, with other worldgen mods, such as No Man's Land; the biome tags and start logic above are Ice and Fire's and NeoForge's own). For every placement cell within 3 km of spawn, the structure's own `findValidGenerationPoint` was asked where it would start, and the heightmaps were read there:

- Overworld: 91 of 130 roosts start on water, 85 of them in ocean biomes (32 deep cold, 15 cold, 15 deep frozen, 10 frozen, 13 warm). 28 of 29 mausoleums start on the sea. 42 of 72 dragon caves lie under oceans.
- The Nether: 70 fire dragon roosts within 1500 blocks of 0, 0, all on the roof, and 55 dragon caves.
- The End: 84 ice dragon roosts, 55 dragon caves and 85 mausoleums within 3 km.

One ocean roost and one Nether roost were generated and their columns read block by block, giving the results under "What happens". In this pack the Nether is taller than vanilla (another mod), so its roof is at y 191; with the vanilla Nether I'd expect the roosts on its roof at 128, but I haven't tried that.

**Reproduction**

Past `dangerousDistanceLimit` from world spawn:
1. Overworld: `/locate structure iceandfire:ice_dragon_roost` near cold or frozen oceans, or `/locate structure iceandfire:mausoleum`. Many results are out at sea.
2. Nether: `/execute in minecraft:the_nether run locate structure iceandfire:fire_dragon_roost`, then go up to the roof there.
3. End: `/execute in minecraft:the_end run locate structure iceandfire:mausoleum` (or `ice_dragon_roost`).

**Suggested fix**

Tags: use the overworld parts, `#c:is_cold/overworld` and `#c:is_hot/overworld`, not `#c:is_cold` and `#c:is_hot`, in the structure tags. Keep oceans out of roosts, caves and mausoleums, and rivers out of roosts and mausoleums: drop the explicit ocean and frozen river entries. The `c:` overworld tags bring in oceans too, so either list biomes rather than take in `c:` tags, or use NeoForge's `remove` list, which is what our pack does now:

```json
{
  "values": [],
  "remove": ["#minecraft:is_ocean", "#minecraft:is_river", "#minecraft:is_nether", "#minecraft:is_end"]
}
```

(as `structure_gen/fire_roost.json`, `ice_roost.json`, `lightning_roost.json` and `mausoleum.json`; the `*_cave.json` files without the river entry).

Code: lakes and sea shores inside land biomes still put roosts on water: in our test world, 6 of the 45 roosts left after the tag change had water at their centre. Refusing a start over water fixes that. We patch it in a mixin at the return of `DragonRoostStructure.findGenerationPoint`. Our mixin first tests the biome at the start, as `Structure.isValidBiome` does right after: most starts fail that test, and reading the terrain at 9 points for each of them tripled the time the start checks took. In the method itself, after the existing checks, it could be:

```java
BlockPos pos = getLowestYIn5by5BoxOffset7Blocks(context, rotation);
// ... the chance, spawn distance and height checks ...
Holder<Biome> biome = context.biomeSource().getNoiseBiome(QuartPos.fromBlock(pos.getX()), QuartPos.fromBlock(pos.getY()),
    QuartPos.fromBlock(pos.getZ()), context.randomState().sampler());
if (!context.validBiome().test(biome)) return Optional.empty(); // the game would drop it anyway
if (isWet(context, pos.getX(), pos.getZ())) return Optional.empty();
int wet = 0;
for (int i = 0; i < 8; i++) {
    double angle = i * Math.PI / 4;
    if (isWet(context, pos.getX() + (int) Math.round(12 * Math.cos(angle)),
              pos.getZ() + (int) Math.round(12 * Math.sin(angle)))) wet++;
}
if (wet > 4) return Optional.empty(); // mostly water around it: a small island

private static boolean isWet(Structure.GenerationContext context, int x, int z) {
    ChunkGenerator generator = context.chunkGenerator();
    return generator.getBaseHeight(x, z, Heightmap.Types.WORLD_SURFACE_WG, context.heightAccessor(), context.randomState())
        > generator.getBaseHeight(x, z, Heightmap.Types.OCEAN_FLOOR_WG, context.heightAccessor(), context.randomState());
}
```

12 is the smallest roost radius (`12 + random.nextInt(8)` in `DragonRoostPiece.postProcess`).

---

Found and written up with an AI assistant (Claude Code), from the 2.2.2 jar (bytecode and data files) and a modpack's test world. The tag fix and the check above are what the pack runs now, tested there; they haven't been tried in a build of Ice and Fire itself.
