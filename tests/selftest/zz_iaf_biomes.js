// Test server only. Ice and Fire in No Man's Land's biomes, as the loaded game resolves it (biome modifiers applied).
// The pack's kubejs/data/iceandfire/tags/worldgen/biome/ adds each NML biome to the Ice and Fire tags of the vanilla
// biome it is closest to, so Ice and Fire's mobs and their structures turn up there too.
// iaf_nml_biomes: for every NML biome the overworld can generate, the Ice and Fire mobs that spawn there naturally, the
// mobs placed there once at chunk generation (spawn_* features, not the dragon skeletons) and the Ice and Fire
// structures allowed there are exactly as EXPECT says, and sapphire ore is placed exactly where ice dragons roost. An NML
// biome missing from EXPECT (a new one after an NML update) fails too.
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
  const NONE = ['', '', ''] // rivers (vanilla river gets nothing) and cave biomes
  const EXPECT = {
    autumnal_forest: FOREST,
    bayou: ['amphithere troll', 'fire_dragon_cave fire_dragon_roost hydra_cave lightning_dragon_cave lightning_dragon_roost pixie_village',
      'spawn_stymphalian_bird'], // mangrove_swamp; amphitheres and pixies through its own jungle tag
    blackwater_river: NONE,
    bog: ['troll', 'hydra_cave lightning_dragon_cave lightning_dragon_roost', 'spawn_stymphalian_bird'], // swamp
    boreal_forest: FOREST,
    cave_depths: NONE,
    caves: NONE,
    dark_swamp: ['hippogryph troll', 'graveyard hydra_cave lightning_dragon_cave lightning_dragon_roost pixie_village',
      'spawn_stymphalian_bird'], // dark_forest + swamp
    dark_taiga: ['hippogryph', 'graveyard pixie_village', ''], // old_growth_spruce_taiga
    desert_river: NONE,
    frozen_shore: ['dread_lich troll', 'cyclops_cave gorgon_temple ice_dragon_cave ice_dragon_roost mausoleum', ''], // snowy_beach
    frozen_woods: ['dread_lich hippogryph troll', 'graveyard ice_dragon_cave ice_dragon_roost mausoleum', ''], // snowy_taiga
    lavender_field: ['hippogryph troll', 'fire_dragon_cave fire_dragon_roost graveyard', 'spawn_wandering_cyclops'], // meadow
    lush_river: ['amphithere', 'lightning_dragon_cave lightning_dragon_roost pixie_village', ''], // its own jungle tag, unchanged
    maple_forest: FOREST,
    maple_grove: ['dread_lich hippogryph troll', 'graveyard ice_dragon_cave ice_dragon_roost mausoleum pixie_village', ''], // grove
    mud_beach: BEACH,
    old_growth_forest: OG,
    old_growth_forest_clearing: OG,
    old_growth_forest_edge: OG,
    prairie: ['', 'fire_dragon_cave fire_dragon_roost graveyard', 'spawn_wandering_cyclops'], // plains
    tropical_beach: BEACH,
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
    // Sapphire ore goes with the ice dragons: in exactly the NML biomes that have ice dragon roosts.
    const hasSapphire = features.indexOf('sapphire_ore') >= 0, wantSapphire = want[1].indexOf('ice_dragon_roost') >= 0
    if (hasSapphire != wantSapphire) problems.push(name + ' sapphire ore: ' + (hasSapphire ? 'present' : 'missing'))
  })
  Object.keys(EXPECT).forEach(name => {
    const h = biomes['getHolder(net.minecraft.resources.ResourceKey)'](Java.loadClass('net.minecraft.resources.ResourceKey').create(Registries.BIOME,
      Java.loadClass('net.minecraft.resources.ResourceLocation').parse('nomansland:' + name)))
    if (!h.isPresent() || !possible.contains(h.get())) problems.push(name + ' is in EXPECT but not an overworld NML biome')
  })
  console.info('[SELFTEST] ' + (problems.length == 0 ? 'PASS' : 'FAIL') + ' iaf_nml_biomes: ' + checked +
    ' NML overworld biomes checked' + (problems.length ? '; ' + problems.join('; ') : ', all as expected'))

  // iaf_safe_zone: the pack's config/iceandfire/iaf-common.json is in effect: nothing dangerous within 256 blocks of
  // world spawn (Ice and Fire's default is 1000). The mod's DangerousGeneration.getDangerousRadius reads this value.
  const radius = Number(Java.loadClass('com.iafenvoy.iceandfire.config.IafCommonConfig').INSTANCE.worldGen.dangerousDistanceLimit.getValue())
  console.info('[SELFTEST] ' + (radius == 256 ? 'PASS' : 'FAIL') + ' iaf_safe_zone: dangerousDistanceLimit is ' + radius +
    ' blocks around world spawn ' + server.overworld().getSharedSpawnPos().toShortString())
})
