// Test server only. Ice and Fire in No Man's Land's biomes, as the loaded game resolves it (biome modifiers applied).
// The pack's kubejs/data/iceandfire/tags/worldgen/biome/ adds each NML biome to the Ice and Fire tags of the vanilla
// biome it is closest to, so Ice and Fire's mobs and their structures turn up there too. Since Ice and Fire 2.2.2 its
// own tags also take in biomes by their c: tags (c:is_cold, c:is_hot, c:is_swamp, ...), which gives some NML biomes
// more than their vanilla model; EXPECT includes that.
// iaf_nml_biomes: for every NML biome the overworld can generate, the Ice and Fire mobs that spawn there naturally, the
// mobs placed there once at chunk generation (spawn_* features, not the dragon skeletons) and the Ice and Fire
// structures allowed there are exactly as EXPECT says, and sapphire ore is placed only where ice dragons roost. An NML
// biome missing from EXPECT (a new one after an NML update) fails too.
// iaf_structure_places: no dragon roost, dragon cave or mausoleum in an ocean, a river (caves may be), the Nether or the
// End; see the check.
// iaf_roosts_dry: no dragon roost within about 3 km of spawn stands on water (the pack's own mod refuses those).
// Also printed, for reading: every NML biome's full Ice and Fire picture and every iceandfire:* biome tag.
ServerEvents.loaded(event => {
  const Registries = Java.loadClass('net.minecraft.core.registries.Registries')
  const MobCategory = Java.loadClass('net.minecraft.world.entity.MobCategory')
  const EntityType = Java.loadClass('net.minecraft.world.entity.EntityType')
  const server = event.server
  const access = server.registryAccess()
  const biomes = access.registryOrThrow(Registries.BIOME)
  const structures = access.registryOrThrow(Registries.STRUCTURE)
  const say = s => console.info('[SELFTEST] IAF ' + s)
  const short = id => String(id).replace('minecraft:', '')

  // NML biome -> [natural spawns, structures, mobs placed at generation], each sorted and space-separated.
  // The vanilla biome each takes after is in the comment.
  const OG = ['hippogryph troll', 'graveyard pixie_village', ''] // old_growth_birch_forest
  const FOREST = ['troll', 'graveyard pixie_village', ''] // forest
  const BEACH = ['troll', 'cyclops_cave gorgon_temple', ''] // beach
  const NONE = ['', '', ''] // cave biomes
  const EXPECT = {
    autumnal_forest: FOREST,
    bayou: ['amphithere troll', 'fire_dragon_cave fire_dragon_roost hydra_cave lightning_dragon_cave lightning_dragon_roost pixie_village',
      'spawn_stymphalian_bird'], // mangrove_swamp; amphitheres and pixies through its own jungle tag
    // A river (vanilla river gets nothing), but NML tags it c:is_swamp. No roost: the pack keeps roosts off rivers.
    blackwater_river: ['', 'hydra_cave lightning_dragon_cave', 'spawn_stymphalian_bird'],
    // swamp; NML also tags it c:is_cold, which adds ice dragons, mausoleums and liches.
    bog: ['dread_lich troll', 'hydra_cave ice_dragon_cave ice_dragon_roost lightning_dragon_cave lightning_dragon_roost mausoleum',
      'spawn_stymphalian_bird'],
    boreal_forest: FOREST,
    cave_depths: NONE,
    caves: NONE,
    dark_swamp: ['hippogryph troll', 'graveyard hydra_cave lightning_dragon_cave lightning_dragon_roost pixie_village',
      'spawn_stymphalian_bird'], // dark_forest + swamp
    // old_growth_spruce_taiga, which gets ice dragons, mausoleums and liches through c:is_cold since 2.2.2
    dark_taiga: ['dread_lich hippogryph', 'graveyard ice_dragon_cave ice_dragon_roost mausoleum pixie_village', ''],
    // a river, but c:is_hot and c:is_desert; no roost (rivers)
    desert_river: ['', 'fire_dragon_cave', 'spawn_death_worm'],
    // snowy_beach; white hippogryphs through c:is_icy
    frozen_shore: ['dread_lich hippogryph troll', 'cyclops_cave gorgon_temple ice_dragon_cave ice_dragon_roost mausoleum', ''],
    frozen_woods: ['dread_lich hippogryph troll', 'graveyard ice_dragon_cave ice_dragon_roost mausoleum', ''], // snowy_taiga
    lavender_field: ['hippogryph troll', 'fire_dragon_cave fire_dragon_roost graveyard', 'spawn_wandering_cyclops'], // meadow
    // its own jungle tag; fire dragons through c:is_hot; no roosts (rivers)
    lush_river: ['amphithere', 'fire_dragon_cave lightning_dragon_cave pixie_village', ''],
    maple_forest: FOREST,
    maple_grove: ['dread_lich hippogryph troll', 'graveyard ice_dragon_cave ice_dragon_roost mausoleum pixie_village', ''], // grove
    mud_beach: BEACH,
    old_growth_forest: OG,
    old_growth_forest_clearing: OG,
    old_growth_forest_edge: OG,
    prairie: ['', 'fire_dragon_cave fire_dragon_roost graveyard', 'spawn_wandering_cyclops'], // plains
    // beach; fire dragons through c:is_hot, and night sirens through c:is_beach (siren.beachSpawns; Mud Beach and Frozen
    // Shore aren't tagged c:is_beach)
    tropical_beach: ['siren troll', 'cyclops_cave fire_dragon_cave fire_dragon_roost gorgon_temple', ''],
  }

  // Every iceandfire:* biome tag, resolved.
  biomes.getTagNames().toList().forEach(tag => {
    const loc = tag.location()
    if (loc.getNamespace() != 'iceandfire') return
    const members = []
    biomes.getTag(tag).get().forEach(h => members.push(short(h.unwrapKey().get().location())))
    members.sort()
    say('TAG #' + loc + ' (' + members.length + '): ' + members.join(','))
  })

  const possible = server.overworld().getChunkSource().getGenerator().getBiomeSource().possibleBiomes()
  const iafStructures = structures.holders().toList().filter(s => s.key().location().getNamespace() == 'iceandfire')
  const problems = []
  let checked = 0

  biomes.holders().toList().forEach(holder => {
    const id = holder.key().location()
    if (id.getNamespace() != 'nomansland') return
    const biome = holder.value()
    const inOverworld = possible.contains(holder)
    const spawns = [], spawnsWeighted = []
    MobCategory.values().forEach(cat => {
      biome.getMobSettings().getMobs(cat).unwrap().forEach(sd => {
        const type = String(EntityType.getKey(sd.type))
        if (!type.startsWith('iceandfire:')) return
        spawns.push(type.replace('iceandfire:', ''))
        spawnsWeighted.push(type.replace('iceandfire:', '') + '(' + sd.getWeight().asInt() + ')')
      })
    })
    const features = [], mobFeatures = []
    biome.getGenerationSettings().features().forEach(set => set.forEach(f => {
      const key = f.unwrapKey()
      if (!key.isPresent() || key.get().location().getNamespace() != 'iceandfire') return
      const path = String(key.get().location().getPath())
      features.push(path)
      if (path.startsWith('spawn_') && !path.startsWith('spawn_dragon_skeleton')) mobFeatures.push(path)
    }))
    const structs = []
    iafStructures.forEach(s => { if (s.value().biomes().contains(holder)) structs.push(String(s.key().location().getPath())) })
    const tags = []
    holder.tags().toList().forEach(t => {
      const ns = t.location().getNamespace()
      if (ns == 'minecraft' || ns == 'c' || ns == 'iceandfire') tags.push(short(t.location()))
    })
    tags.sort()
    say('BIOME ' + id + (inOverworld ? '' : ' [not in the overworld]') + ' temp ' + biome.getBaseTemperature() +
      ' | spawns: ' + (spawnsWeighted.join(',') || '-') + ' | features: ' + (features.join(',') || '-') +
      ' | structures: ' + (structs.join(',') || '-') + ' | tags: ' + tags.join(','))

    if (!inOverworld) return
    const name = String(id.getPath())
    const want = EXPECT[name]
    if (!want) { problems.push(name + ' is not in EXPECT (new NML biome?)'); return }
    checked++
    const got = [spawns, structs, mobFeatures].map(list => list.sort().join(' '))
    const what = ['spawns', 'structures', 'mobs placed at generation']
    for (let i = 0; i < 3; i++) {
      if (got[i] != want[i]) problems.push(name + ' ' + what[i] + ': got [' + got[i] + '], expected [' + want[i] + ']')
    }
    // Sapphire ore goes with the ice dragons, only where they roost. Not the other way round since 2.2.2: cold biomes
    // that aren't snowy (taigas, Bog, Dark Taiga) get ice dragons without sapphire, in vanilla biomes too.
    const hasSapphire = features.indexOf('sapphire_ore') >= 0, iceRoost = want[1].indexOf('ice_dragon_roost') >= 0
    if (hasSapphire && !iceRoost) problems.push(name + ' sapphire ore: present without ice dragons')
  })
  Object.keys(EXPECT).forEach(name => {
    const h = biomes['getHolder(net.minecraft.resources.ResourceKey)'](Java.loadClass('net.minecraft.resources.ResourceKey').create(Registries.BIOME,
      Java.loadClass('net.minecraft.resources.ResourceLocation').parse('nomansland:' + name)))
    if (!h.isPresent() || !possible.contains(h.get())) problems.push(name + ' is in EXPECT but not an overworld NML biome')
  })
  console.info('[SELFTEST] ' + (problems.length == 0 ? 'PASS' : 'FAIL') + ' iaf_nml_biomes: ' + checked +
    ' NML overworld biomes checked' + (problems.length ? '; ' + problems.join('; ') : ', all as expected'))

  // iaf_structure_places: Ice and Fire builds a dragon roost, dragon cave or mausoleum at the top of the "world surface",
  // water included, and 2.2.2's c:is_cold and c:is_hot take in oceans, the Nether and the End. So roosts and
  // mausoleums floated on the sea, caves lay under it (some open to it), fire dragons roosted on the Nether's roof and
  // ice dragons in the End. The pack's tags (kubejs/data/iceandfire/tags/worldgen/biome/structure_gen/) remove those
  // biomes: none of these structures may be allowed in one, and the Nether and the End must not take part in their
  // structure sets at all. Caves may stay under rivers.
  const places = {}
  ;[['ocean', 'minecraft:is_ocean'], ['river', 'minecraft:is_river'], ['Nether', 'minecraft:is_nether'], ['End', 'minecraft:is_end']].forEach(p => {
    const list = []
    biomes.getTag(Java.loadClass('net.minecraft.tags.TagKey').create(Registries.BIOME, Java.loadClass('net.minecraft.resources.ResourceLocation').parse(p[1])))
      .ifPresent(hs => hs.forEach(h => list.push(h)))
    places[p[0]] = list
  })
  const placeProblems = []
  let placeChecked = 0
  iafStructures.forEach(s => {
    const path = String(s.key().location().getPath())
    const cave = path.endsWith('_dragon_cave')
    if (!cave && !path.endsWith('_dragon_roost') && path != 'mausoleum') return
    placeChecked++
    Object.keys(places).forEach(place => {
      if (cave && place == 'river') return
      const hits = places[place].filter(h => s.value().biomes().contains(h)).map(h => short(h.unwrapKey().get().location()))
      if (hits.length) placeProblems.push(path + ' in ' + place + ' biomes: ' + hits.join(','))
    })
  })
  const levels = { Nether: 'NETHER', End: 'END' }
  Object.keys(levels).forEach(name => {
    const level = server['getLevel(net.minecraft.resources.ResourceKey)'](Java.loadClass('net.minecraft.world.level.Level')[levels[name]])
    level.getChunkSource().getGeneratorState().possibleStructureSets().forEach(h => {
      const id = String(h.unwrapKey().get().location())
      if (['iceandfire:dragon_roost', 'iceandfire:dragon_cave', 'iceandfire:mausoleum'].indexOf(id) >= 0) placeProblems.push(id + ' takes part in the ' + name)
    })
  })
  console.info('[SELFTEST] ' + (placeProblems.length == 0 && placeChecked == 7 ? 'PASS' : 'FAIL') + ' iaf_structure_places: ' + placeChecked +
    ' roost, cave and mausoleum structures checked' + (placeProblems.length ? '; ' + placeProblems.join('; ') :
    ': none in an ocean, a river (caves may be), the Nether or the End, and neither dimension places their sets'))

  // iaf_roosts_dry: no dragon roost stands on water. A roost starts at the top of the world surface, water included,
  // and Ice and Fire doesn't look at what is there; the pack's own mod (DragonRoostDryGroundMixin) refuses a start with
  // water at its centre or under more than half of its smallest circle (radius 12). Every roost placement cell within
  // about 3 km of spawn, each roost type asked for its start as the game asks it.
  ;(() => {
    let started = Date.now()
    try {
      let $IafDryCtx = Java.loadClass('net.minecraft.world.level.levelgen.structure.Structure$GenerationContext')
      let $IafDryHeight = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
      let level = server.overworld(), source = level.getChunkSource(), state = source.getGeneratorState()
      let gen = source.getGenerator(), rnd = source.randomState(), seed = state.getLevelSeed()
      let spawn = level.getSharedSpawnPos()
      let set = access.registryOrThrow(Registries.STRUCTURE_SET).get(Java.loadClass('net.minecraft.resources.ResourceLocation').parse('iceandfire:dragon_roost'))
      let placement = set.placement(), spacing = placement.spacing(), n = Math.ceil(3000 / (spacing * 16))
      let wetAt = (x, z) => gen.getBaseHeight(x, z, $IafDryHeight.WORLD_SURFACE_WG, level, rnd) > gen.getBaseHeight(x, z, $IafDryHeight.OCEAN_FLOOR_WG, level, rnd)
      let starts = 0
      let onWater = []
      for (let cx = -n; cx <= n; cx++) {
        for (let cz = -n; cz <= n; cz++) {
          let p = placement.getPotentialStructureChunk(seed, Math.floor((spawn.getX() >> 4) / spacing) * spacing + cx * spacing,
            Math.floor((spawn.getZ() >> 4) / spacing) * spacing + cz * spacing)
          if (!placement.isStructureChunk(state, p.x, p.z)) continue
          set.structures().forEach(entry => {
            let structure = entry.structure().value()
            let stub = structure.findValidGenerationPoint(new $IafDryCtx(access, gen, gen.getBiomeSource(), rnd, server.getStructureManager(),
              seed, p, level, h => structure.biomes().contains(h)))
            if (!stub.isPresent()) return
            starts++
            let pos = stub.get().position(), x = pos.getX(), z = pos.getZ(), ring = 0
            for (let i = 0; i < 8; i++) {
              if (wetAt(x + Math.round(12 * Math.cos(i * Math.PI / 4)), z + Math.round(12 * Math.sin(i * Math.PI / 4)))) ring++
            }
            if (wetAt(x, z) || ring > 4) onWater.push(short(entry.structure().unwrapKey().get().location()).replace('iceandfire:', '') +
              ' at ' + x + ' ' + z + (wetAt(x, z) ? ' (water at its centre)' : ' (' + ring + ' of 8 around it wet)'))
          })
        }
      }
      console.info('[SELFTEST] ' + (onWater.length == 0 && starts >= 20 ? 'PASS' : 'FAIL') + ' iaf_roosts_dry: ' + starts +
        ' roost starts within about 3 km of spawn, ' + onWater.length + ' on water' + (onWater.length ? ': ' + onWater.join('; ') : '') +
        (starts < 20 ? ' (too few starts to tell)' : '') + ' [' + (Date.now() - started) + ' ms]')
    } catch (e) {
      console.info('[SELFTEST] FAIL iaf_roosts_dry: threw ' + e)
    }
  })()

  // iaf_safe_zone: the pack's config/iceandfire/iaf-common.json is in effect: nothing dangerous within 256 blocks of
  // world spawn (Ice and Fire's default is 1000). The mod's DangerousGeneration.getDangerousRadius reads this value.
  const iafConfig = Java.loadClass('com.iafenvoy.iceandfire.config.IafCommonConfig').INSTANCE
  const radius = Number(iafConfig.worldGen.dangerousDistanceLimit.getValue())
  console.info('[SELFTEST] ' + (radius == 256 ? 'PASS' : 'FAIL') + ' iaf_safe_zone: dangerousDistanceLimit is ' + radius +
    ' blocks around world spawn ' + server.overworld().getSharedSpawnPos().toShortString())

  // iaf_optional_features: the switches Ice and Fire 2.2.2 added off by default are on, for playtesting (README,
  // "Deliberate"), except unbreakable cosmetic armor, which stays off. The values that go with them are the mod's
  // defaults, written out in iaf-common.json for tuning. The cosmetic armor switch is read once, when the items are
  // registered, so it is also checked on an item: silver armor has no unbreakable component.
  const optional = {
    'dragon.flightStamina': iafConfig.dragon.flightStamina, 'hippogryphs.flightStamina': iafConfig.hippogryphs.flightStamina,
    'amphithere.flightRework': iafConfig.amphithere.flightRework, 'siren.beachSpawns': iafConfig.siren.beachSpawns,
    'dragon.avoidWaterPathfinding': iafConfig.dragon.avoidWaterPathfinding, 'dragon.softBlockGriefing': iafConfig.dragon.softBlockGriefing,
    'hippocampus.bubbleColumnImmunity': iafConfig.hippocampus.bubbleColumnImmunity,
    'tools.hydraHeartNerfedBrackets': iafConfig.tools.hydraHeartNerfedBrackets,
    'tools.deathwormGauntletRayTargeting': iafConfig.tools.deathwormGauntletRayTargeting
  }
  const off = Object.keys(optional).filter(k => optional[k].getValue() != true)
  const cosmetic = iafConfig.armors.cosmeticArmorUnbreakable.getValue() == true
  const silver = Item.of('iceandfire:armor_silver_metal_chestplate')
  const unbreakable = silver.has(Java.loadClass('net.minecraft.core.component.DataComponents').UNBREAKABLE)
  console.info('[SELFTEST] ' + (off.length == 0 && !cosmetic && !unbreakable ? 'PASS' : 'FAIL') + ' iaf_optional_features: ' +
    (Object.keys(optional).length - off.length) + ' of ' + Object.keys(optional).length + ' on' +
    (off.length ? ' (off: ' + off.join(', ') + ')' : '') + '; armors.cosmeticArmorUnbreakable ' + cosmetic +
    ', silver chestplate unbreakable ' + unbreakable)
})
