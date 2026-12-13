// Test server only. Spelunkery in No Man's Land's biomes (user's rule, 2026-12-13: NML must not override Spelunkery
// or Ice and Fire). Spelunkery adds its regional underground features (stone and iron patches, dirt patches, rock salt
// and emerald veins under mountains, coal veins under swamps...) through biome tags that list only vanilla biomes.
// The pack's kubejs/data/spelunkery/tags/worldgen/biome/ adds each NML biome to the tags of the vanilla biome it is
// closest to, the same mapping as for Ice and Fire. (NML's own cave biomes, which would hide all of this under one
// biome, are switched off: see zz_nml_caves.js.)
// spelunkery_nml_biomes: every NML biome the overworld can generate has exactly the Spelunkery features of its vanilla
// counterpart (for dark_swamp, dark_forest and swamp together). An NML biome missing from ANALOG fails too.
// Names carry an sp/Sp prefix: KubeJS server scripts share one scope.
ServerEvents.loaded(event => {
  guarded('spelunkery_nml_biomes', () => {
    const $SpRegistries = Java.loadClass('net.minecraft.core.registries.Registries')
    const $SpKey = Java.loadClass('net.minecraft.resources.ResourceKey')
    const $SpRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
    const spServer = event.server
    const spBiomes = spServer.registryAccess().registryOrThrow($SpRegistries.BIOME)
    const spPossible = spServer.overworld().getChunkSource().getGenerator().getBiomeSource().possibleBiomes()
    const spHolder = id => spBiomes['getHolder(net.minecraft.resources.ResourceKey)']($SpKey.create($SpRegistries.BIOME, $SpRL.parse(id)))
    // The Spelunkery features a biome has, as a sorted, space-separated list.
    const spFeatures = ids => {
      const found = {}
      ids.forEach(id => {
        spHolder(id).get().value().getGenerationSettings().features().forEach(set => set.forEach(f => {
          let key = f.unwrapKey()
          if (key.isPresent() && key.get().location().getNamespace() == 'spelunkery') found[String(key.get().location().getPath())] = true
        }))
      })
      return Object.keys(found).sort().join(' ')
    }
    const ANALOG = {
      autumnal_forest: ['forest'], maple_forest: ['forest'], boreal_forest: ['forest'],
      old_growth_forest: ['old_growth_birch_forest'], old_growth_forest_clearing: ['old_growth_birch_forest'],
      old_growth_forest_edge: ['old_growth_birch_forest'],
      dark_taiga: ['old_growth_spruce_taiga'], frozen_woods: ['snowy_taiga'], maple_grove: ['grove'],
      frozen_shore: ['snowy_beach'], mud_beach: ['beach'], tropical_beach: ['beach'],
      lavender_field: ['meadow'], prairie: ['plains'],
      bayou: ['mangrove_swamp'], bog: ['swamp'], dark_swamp: ['dark_forest', 'swamp'],
      blackwater_river: ['river'], lush_river: ['river'], desert_river: ['river']
    }
    // NML adds its generic cave biomes to the possible biomes even while they are switched off.
    const SKIP = { caves: true, cave_depths: true }
    const spProblems = [], spLines = []
    let spChecked = 0
    spBiomes.holders().toList().forEach(holder => {
      if (holder.key().location().getNamespace() != 'nomansland') return
      let name = String(holder.key().location().getPath())
      if (!spPossible.contains(holder) || SKIP[name]) return
      let analog = ANALOG[name]
      if (!analog) { spProblems.push(name + ' is not in ANALOG (new NML biome?)'); return }
      spChecked++
      let got = spFeatures(['nomansland:' + name]), want = spFeatures(analog.map(a => 'minecraft:' + a))
      spLines.push(name + ': ' + (got || '-'))
      if (got != want) spProblems.push(name + ': got [' + got + '], ' + analog.join('+') + ' has [' + want + ']')
    })
    report('spelunkery_nml_biomes', spProblems.length == 0, spChecked + ' NML biomes checked' +
      (spProblems.length ? '; ' + spProblems.join('; ') : ', each has its vanilla counterpart\'s Spelunkery features'))
    console.info('[SELFTEST] INFO Spelunkery features per NML biome: ' + spLines.join(' | '))
  })
})
