// Temporary probe (2026-12-13): how densely Ice and Fire places dragon roosts and dragon caves in this pack's world.
// For every placement cell of the structure set within about 3 km of spawn it asks the game, as /locate does, whether
// the structure starts there (biome, the config's generate chance and the safe zone all apply), and counts why not.
// For land not generated yet the game answers CHUNK_LOAD_NEEDED when a start would be made there (START_PRESENT once
// generated), so both count.
ServerEvents.loaded(event => {
  try {
    let $RdRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
    let $RdRegs = Java.loadClass('net.minecraft.core.registries.Registries')
    let $RdTagKey = Java.loadClass('net.minecraft.tags.TagKey')
    let $RdHeight = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types')
    let $RdQuart = Java.loadClass('net.minecraft.core.QuartPos')
    let rdLevel = event.server.overworld(), rdAccess = event.server.registryAccess()
    let rdSource = rdLevel.getChunkSource(), rdState = rdSource.getGeneratorState(), rdGen = rdSource.getGenerator()
    let rdRandom = rdSource.randomState(), rdSpawn = rdLevel.getSharedSpawnPos()
    let rdSeed = rdState.getLevelSeed()
    let rdBiomes = rdAccess.registryOrThrow($RdRegs.BIOME)
    let rdTagSet = tag => {
      let set = {}
      rdBiomes.getTag($RdTagKey.create($RdRegs.BIOME, $RdRL.parse(tag))).ifPresent(hs => hs.forEach(h => { set[String(h.unwrapKey().get().location())] = true }))
      return set
    }
    let rdTypes = ['fire', 'ice', 'lightning'].map(t => [t, rdTagSet('iceandfire:structure_gen/' + t)])
    console.info('[PROBE] density: seed fits a double exactly: ' + (Math.abs(rdSeed) < 9007199254740992) + ', spawn ' + rdSpawn.toShortString() +
      ', safe zone ' + Number(Java.loadClass('com.iafenvoy.iceandfire.config.IafCommonConfig').INSTANCE.worldGen.dangerousDistanceLimit.getValue()))
    ;['dragon_roost', 'dragon_cave'].forEach(setName => {
      let started = Date.now()
      let set = rdAccess.registryOrThrow($RdRegs.STRUCTURE_SET).get($RdRL.parse('iceandfire:' + setName))
      let placement = set.placement(), spacing = placement.spacing()
      let n = Math.ceil(3000 / (spacing * 16))
      let cells = 0, excluded = 0, noBiome = 0, eligible = 0, found = []
      let perType = {}
      for (let cx = -n; cx <= n; cx++) {
        for (let cz = -n; cz <= n; cz++) {
          cells++
          let base = (rdSpawn.getX() >> 4)
          let p = placement.getPotentialStructureChunk(rdSeed, Math.floor((rdSpawn.getX() >> 4) / spacing) * spacing + cx * spacing,
            Math.floor((rdSpawn.getZ() >> 4) / spacing) * spacing + cz * spacing)
          if (!placement.isStructureChunk(rdState, p.x, p.z)) { excluded++; continue }
          let bx = p.getMiddleBlockX(), bz = p.getMiddleBlockZ()
          let y = rdGen.getBaseHeight(bx, bz, $RdHeight.WORLD_SURFACE_WG, rdLevel, rdRandom)
          let biome = String(rdGen.getBiomeSource().getNoiseBiome($RdQuart.fromBlock(bx), $RdQuart.fromBlock(y), $RdQuart.fromBlock(bz), rdRandom.sampler()).unwrapKey().get().location())
          let fits = rdTypes.filter(t => t[1][biome]).map(t => t[0])
          if (fits.length == 0) { noBiome++ } else eligible++
          let here = null
          set.structures().forEach(entry => {
            if (here) return
            let res = String(rdLevel.structureManager().checkStructurePresence(p, entry.structure().value(), placement, false))
            if (res == 'START_PRESENT' || res == 'CHUNK_LOAD_NEEDED') here = String(entry.structure().unwrapKey().get().location()).replace('iceandfire:', '')
          })
          if (here) {
            let dx = bx - rdSpawn.getX(), dz = bz - rdSpawn.getZ()
            found.push({ x: bx, z: bz, d: Math.sqrt(dx * dx + dz * dz), type: here, biome: biome.replace('minecraft:', '') })
            perType[here] = (perType[here] || 0) + 1
          }
        }
      }
      let side = (2 * n + 1) * spacing * 16
      let nn = found.map(a => { let best = 1e9; found.forEach(b => { if (a !== b) { let d = Math.hypot(a.x - b.x, a.z - b.z); if (d < best) best = d } }); return best })
      let avgNN = nn.length ? Math.round(nn.reduce((s, v) => s + v, 0) / nn.length) : 0
      let sorted = found.slice().sort((a, b) => a.d - b.d)
      console.info('[PROBE] density ' + setName + ': spacing ' + spacing + ' separation ' + placement.separation() + ', ' + cells + ' cells over ' +
        side + 'x' + side + ' blocks; excluded near villages ' + excluded + ', wrong biome ' + noBiome + ', right biome ' + eligible +
        ', present ' + found.length + ' (' + JSON.stringify(perType) + '); per 1000x1000 blocks ' + (found.length / (side * side / 1e6)).toFixed(2) +
        '; average distance to the nearest other one ' + avgNN + '; within 1000 of spawn ' + found.filter(f => f.d <= 1000).length +
        '; nearest to spawn: ' + sorted.slice(0, 5).map(f => Math.round(f.d) + ' ' + f.type + ' (' + f.biome + ')').join(', ') + ' [' + (Date.now() - started) + ' ms]')
    })
  } catch (e) { console.error('[PROBE] density probe failed: ' + e) }
})
