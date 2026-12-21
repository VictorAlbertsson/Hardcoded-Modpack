// Probe (2026-12-21): where Ice and Fire's structures start, and whether on water. Its roosts, dragon caves and
// mausoleums start at the top of the "world surface" heightmap, which counts water as surface, and nothing checks
// for water. For every placement cell of each set within about 3 km of spawn it asks the game, as /locate does,
// which structure starts there, then where (its own generation point), how deep the water there is and how far
// down the whole structure reaches (for caves: whether they open to the seabed). Also: which of its sets the Nether
// and the End take part in and what starts there, which of its biome tags reach into oceans, rivers, the Nether or
// the End, and the blocks under two roost sites (an ocean one and a Nether one, before 2026-12-21), generated.
ServerEvents.loaded(event => {
  try {
    let rwServer = event.server
    let $RwRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
    let $RwRegs = Java.loadClass('net.minecraft.core.registries.Registries')
    let $RwHeight = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
    let $RwQuart = Java.loadClass('net.minecraft.core.QuartPos')
    let $RwCtx = Java.loadClass('net.minecraft.world.level.levelgen.structure.Structure$GenerationContext')
    let $RwLevel = Java.loadClass('net.minecraft.world.level.Level')
    let access = rwServer.registryAccess()
    let sets = access.registryOrThrow($RwRegs.STRUCTURE_SET)
    let levelOf = key => rwServer['getLevel(net.minecraft.resources.ResourceKey)'](key)

    let scan = (name, level, setName, centreX, centreZ, half) => {
      let roosts = sets.get($RwRL.parse('iceandfire:' + setName)), label = setName + ' ' + name
      let src = level.getChunkSource(), state = src.getGeneratorState(), gen = src.getGenerator(), rnd = src.randomState()
      let active = []
      state.possibleStructureSets().forEach(h => {
        let id = String(h.unwrapKey().get().location())
        if (id.indexOf('iceandfire:') == 0) active.push(id.replace('iceandfire:', ''))
      })
      if (setName == 'dragon_roost') console.info('[PROBE] roosts ' + name + ': Ice and Fire structure sets here: ' + (active.join(', ') || 'none'))
      if (active.indexOf(setName) < 0) return
      let placement = roosts.placement(), spacing = placement.spacing(), seed = state.getLevelSeed()
      let n = Math.ceil(half / (spacing * 16))
      let found = []
      for (let cx = -n; cx <= n; cx++) {
        for (let cz = -n; cz <= n; cz++) {
          let p = placement.getPotentialStructureChunk(seed, Math.floor((centreX >> 4) / spacing) * spacing + cx * spacing,
            Math.floor((centreZ >> 4) / spacing) * spacing + cz * spacing)
          if (!placement.isStructureChunk(state, p.x, p.z)) continue
          let here = null
          roosts.structures().forEach(entry => {
            if (here) return
            let res = String(level.structureManager().checkStructurePresence(p, entry.structure().value(), placement, false))
            if (res == 'START_PRESENT' || res == 'CHUNK_LOAD_NEEDED') here = entry.structure()
          })
          if (!here) continue
          let structure = here.value()
          let ctx = new $RwCtx(access, gen, gen.getBiomeSource(), rnd, rwServer.getStructureManager(), seed, p, level,
            h => structure.biomes().contains(h))
          let stub = structure.findValidGenerationPoint(ctx)
          if (!stub.isPresent()) { found.push({ type: '?', x: p.getMiddleBlockX(), z: p.getMiddleBlockZ(), y: 0, depth: -1, biome: '?' }); continue }
          let pos = stub.get().position()
          let x = pos.getX(), y = pos.getY(), z = pos.getZ()
          let top = gen.getBaseHeight(x, z, $RwHeight.WORLD_SURFACE_WG, level, rnd)
          let floor = gen.getBaseHeight(x, z, $RwHeight.OCEAN_FLOOR_WG, level, rnd)
          // Water anywhere under the roost's smallest circle (radius 12): the share of 16 points on it.
          let wet = 0
          for (let i = 0; i < 16; i++) {
            let a = i * Math.PI / 8, px = Math.round(x + 12 * Math.cos(a)), pz = Math.round(z + 12 * Math.sin(a))
            if (gen.getBaseHeight(px, pz, $RwHeight.WORLD_SURFACE_WG, level, rnd) > gen.getBaseHeight(px, pz, $RwHeight.OCEAN_FLOOR_WG, level, rnd)) wet++
          }
          // The whole structure's box (for caves: how deep it lies under the seabed).
          let box = structure.generate(access, gen, gen.getBiomeSource(), rnd, rwServer.getStructureManager(), seed, p, 0, level,
            h => structure.biomes().contains(h)).getBoundingBox()
          let biome = String(gen.getBiomeSource().getNoiseBiome($RwQuart.fromBlock(x), $RwQuart.fromBlock(y), $RwQuart.fromBlock(z), rnd.sampler()).unwrapKey().get().location())
          found.push({ type: String(here.unwrapKey().get().location()).replace('iceandfire:', '').replace('_dragon_roost', '').replace('_dragon_cave', ''),
            x: x, y: y, z: z, depth: top - floor, wet: wet, floor: floor, boxTop: box.maxY(), boxBottom: box.minY(), biome: biome.replace('minecraft:', ''),
            d: Math.round(Math.hypot(x - centreX, z - centreZ)) })
        }
      }
      let afloat = found.filter(f => f.depth > 0), shore = found.filter(f => f.depth == 0 && f.wet > 0)
      let byBiome = list => { let m = {}; list.forEach(f => { let k = f.type + ' in ' + f.biome; m[k] = (m[k] || 0) + 1 }); return JSON.stringify(m) }
      console.info('[PROBE] roosts ' + label + ': ' + found.length + ' starts within ' + half + ' blocks; centre on water: ' + afloat.length +
        ' ' + byBiome(afloat) + '; centre dry but water within 12 blocks: ' + shore.length + ' ' + byBiome(shore) + '; dry: ' +
        (found.length - afloat.length - shore.length) + ' ' + byBiome(found.filter(f => f.depth == 0 && f.wet == 0)))
      console.info('[PROBE] roosts ' + label + ' on water, nearest first: ' + afloat.slice().sort((a, b) => a.d - b.d).slice(0, 8)
        .map(f => f.type + ' at ' + f.x + ' ' + f.y + ' ' + f.z + ' (' + f.biome + ', ' + f.depth + ' deep, ' + f.wet + '/16 of the ring wet, box y ' + f.boxBottom + '..' + f.boxTop + ', seabed ' + f.floor + ')').join('; '))
      if (name != 'overworld') console.info('[PROBE] roosts ' + label + ' all: ' + found.slice().sort((a, b) => a.d - b.d).slice(0, 12)
        .map(f => f.type + ' at ' + f.x + ' ' + f.y + ' ' + f.z + ' (' + f.biome + ', box y ' + f.boxBottom + '..' + f.boxTop + ')').join('; '))
    }

    let spawn = rwServer.overworld().getSharedSpawnPos()
    ;['dragon_roost', 'dragon_cave', 'mausoleum', 'hydra_cave', 'pixie_village', 'cyclops_cave', 'gorgon_temple', 'graveyard'].forEach(setName => {
      scan('overworld', rwServer.overworld(), setName, spawn.getX(), spawn.getZ(), 3000)
      scan('nether', levelOf($RwLevel.NETHER), setName, 0, 0, 1500)
      scan('end', levelOf($RwLevel.END), setName, 0, 0, 3000)
    })

    // Every Ice and Fire biome tag: its members that are oceans or rivers, or in the Nether or the End.
    let $RwTagKey = Java.loadClass('net.minecraft.tags.TagKey')
    let biomes = access.registryOrThrow($RwRegs.BIOME)
    let members = tag => {
      let out = []
      biomes.getTag($RwTagKey.create($RwRegs.BIOME, $RwRL.parse(tag))).ifPresent(hs => hs.forEach(h => out.push(String(h.unwrapKey().get().location()))))
      return out
    }
    let groups = [['ocean', members('minecraft:is_ocean')], ['river', members('minecraft:is_river')],
      ['nether', members('minecraft:is_nether')], ['end', members('minecraft:is_end')]]
    let tagLines = []
    biomes.getTagNames().forEach(key => {
      let id = String(key.location())
      if (id.indexOf('iceandfire:') != 0) return
      let mine = members(id), parts = []
      groups.forEach(g => { let hit = mine.filter(b => g[1].indexOf(b) >= 0); if (hit.length) parts.push(g[0] + ' ' + hit.length) })
      if (parts.length) tagLines.push(id.replace('iceandfire:', '') + ' (' + parts.join(', ') + ')')
    })
    tagLines.sort()
    console.info('[PROBE] roosts tags reaching water, the Nether or the End: ' + tagLines.join('; '))

    // What gets built: the column under two roosts, generated for real.
    let column = (name, level, x, z, fromY, toY) => {
      level.getChunk(x >> 4, z >> 4)
      let runs = [], last = null, count = 0, startY = fromY
      for (let y = fromY; y >= toY; y--) {
        let id = String(level.getBlockState(new BlockPos(x, y, z)).getBlock().getId()).replace('minecraft:', '').replace('iceandfire:', 'iaf:')
        if (id == last) { count++; continue }
        if (last != null) runs.push(last + ' ' + startY + (count > 1 ? '..' + (startY - count + 1) : ''))
        last = id; count = 1; startY = y
      }
      runs.push(last + ' ' + startY + (count > 1 ? '..' + (startY - count + 1) : ''))
      console.info('[PROBE] roosts column ' + name + ' at ' + x + ' ' + z + ': ' + runs.join(', '))
    }
    let nether = levelOf($RwLevel.NETHER)
    console.info('[PROBE] roosts nether heights: build ' + nether.getMinBuildHeight() + '..' + nether.getMaxBuildHeight() + ', logical ' +
      nether.dimensionType().logicalHeight() + ', generator depth ' + nether.getChunkSource().getGenerator().getGenDepth() +
      ', generator min ' + nether.getChunkSource().getGenerator().getMinY())
    column('overworld cold ocean roost', rwServer.overworld(), 1447, 119, 80, 30)
    column('overworld beside it', rwServer.overworld(), 1447 + 30, 119, 80, 30)
    column('nether roost', nether, 135, -201, 255, 100)
    column('nether beside it', nether, 135 + 30, -201, 255, 100)
  } catch (e) { console.error('[PROBE] roost probe failed: ' + e + (e.stack ? ' ' + e.stack : '')) }
})
